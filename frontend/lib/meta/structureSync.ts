import type { SupabaseClient } from "@supabase/supabase-js";
import type { AdAccountLink } from "@/lib/meta/sync";
import { asDossier } from "@/lib/supabase/workspace";
import {
  fetchAccountCurrency,
  fetchRecentAccountActivities,
  type MetaAccountActivityRow,
} from "@/lib/meta/accountGraph";
import {
  aggregateInsightRows,
  fetchActiveMetaStructure,
  fetchInsightsAtLevel,
  groupInsightsByEntity,
  parsePurchasesFromActions,
  parseRoas,
  type MetaEntityInsightRow,
} from "@/lib/meta/structureGraph";
import { buildTreesFromFlat, mergeMetaStructureIntoDossier } from "@/lib/meta/campaignMerge";
import { computeMetaStructureChanges, type MetaSyncChange } from "@/lib/meta/syncChanges";
import { formatMetaErrorMessage, isMetaRateLimitError } from "@/lib/meta/tokens";
import { MetaApiError } from "@/lib/meta/graph";

export type StructureSyncResult = {
  ok: boolean;
  campaignsInMeta: number;
  error?: string;
  tokenExpired?: boolean;
  rateLimited?: boolean;
  changes?: MetaSyncChange[];
};

function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addDays(d: Date, days: number): Date {
  const x = new Date(d);
  x.setUTCDate(x.getUTCDate() + days);
  return x;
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
    const { campaigns, adSets, ads } = await fetchActiveMetaStructure(link.external_account_id);
    const activeAdIds = new Set(ads.map((a) => a.id));

    const [adInsightRows, currency] = await Promise.all([
      fetchInsightsAtLevel(
        link.external_account_id,
        "ad",
        sinceStr,
        untilStr,
        "1",
        { activeAdIds },
      ),
      fetchAccountCurrency(link.external_account_id),
    ]);

    const grouped = groupInsightsByEntity(adInsightRows, "ad_id");
    const adInsights = new Map<string, ReturnType<typeof aggregateInsightRows>>();
    for (const [adId, rows] of grouped) {
      adInsights.set(adId, aggregateInsightRows(rows));
    }

    const trees = buildTreesFromFlat(campaigns, adSets, ads);
    const mergeCtx = {
      currency,
      since: sinceStr,
      until: untilStr,
      adInsights,
    };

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
    const changes = computeMetaStructureChanges(dossier, nextDossier);

    const { error: updateErr } = await admin
      .from("clients")
      .update({ dossier: nextDossier, updated_at: new Date().toISOString() })
      .eq("id", link.client_id);

    if (updateErr) throw updateErr;

    await upsertEntityMetricsDaily(admin, link, adInsightRows, currency);

    const enrichedChanges = await enrichAndPersistStructureChanges(admin, link, changes);

    return { ok: true, campaignsInMeta: campaigns.length, changes: enrichedChanges };
  } catch (e) {
    const err = e as Error;
    const message = formatMetaErrorMessage(err);
    const code = e instanceof MetaApiError ? e.code : undefined;
    return {
      ok: false,
      campaignsInMeta: 0,
      error: message,
      tokenExpired: code === 190,
      rateLimited: isMetaRateLimitError(code, err.message),
    };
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

function getLocalSyncDateArt(now: Date): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Argentina/Buenos_Aires",
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

function resolveActorForChange(
  change: MetaSyncChange,
  activities: MetaAccountActivityRow[],
): string | undefined {
  for (const act of activities) {
    if (!act.actor_name) continue;
    if (act.object_id && act.object_id === change.externalId) {
      return act.actor_name;
    }
  }
  for (const act of activities) {
    if (!act.actor_name) continue;
    if (act.object_name && act.object_name === change.name) {
      return act.actor_name;
    }
  }
  return undefined;
}

async function enrichAndPersistStructureChanges(
  admin: SupabaseClient,
  link: AdAccountLink,
  changes: MetaSyncChange[],
): Promise<MetaSyncChange[]> {
  if (!changes.length) return changes;

  let activities: MetaAccountActivityRow[] = [];
  try {
    const sinceUnix = Math.floor((Date.now() - 48 * 60 * 60 * 1000) / 1000);
    activities = await fetchRecentAccountActivities(link.external_account_id, sinceUnix);
  } catch {
    // Best-effort: some accounts may not expose /activities with ads_read.
  }

  const enriched = changes.map((c) => {
    const actorName = resolveActorForChange(c, activities);
    return actorName ? { ...c, actorName } : c;
  });

  const now = new Date();
  const syncedAt = now.toISOString();
  const syncDate = getLocalSyncDateArt(now);

  const rows = enriched.map((c) => ({
    account_link_id: link.id,
    client_id: link.client_id,
    flavor_id: link.flavor_id,
    source: "meta",
    sync_date: syncDate,
    synced_at: syncedAt,
    change_kind: c.kind,
    entity_level: c.level,
    external_id: c.externalId,
    entity_name: c.name,
    changed_fields: c.changes ?? [],
    field_diffs: c.fieldDiffs ?? [],
    actor_name: c.actorName ?? null,
  }));

  const { error } = await admin
    .from("client_ad_structure_changes")
    .upsert(rows, {
      onConflict: "account_link_id,sync_date,change_kind,entity_level,external_id",
      ignoreDuplicates: true,
    });

  if (error) {
    console.warn("[meta-structure-sync] structure changes upsert:", error.message);
  }

  return enriched;
}