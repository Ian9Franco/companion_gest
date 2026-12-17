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
import { getMetaCredentialFlavorIds, isMetaAdsConfigured, withMetaFlavorCredentials } from "@/lib/meta/credentials";
import { syncMetaCampaignStructure } from "@/lib/meta/structureSync";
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
  remaining: number;
  tokenExpired?: boolean;
  accounts: SyncAccountResult[];
};

function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export async function syncMetaAdMetrics(
  admin: SupabaseClient,
  scope: { flavor: string } | "all-flavors",
  options: { days?: number; clientId?: string; linkId?: string; limit?: number } = {},
): Promise<SyncRunResult> {
  const startedAt = new Date().toISOString();
  const days = Math.min(90, Math.max(1, options.days ?? 7));

  if (!isMetaAdsConfigured(scope === "all-flavors" ? undefined : scope.flavor)) {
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
      accounts: [],
    };
  }

  const credentialFlavors = scope === "all-flavors" ? getMetaCredentialFlavorIds() : null;

  let query = admin
    .from("client_ad_account_links")
    .select(
      "id, client_id, flavor_id, source, external_account_id, name, active, placement_synced_at, placement_insights, account_health, meta_alerts",
    )
    .eq("source", "meta")
    .eq("active", true);

  if (scope !== "all-flavors") query = query.eq("flavor_id", scope.flavor);
  if (credentialFlavors) query = query.in("flavor_id", credentialFlavors);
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
        const { results, conversions } = parseActionsSummary(row.actions);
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
          ctr: row.ctr != null ? Number(row.ctr) : null,
          cpc: row.cpc != null ? Number(row.cpc) : null,
          cpm: row.cpm != null ? Number(row.cpm) : null,
          frequency: row.frequency != null ? Number(row.frequency) : null,
          roas,
          purchase_value: purchaseValue > 0 ? purchaseValue : null,
          results,
          conversions,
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
      if (rateLimited) runRateLimited = true;

      const linkError = structure.ok
        ? null
        : (structure.error?.slice(0, 500) ?? null);

      const updateFields: Record<string, unknown> = {
        last_error: linkError,
        updated_at: new Date().toISOString(),
      };
      if (!rateLimited) {
        updateFields.last_synced_at = new Date().toISOString();
      }

      await admin
        .from("client_ad_account_links")
        .update(updateFields)
        .eq("id", link.id);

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
      rateLimited = isMetaRateLimitError(code, err.message);
      if (tokenExpired) runTokenExpired = true;
      if (rateLimited) runRateLimited = true;
      await admin
        .from("client_ad_account_links")
        .update({
          last_error: message.slice(0, 500),
          updated_at: new Date().toISOString(),
        })
        .eq("id", link.id);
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

  const BATCH_SIZE = 2;
  for (let i = 0; i < accountLinks.length; i += BATCH_SIZE) {
    if (runRateLimited) break;
    const batch = accountLinks.slice(i, i + BATCH_SIZE);
    const settled = await Promise.allSettled(batch.map((link) => withMetaFlavorCredentials(link.flavor_id, () => syncSingleLink(link))));
    for (let j = 0; j < settled.length; j++) {
      const item = settled[j];
      const link = batch[j];
      if (item.status === "fulfilled") {
        accounts.push(item.value);
        if (item.value.rateLimited) runRateLimited = true;
      } else {
        const err = item.reason instanceof Error ? item.reason : new Error("Sync failed");
        const message = formatMetaErrorMessage(err);
        const rateLimited = isMetaRateLimitError(
          err instanceof MetaApiError ? err.code : undefined,
          err.message,
        );
        if (rateLimited) runRateLimited = true;
        accounts.push({
          linkId: link.id,
          clientId: link.client_id,
          flavorId: link.flavor_id,
          externalAccountId: link.external_account_id,
          ok: false,
          rowsUpserted: 0,
          rateLimited: rateLimited || undefined,
          error: message,
        });
      }
    }
    if (runRateLimited) break;
    if (i + BATCH_SIZE < accountLinks.length) {
      await new Promise((r) => setTimeout(r, 400));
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
    remaining: remainingCount ?? 0,
    tokenExpired: runTokenExpired || undefined,
    accounts,
  };
}

export { META_TOKEN_EXPIRED_MESSAGE };