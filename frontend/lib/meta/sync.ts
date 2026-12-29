import { allowsMetaBatchSync, META_CLIENT_ONLY_FLAVOR } from "@/lib/meta/flavorSyncPolicy";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  fetchAccountDailyInsights,
} from "@/lib/meta/accountGraph";
import {
  parseActionsSummary,
  parsePurchaseValueFromActionValues,
  parseRoasFromInsight,
  MetaApiError,
} from "@/lib/meta/graph";
import { accountDailyInsightsSince } from "@/lib/meta/syncWindow";
import {
  createMetaGraphRuntime,
  getMetaCredentialFlavorIdsAsync,
  getMetaGraphRuntime,
  isMetaAdsConfiguredAsync,
  markMetaCredentialInvalid,
  type MetaGraphRuntime,
  withMetaFlavorCredentialsAsync,
} from "@/lib/meta/credentials";
import {
  getMetaCircuitBreakerState,
  recordMetaAttempt,
  recordMetaRateLimit,
  touchClientLinkAttempt,
} from "@/lib/meta/circuitBreaker";
import { syncMetaCampaignStructure } from "@/lib/meta/structureSync";
import { tryAcquireMetaSyncCronLock } from "@/lib/meta/flavorSyncStatus";
import {
  loadFlavorSyncSwitchesMap,
  switchesForFlavor,
} from "@/lib/meta/flavorSyncConfig";
import {
  formatMetaErrorMessage,
  isMetaRateLimitError,
  isMetaTokenExpiredError,
  META_TOKEN_EXPIRED_MESSAGE,
} from "@/lib/meta/tokens";
import type { MetaSyncChange } from "@/lib/meta/syncChanges";

export type AdAccountLink = {
  id: string;
  client_id: string;
  flavor_id: string;
  source: string;
  external_account_id: string;
  name: string;
  active: boolean;
  placement_synced_at?: string | null;
  placement_insights?: unknown;
  account_health?: unknown;
  meta_alerts?: unknown;
};

export type SyncAccountResult = {
  linkId: string;
  clientId: string;
  flavorId: string;
  externalAccountId: string;
  ok: boolean;
  rowsUpserted: number;
  structureOk?: boolean;
  campaignsInMeta?: number;
  structureError?: string;
  structureChanges?: MetaSyncChange[];
  tokenExpired?: boolean;
  rateLimited?: boolean;
  error?: string;
};

export type SyncRunResult = {
  configured: boolean;
  days: number;
  startedAt: string;
  finishedAt: string;
  processed: number;
  succeeded: number;
  failed: number;
  rateLimited: boolean;
  rateLimitMessage?: string;
  remaining: number;
  tokenExpired?: boolean;
  skippedLock?: boolean;
  /** Flavors skipped by the auto-sync switch or META_SYNC_DISABLED_FLAVORS. */
  skippedFlavors: string[];
  accounts: SyncAccountResult[];
};

function politeAccountDelayMs(): number {
  return 500 + Math.floor(Math.random() * 201);
}

function rateLimitedFromError(err: unknown): boolean {
  if (err instanceof MetaApiError) {
    return (
      err.rateLimited ||
      isMetaRateLimitError(err.code, err.message, err.status)
    );
  }
  return isMetaRateLimitError(undefined, err instanceof Error ? err.message : undefined);
}

function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export async function syncMetaAdMetrics(
  admin: SupabaseClient,
  scope: { flavor: string } | "all-flavors",
  options: {
    days?: number;
    clientId?: string;
    linkId?: string;
    limit?: number;
    preferredCredentialId?: string;
    cronFlavorLocks?: Set<string>;
    /** Cron only: require eligibility and an enabled automatic sync switch. */
    enforceAutoSync?: boolean;
  } = {},
): Promise<SyncRunResult> {
  const startedAt = new Date().toISOString();
  const days = Math.min(90, Math.max(1, options.days ?? 7));

  const cronExcluded = options.enforceAutoSync && scope !== "all-flavors" && !allowsMetaBatchSync(scope.flavor);
  if (cronExcluded || !(await isMetaAdsConfiguredAsync(admin, scope === "all-flavors" ? undefined : scope.flavor))) {
    return {
      configured: Boolean(cronExcluded),
      days,
      startedAt,
      finishedAt: new Date().toISOString(),
      processed: 0,
      succeeded: 0,
      failed: 0,
      rateLimited: false,
      remaining: 0,
      skippedFlavors: cronExcluded ? [scope.flavor] : [],
      accounts: [],
    };
  }

  const credentialFlavors =
    scope === "all-flavors" ? await getMetaCredentialFlavorIdsAsync(admin) : null;
  if (credentialFlavors && credentialFlavors.length === 0) {
    return {
      configured: false,
      days,
      startedAt,
      finishedAt: new Date().toISOString(),
      processed: 0,
      succeeded: 0,
      failed: 0,
      rateLimited: false,
      remaining: 0,
      skippedFlavors: [],
      accounts: [],
    };
  }

  let query = admin
    .from("client_ad_account_links")
    .select(
      "id, client_id, flavor_id, source, external_account_id, name, active, placement_synced_at, placement_insights, account_health, meta_alerts",
    )
    .eq("source", "meta")
    .eq("active", true);

  if (scope !== "all-flavors") query = query.eq("flavor_id", scope.flavor);
  if (credentialFlavors) query = query.in("flavor_id", credentialFlavors);
  if (options.enforceAutoSync) query = query.neq("flavor_id", META_CLIENT_ONLY_FLAVOR);
  if (options.clientId) query = query.eq("client_id", options.clientId);
  if (options.linkId) query = query.eq("id", options.linkId);

  if (!options.clientId && !options.linkId) {
    const batchLimit = Math.min(15, Math.max(1, options.limit ?? 10));
    query = query
      .order("last_synced_at", { ascending: true, nullsFirst: true })
      .limit(batchLimit);
  }

  const { data: links, error } = await query;
  if (error) throw error;

  const until = new Date();
  const accountSinceStr = accountDailyInsightsSince(until);
  const untilStr = formatDate(until);

  const accountLinks = (links ?? []) as AdAccountLink[];
  const accounts: SyncAccountResult[] = [];
  let runTokenExpired = false;
  let runRateLimited = false;
  let rateLimitMessage: string | undefined;
  const runtimesByFlavor = new Map<string, MetaGraphRuntime>();
  const getFlavorRuntime = (flavorId: string): MetaGraphRuntime => {
    let rt = runtimesByFlavor.get(flavorId);
    if (!rt) {
      rt = createMetaGraphRuntime();
      runtimesByFlavor.set(flavorId, rt);
    }
    return rt;
  };
  const rateLimitedFlavors = new Set<string>();
  const expiredFlavors = new Set<string>();
  const checkedCircuitBreaker = new Set<string>();
  const cronLocks = options.cronFlavorLocks;
  const autoSyncSwitches = options.enforceAutoSync
    ? await loadFlavorSyncSwitchesMap(admin)
    : null;
  const skippedFlavors = new Set(options.enforceAutoSync ? credentialFlavors?.filter((flavor) => !allowsMetaBatchSync(flavor)) : []);

  const syncSingleLink = async (link: AdAccountLink): Promise<SyncAccountResult> => {
    let rowsUpserted = 0;
    let structureOk: boolean | undefined;
    let campaignsInMeta: number | undefined;
    let structureError: string | undefined;
    let structureChanges: MetaSyncChange[] | undefined;
    let tokenExpired = false;
    let rateLimited = false;
    try {
      const insights = await fetchAccountDailyInsights(
        link.external_account_id,
        accountSinceStr,
        untilStr,
      );

      for (const row of insights) {
        const metricDate = row.date_start?.slice(0, 10);
        if (!metricDate) continue;
        const {
          purchases,
          leads,
          messages,
          linkClicks,
          landingPageViews,
        } = parseActionsSummary(row.actions);
        const purchaseValue = parsePurchaseValueFromActionValues(row.action_values);
        const roas = parseRoasFromInsight(row.purchase_roas);
        const payload = {
          account_link_id: link.id,
          client_id: link.client_id,
          flavor_id: link.flavor_id,
          source: "meta",
          metric_date: metricDate,
          spend: Number(row.spend ?? 0),
          currency: row.account_currency || "USD",
          impressions: Number(row.impressions ?? 0),
          reach: row.reach != null ? Number(row.reach) : null,
          clicks: Number(row.clicks ?? 0),
          link_clicks: Math.round(linkClicks),
          landing_page_views: Math.round(landingPageViews),
          ctr: row.ctr != null ? Number(row.ctr) : null,
          cpc: row.cpc != null ? Number(row.cpc) : null,
          cpm: row.cpm != null ? Number(row.cpm) : null,
          frequency: row.frequency != null ? Number(row.frequency) : null,
          roas,
          purchase_value: purchaseValue > 0 ? purchaseValue : null,
          // A nivel cuenta `results` no mezcla objetivos; usar columnas explícitas o nivel campaña.
          results: null,
          // `conversions` ya no mezcla leads: solo compras.
          conversions: purchases,
          purchases,
          leads,
          messages,
          actions: row.actions ?? [],
          updated_at: new Date().toISOString(),
        };

        const { error: upsertErr } = await admin
          .from("client_ad_metrics_daily")
          .upsert(payload, { onConflict: "account_link_id,metric_date" });
        if (upsertErr) throw upsertErr;
        rowsUpserted++;
      }

      const structure = await syncMetaCampaignStructure(admin, link, {
        insightDays: Math.min(days, 7),
      });
      structureOk = structure.ok;
      campaignsInMeta = structure.campaignsInMeta;
      structureError = structure.error;
      structureChanges = structure.changes;
      tokenExpired = Boolean(structure.tokenExpired);
      rateLimited = Boolean(structure.rateLimited);
      if (tokenExpired) runTokenExpired = true;
      if (rateLimited) {
        runRateLimited = true;
        rateLimitMessage =
          structure.error ?? getMetaGraphRuntime()?.cooldownMessage ?? rateLimitMessage;
      }
      const flavorRuntime = getMetaGraphRuntime();
      if (flavorRuntime?.rateLimited) {
        runRateLimited = true;
        rateLimitMessage = flavorRuntime.cooldownMessage ?? rateLimitMessage;
        rateLimited = true;
      }

      const linkError = structure.ok
        ? null
        : (structure.error?.slice(0, 500) ?? null);

      const updateFields: Record<string, unknown> = {
        last_error: linkError,
      };
      if (!rateLimited && !tokenExpired) {
        updateFields.last_synced_at = new Date().toISOString();
      }
      if (structure.placementSyncedAt) {
        updateFields.placement_synced_at = structure.placementSyncedAt;
      }

      await touchClientLinkAttempt(admin, link.id, updateFields);

      return {
        linkId: link.id,
        clientId: link.client_id,
        flavorId: link.flavor_id,
        externalAccountId: link.external_account_id,
        ok: !rateLimited,
        rowsUpserted,
        structureOk,
        campaignsInMeta,
        structureError,
        structureChanges,
        tokenExpired,
        rateLimited: rateLimited || undefined,
        error: rateLimited ? structureError : undefined,
      };
    } catch (e) {
      const err = e as MetaApiError | Error;
      const message = formatMetaErrorMessage(err);
      const code = err instanceof MetaApiError ? err.code : undefined;
      tokenExpired = err instanceof MetaApiError && isMetaTokenExpiredError(code);
      rateLimited = rateLimitedFromError(err);
      if (rateLimited) {
        rateLimitMessage =
          getMetaGraphRuntime()?.cooldownMessage ??
          err.message?.slice(0, 500) ??
          "Límite de Meta alcanzado";
      }
      if (tokenExpired) runTokenExpired = true;
      if (rateLimited) runRateLimited = true;
      await touchClientLinkAttempt(admin, link.id, {
        last_error: message.slice(0, 500),
      });
      return {
        linkId: link.id,
        clientId: link.client_id,
        flavorId: link.flavor_id,
        externalAccountId: link.external_account_id,
        ok: false,
        rowsUpserted,
        structureOk,
        campaignsInMeta,
        structureError,
        structureChanges,
        tokenExpired,
        rateLimited: rateLimited || undefined,
        error: message,
      };
    }
  };

  for (let i = 0; i < accountLinks.length; i++) {
    const link = accountLinks[i]!;
    if (rateLimitedFlavors.has(link.flavor_id) || expiredFlavors.has(link.flavor_id)) {
      if (scope !== "all-flavors") break;
      continue;
    }

    if (autoSyncSwitches) {
      const switches = switchesForFlavor(autoSyncSwitches, link.flavor_id);
      if (!switches.autoSyncEnabled) {
        skippedFlavors.add(link.flavor_id);
        continue;
      }
    }

    if (!checkedCircuitBreaker.has(link.flavor_id)) {
      checkedCircuitBreaker.add(link.flavor_id);
      const cb = await getMetaCircuitBreakerState(admin, link.flavor_id);
      if (cb.active) {
        rateLimitedFlavors.add(link.flavor_id);
        runRateLimited = true;
        rateLimitMessage = cb.message ?? rateLimitMessage;
        if (scope !== "all-flavors") break;
        continue;
      }
    }

    if (cronLocks && !cronLocks.has(link.flavor_id)) {
      const acquired = await tryAcquireMetaSyncCronLock(admin, link.flavor_id);
      if (!acquired) continue;
      cronLocks.add(link.flavor_id);
    }

    const flavorRuntime = getFlavorRuntime(link.flavor_id);
    let lastErrorCode: number | null = null;
    try {
      const result = await withMetaFlavorCredentialsAsync(
        admin,
        link.flavor_id,
        () => syncSingleLink(link),
        {
          runtime: flavorRuntime,
          preferredCredentialId: options.preferredCredentialId,
        },
      );
      accounts.push(result);
      if (result.tokenExpired) {
        expiredFlavors.add(link.flavor_id);
        runTokenExpired = true;
        lastErrorCode = 190;
        await markMetaCredentialInvalid(admin, link.flavor_id, "190");
        await recordMetaAttempt(admin, link.flavor_id, { errorCode: 190 });
      }
      if (result.rateLimited || flavorRuntime.rateLimited) {
        rateLimitedFlavors.add(link.flavor_id);
        runRateLimited = true;
        rateLimitMessage = result.error ?? flavorRuntime.cooldownMessage ?? rateLimitMessage;
        await recordMetaRateLimit(admin, link.flavor_id, {
          regainSeconds: flavorRuntime.regainAfterSec,
          peakPct: flavorRuntime.peakUsagePct,
          errorCode: 17,
        });
      } else if (!result.tokenExpired) {
        await recordMetaAttempt(admin, link.flavor_id, {
          errorCode: result.ok ? null : lastErrorCode,
          peakPct: flavorRuntime.peakUsagePct || null,
        });
      }
    } catch (e) {
      const err = e instanceof Error ? e : new Error("Sync failed");
      const message = formatMetaErrorMessage(err);
      const code = err instanceof MetaApiError ? err.code : undefined;
      const tokenExpired = err instanceof MetaApiError && isMetaTokenExpiredError(code);
      const rateLimited = rateLimitedFromError(err) || flavorRuntime.rateLimited;
      if (tokenExpired) {
        expiredFlavors.add(link.flavor_id);
        runTokenExpired = true;
        await markMetaCredentialInvalid(admin, link.flavor_id, "190");
        await recordMetaAttempt(admin, link.flavor_id, { errorCode: 190 });
      }
      if (rateLimited) {
        rateLimitedFlavors.add(link.flavor_id);
        runRateLimited = true;
        rateLimitMessage = flavorRuntime.cooldownMessage ?? message;
        await recordMetaRateLimit(admin, link.flavor_id, {
          regainSeconds: flavorRuntime.regainAfterSec,
          peakPct: flavorRuntime.peakUsagePct,
          errorCode: code ?? 17,
        });
      } else if (!tokenExpired) {
        await recordMetaAttempt(admin, link.flavor_id, {
          errorCode: code ?? null,
          peakPct: flavorRuntime.peakUsagePct || null,
        });
      }
      accounts.push({
        linkId: link.id,
        clientId: link.client_id,
        flavorId: link.flavor_id,
        externalAccountId: link.external_account_id,
        ok: false,
        rowsUpserted: 0,
        tokenExpired: tokenExpired || undefined,
        rateLimited: rateLimited || undefined,
        error: message,
      });
    }

    if (rateLimitedFlavors.has(link.flavor_id) || expiredFlavors.has(link.flavor_id)) {
      if (scope !== "all-flavors") break;
      continue;
    }
    if (i + 1 < accountLinks.length) {
      await new Promise((r) => setTimeout(r, politeAccountDelayMs()));
    }
  }

  const staleThreshold = new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString();
  let remainingQuery = admin
    .from("client_ad_account_links")
    .select("id", { count: "exact", head: true })
    .eq("source", "meta")
    .eq("active", true)
    .or(`last_synced_at.is.null,last_synced_at.lt.${staleThreshold}`);

  if (scope !== "all-flavors") remainingQuery = remainingQuery.eq("flavor_id", scope.flavor);
  if (credentialFlavors) remainingQuery = remainingQuery.in("flavor_id", credentialFlavors);
  if (options.enforceAutoSync) remainingQuery = remainingQuery.neq("flavor_id", META_CLIENT_ONLY_FLAVOR);
  if (skippedFlavors.size > 0) {
    const ids = [...skippedFlavors].map((id) => JSON.stringify(id)).join(",");
    remainingQuery = remainingQuery.not("flavor_id", "in", `(${ids})`);
  }
  const { count: remainingCount } = await remainingQuery;

  const succeeded = accounts.filter((a) => a.ok).length;
  const failed = accounts.length - succeeded;

  return {
    configured: true,
    days,
    startedAt,
    finishedAt: new Date().toISOString(),
    processed: accounts.length,
    succeeded,
    failed,
    rateLimited: runRateLimited,
    rateLimitMessage,
    remaining: remainingCount ?? 0,
    tokenExpired: runTokenExpired || undefined,
    skippedFlavors: [...skippedFlavors],
    accounts,
  };
}

export { META_TOKEN_EXPIRED_MESSAGE };