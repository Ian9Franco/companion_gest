import type { SupabaseClient } from "@supabase/supabase-js";
import {
  fetchAccountDailyInsights,
  resetMetaAccountTokenCache,
} from "@/lib/meta/accountGraph";
import {
  parseActionsSummary,
  MetaApiError,
} from "@/lib/meta/graph";
import { isMetaAdsConfigured } from "@/lib/meta/config";
import { syncMetaCampaignStructure } from "@/lib/meta/structureSync";
import {
  formatMetaErrorMessage,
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
};

export type SyncAccountResult = {
  linkId: string;
  clientId: string;
  externalAccountId: string;
  ok: boolean;
  rowsUpserted: number;
  structureOk?: boolean;
  campaignsInMeta?: number;
  structureError?: string;
  structureChanges?: MetaSyncChange[];
  tokenExpired?: boolean;
  error?: string;
};

export type SyncRunResult = {
  configured: boolean;
  days: number;
  startedAt: string;
  finishedAt: string;
  tokenExpired?: boolean;
  accounts: SyncAccountResult[];
};

function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addDays(d: Date, days: number): Date {
  const x = new Date(d);
  x.setUTCDate(x.getUTCDate() + days);
  return x;
}

export async function syncMetaAdMetrics(
  admin: SupabaseClient,
  options: { days?: number; clientId?: string; linkId?: string } = {},
): Promise<SyncRunResult> {
  const startedAt = new Date().toISOString();
  const days = Math.min(90, Math.max(1, options.days ?? 7));

  if (!isMetaAdsConfigured()) {
    return {
      configured: false,
      days,
      startedAt,
      finishedAt: new Date().toISOString(),
      accounts: [],
    };
  }

  resetMetaAccountTokenCache();

  let query = admin
    .from("client_ad_account_links")
    .select("id, client_id, flavor_id, source, external_account_id, name, active")
    .eq("source", "meta")
    .eq("active", true);

  if (options.clientId) query = query.eq("client_id", options.clientId);
  if (options.linkId) query = query.eq("id", options.linkId);

  const { data: links, error } = await query;
  if (error) throw error;

  const until = new Date();
  const since = addDays(until, -(days - 1));
  const sinceStr = formatDate(since);
  const untilStr = formatDate(until);

  const accountLinks = (links ?? []) as AdAccountLink[];
  const accounts: SyncAccountResult[] = [];
  let runTokenExpired = false;

  const syncSingleLink = async (link: AdAccountLink): Promise<SyncAccountResult> => {
    let rowsUpserted = 0;
    let structureOk: boolean | undefined;
    let campaignsInMeta: number | undefined;
    let structureError: string | undefined;
    let structureChanges: MetaSyncChange[] | undefined;
    let tokenExpired = false;
    try {
      const insights = await fetchAccountDailyInsights(
        link.external_account_id,
        sinceStr,
        untilStr,
      );

      for (const row of insights) {
        const metricDate = row.date_start?.slice(0, 10);
        if (!metricDate) continue;
        const { results, conversions } = parseActionsSummary(row.actions);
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
      if (tokenExpired) runTokenExpired = true;

      const linkError = structure.ok
        ? null
        : (structure.error?.slice(0, 500) ?? null);

      await admin
        .from("client_ad_account_links")
        .update({
          last_synced_at: new Date().toISOString(),
          last_error: linkError,
          updated_at: new Date().toISOString(),
        })
        .eq("id", link.id);

      return {
        linkId: link.id,
        clientId: link.client_id,
        externalAccountId: link.external_account_id,
        ok: true,
        rowsUpserted,
        structureOk,
        campaignsInMeta,
        structureError,
        structureChanges,
        tokenExpired,
      };
    } catch (e) {
      const err = e as MetaApiError | Error;
      const message = formatMetaErrorMessage(err);
      tokenExpired = err instanceof MetaApiError && isMetaTokenExpiredError(err.code);
      if (tokenExpired) runTokenExpired = true;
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
        externalAccountId: link.external_account_id,
        ok: false,
        rowsUpserted,
        structureOk,
        campaignsInMeta,
        structureError,
        structureChanges,
        tokenExpired,
        error: message,
      };
    }
  };

  const BATCH_SIZE = 3;
  for (let i = 0; i < accountLinks.length; i += BATCH_SIZE) {
    const batch = accountLinks.slice(i, i + BATCH_SIZE);
    const settled = await Promise.allSettled(batch.map((link) => syncSingleLink(link)));
    for (let j = 0; j < settled.length; j++) {
      const item = settled[j];
      const link = batch[j];
      if (item.status === "fulfilled") {
        accounts.push(item.value);
      } else {
        const message = formatMetaErrorMessage(
          item.reason instanceof Error ? item.reason : new Error("Sync failed"),
        );
        accounts.push({
          linkId: link.id,
          clientId: link.client_id,
          externalAccountId: link.external_account_id,
          ok: false,
          rowsUpserted: 0,
          error: message,
        });
      }
    }
  }

  return {
    configured: true,
    days,
    startedAt,
    finishedAt: new Date().toISOString(),
    tokenExpired: runTokenExpired || undefined,
    accounts,
  };
}

export { META_TOKEN_EXPIRED_MESSAGE };