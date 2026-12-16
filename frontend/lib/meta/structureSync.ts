import type { SupabaseClient } from "@supabase/supabase-js";
import type { AdAccountLink } from "@/lib/meta/sync";
import { asDossier } from "@/lib/supabase/workspace";
import {
  aggregateInsightRows,
  fetchInsightsAtLevel,
  fetchMetaAds,
  fetchMetaAdSets,
  fetchMetaCampaigns,
  groupInsightsByEntity,
  parsePurchasesFromActions,
  parseRoas,
  type MetaEntityInsightRow,
} from "@/lib/meta/structureGraph";
import { buildTreesFromFlat, mergeMetaStructureIntoDossier } from "@/lib/meta/campaignMerge";
import { getMetaSystemUserToken, getMetaApiVersion } from "@/lib/meta/config";

export type StructureSyncResult = {
  ok: boolean;
  campaignsInMeta: number;
  error?: string;
};

function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addDays(d: Date, days: number): Date {
  const x = new Date(d);
  x.setUTCDate(x.getUTCDate() + days);
  return x;
}

async function fetchAccountCurrency(adAccountId: string): Promise<string> {
  const account = adAccountId.startsWith("act_") ? adAccountId : `act_${adAccountId}`;
  const token = getMetaSystemUserToken();
  const version = getMetaApiVersion();
  if (!token) return "USD";
  const url = new URL(`https://graph.facebook.com/${version}/${account}`);
  url.searchParams.set("access_token", token);
  url.searchParams.set("fields", "currency");
  const res = await fetch(url.toString(), { cache: "no-store" });
  const body = (await res.json().catch(() => ({}))) as { currency?: string };
  return body.currency ?? "USD";
}

export async function syncMetaCampaignStructure(
  admin: SupabaseClient,
  link: AdAccountLink,
  options: { insightDays?: number } = {},
): Promise<StructureSyncResult> {
  const days = Math.min(7, Math.max(1, options.insightDays ?? 7));
  const until = new Date();
  const since = addDays(until, -(days - 1));
  const sinceStr = formatDate(since);
  const untilStr = formatDate(until);

  try {
    const [campaigns, adSets, ads, adInsightRows, currency] = await Promise.all([
      fetchMetaCampaigns(link.external_account_id),
      fetchMetaAdSets(link.external_account_id),
      fetchMetaAds(link.external_account_id),
      fetchInsightsAtLevel(link.external_account_id, "ad", sinceStr, untilStr, "1"),
      fetchAccountCurrency(link.external_account_id),
    ]);

    const grouped = groupInsightsByEntity(adInsightRows, "ad_id");
    const adInsights = new Map<string, ReturnType<typeof aggregateInsightRows>>();
    for (const [adId, rows] of grouped) {
      adInsights.set(adId, aggregateInsightRows(rows));
    }

    const trees = buildTreesFromFlat(campaigns, adSets, ads);
    const mergeCtx = { currency, since: sinceStr, until: untilStr, adInsights };

    const { data: clientRow, error: clientErr } = await admin
      .from("clients")
      .select("dossier")
      .eq("id", link.client_id)
      .maybeSingle();

    if (clientErr) throw clientErr;
    if (!clientRow) {
      return { ok: false, campaignsInMeta: campaigns.length, error: "Cliente no encontrado" };
    }

    const dossier = asDossier(clientRow.dossier);
    const nextDossier = mergeMetaStructureIntoDossier(dossier, trees, mergeCtx);

    const { error: updateErr } = await admin
      .from("clients")
      .update({ dossier: nextDossier, updated_at: new Date().toISOString() })
      .eq("id", link.client_id);

    if (updateErr) throw updateErr;

    await upsertEntityMetricsDaily(admin, link, adInsightRows, currency);

    return { ok: true, campaignsInMeta: campaigns.length };
  } catch (e) {
    const message = e instanceof Error ? e.message.slice(0, 500) : "Error desconocido";
    return { ok: false, campaignsInMeta: 0, error: message };
  }
}

async function upsertEntityMetricsDaily(
  admin: SupabaseClient,
  link: AdAccountLink,
  rows: MetaEntityInsightRow[],
  currency: string,
): Promise<void> {
  const now = new Date().toISOString();
  for (const row of rows) {
    const adId = row.ad_id;
    const metricDate = row.date_start?.slice(0, 10);
    if (!adId || !metricDate) continue;

    const spend = Number(row.spend ?? 0);
    const purchases = parsePurchasesFromActions(row.actions);
    const roas = parseRoas(row.purchase_roas);

    const payload = {
      account_link_id: link.id,
      client_id: link.client_id,
      flavor_id: link.flavor_id,
      source: "meta" as const,
      entity_level: "ad" as const,
      entity_id: adId,
      metric_date: metricDate,
      spend,
      currency,
      impressions: Number(row.impressions ?? 0),
      clicks: Number(row.clicks ?? 0),
      ctr: row.ctr != null ? Number(row.ctr) : null,
      purchases,
      roas,
      updated_at: now,
    };

    const { error } = await admin
      .from("client_ad_entity_metrics_daily")
      .upsert(payload, {
        onConflict: "account_link_id,entity_level,entity_id,metric_date",
      });

    if (error) {
      console.warn("[meta-structure-sync] entity metrics upsert:", error.message);
    }
  }
}