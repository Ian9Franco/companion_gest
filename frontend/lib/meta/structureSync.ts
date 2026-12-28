import type { SupabaseClient } from "@supabase/supabase-js";
import type { AdAccountLink } from "@/lib/meta/sync";
import { asDossier } from "@/lib/supabase/workspace";
import {
  fetchAccountMeta,
  fetchRecentAccountActivities,
  type MetaAccountActivityRow,
} from "@/lib/meta/accountGraph";
import { persistMetaAccountExtras } from "@/lib/meta/accountExtrasSync";
import { parseActionsSummary } from "@/lib/meta/graph";
import { primaryResultsCount } from "@/lib/meta/metricsCompare";
import {
  ENTITY_METRICS_DISPLAY_DAYS,
  ENTITY_METRICS_STORAGE_DAYS,
  formatDateUtc,
  addDaysUtc,
} from "@/lib/meta/syncWindow";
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
import { buildMetaStructurePushSummary } from "@/lib/meta/structurePushSummary";
import { formatMetaErrorMessage, isMetaRateLimitError } from "@/lib/meta/tokens";
import { MetaApiError } from "@/lib/meta/graph";
import { fieldDiffsFromActivityExtra } from "@/lib/meta/activityExtras";

export type StructureSyncResult = {
  ok: boolean;
  campaignsInMeta: number;
  error?: string;
  tokenExpired?: boolean;
  rateLimited?: boolean;
  placementSyncedAt?: string | null;
  changes?: MetaSyncChange[];
};

export async function syncMetaCampaignStructure(
  admin: SupabaseClient,
  link: AdAccountLink,
  options: { insightDays?: number } = {},
): Promise<StructureSyncResult> {
  const days = Math.min(7, Math.max(1, options.insightDays ?? 7));
  const displayDays = Math.min(ENTITY_METRICS_DISPLAY_DAYS, days);
  const until = new Date();
  const sinceStorage = addDaysUtc(until, -(ENTITY_METRICS_STORAGE_DAYS - 1));
  const sinceDisplay = addDaysUtc(until, -(displayDays - 1));
  const sinceStorageStr = formatDateUtc(sinceStorage);
  const sinceDisplayStr = formatDateUtc(sinceDisplay);
  const untilStr = formatDateUtc(until);

  try {
    const { campaigns, adSets, ads, alertAds } = await fetchActiveMetaStructure(
      link.external_account_id,
    );
    const activeAdIds = new Set(ads.map((a) => a.id));

    const [adInsightRowsAll, campaignInsightRowsAll, accountMeta] = await Promise.all([
      fetchInsightsAtLevel(
        link.external_account_id,
        "ad",
        sinceStorageStr,
        untilStr,
        "1",
        { activeAdIds },
      ),
      fetchInsightsAtLevel(
        link.external_account_id,
        "campaign",
        sinceStorageStr,
        untilStr,
        "1",
      ),
      fetchAccountMeta(link.external_account_id),
    ]);

    const currency = accountMeta.currency ?? "USD";
    const adInsightRows = adInsightRowsAll.filter(
      (r) => r.date_start && r.date_start.slice(0, 10) >= sinceDisplayStr,
    );

    const grouped = groupInsightsByEntity(adInsightRows, "ad_id");
    const adInsights = new Map<string, ReturnType<typeof aggregateInsightRows>>();
    for (const [adId, rows] of grouped) {
      adInsights.set(adId, aggregateInsightRows(rows));
    }

    const trees = buildTreesFromFlat(campaigns, adSets, ads);
    const mergeCtx = {
      currency,
      since: sinceDisplayStr,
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
    const hadSyncedBefore =
      Boolean(dossier.metaCampaignsLastSyncedAt) ||
      (dossier.activeCampaigns ?? []).some((c) => c.metaSynced);
    const nextDossier = mergeMetaStructureIntoDossier(dossier, trees, mergeCtx);

    // Actualizar `dossier.budget` dinámicamente en cada sync (presupuesto diario activo + gasto MTD real)
    const activeDailyBudgetSum = campaigns.reduce((sum, c) => {
      if ((c.effective_status ?? c.status ?? "").toUpperCase() !== "ACTIVE") return sum;
      const cents = Number(c.daily_budget ?? 0);
      return Number.isFinite(cents) && cents > 0 ? sum + cents / 100 : sum;
    }, 0);
    const monthStartStr = `${untilStr.slice(0, 7)}-01`;
    const { data: mtdRows } = await admin
      .from("client_ad_metrics_daily")
      .select("spend")
      .eq("account_link_id", link.id)
      .gte("metric_date", monthStartStr)
      .lte("metric_date", untilStr);
    const spentToDate = (mtdRows ?? []).reduce((sum, r) => sum + Number(r.spend ?? 0), 0);

    if (nextDossier.budget || activeDailyBudgetSum > 0 || spentToDate > 0) {
      const normalizedCurrency: "ARS" | "USD" | "EUR" =
        currency === "USD" || currency === "EUR" ? currency : "ARS";
      nextDossier.budget = {
        currency: nextDossier.budget?.currency || normalizedCurrency,
        totalAmount: nextDossier.budget?.totalAmount ?? 0,
        confirmed: nextDossier.budget?.confirmed ?? false,
        ...nextDossier.budget,
        dailyAmount: activeDailyBudgetSum > 0 ? Math.round(activeDailyBudgetSum * 100) / 100 : nextDossier.budget?.dailyAmount,
        spentToDate: Math.round(spentToDate * 100) / 100,
        dataDate: untilStr,
      };
    }

    const changes = hadSyncedBefore
      ? computeMetaStructureChanges(dossier, nextDossier)
      : [];

    const { error: updateErr } = await admin
      .from("clients")
      .update({ dossier: nextDossier, updated_at: new Date().toISOString() })
      .eq("id", link.client_id);

    if (updateErr) throw updateErr;

    const campaignMetaById = new Map<string, { objective?: string; name?: string }>();
    for (const c of campaigns) {
      campaignMetaById.set(c.id, { objective: c.objective, name: c.name });
    }
    for (const c of nextDossier.activeCampaigns ?? []) {
      if (c.externalId && !campaignMetaById.has(c.externalId)) {
        campaignMetaById.set(c.externalId, { objective: c.objective, name: c.name });
      }
    }

    await upsertEntityMetricsDaily(
      admin,
      link,
      adInsightRowsAll,
      campaignInsightRowsAll,
      currency,
      campaignMetaById,
    );

    const adNames = new Map<string, string>();
    for (const a of ads) adNames.set(a.id, a.name?.trim() || a.id);
    for (const a of alertAds) adNames.set(a.id, a.name?.trim() || a.id);

    const extras = await persistMetaAccountExtras(admin, link, accountMeta, {
      since7: sinceDisplayStr,
      until7: untilStr,
      alertAds,
      adInsightRows: adInsightRowsAll,
      nextDossier,
      adNames,
    });

    const enrichedChanges = await enrichAndPersistStructureChanges(admin, link, changes);

    return {
      ok: true,
      campaignsInMeta: campaigns.length,
      placementSyncedAt: extras.placementSyncedAt,
      changes: enrichedChanges,
    };
  } catch (e) {
    const err = e as Error;
    const message = formatMetaErrorMessage(err);
    const code = e instanceof MetaApiError ? e.code : undefined;
    return {
      ok: false,
      campaignsInMeta: 0,
      error: message,
      tokenExpired: code === 190,
      rateLimited:
        (e instanceof MetaApiError && e.rateLimited) ||
        isMetaRateLimitError(code, err.message, e instanceof MetaApiError ? e.status : undefined),
    };
  }
}

async function upsertEntityMetricsDaily(
  admin: SupabaseClient,
  link: AdAccountLink,
  adRows: MetaEntityInsightRow[],
  campaignRows: MetaEntityInsightRow[],
  currency: string,
  campaignMetaById: Map<string, { objective?: string; name?: string }>,
): Promise<void> {
  const now = new Date().toISOString();

  const buildPayload = (
    entityLevel: "campaign" | "ad",
    entityId: string,
    campaignId: string | null,
    row: MetaEntityInsightRow,
  ) => {
    const metricDate = row.date_start?.slice(0, 10);
    if (!metricDate) return null;

    const spend = Number(row.spend ?? 0);
    const clicks = Number(row.clicks ?? 0);
    const actionSummary = parseActionsSummary(row.actions);
    const purchases = parsePurchasesFromActions(row.actions);
    const roas = parseRoas(row.purchase_roas);
    const campMeta = campaignId ? campaignMetaById.get(campaignId) : undefined;
    const results = primaryResultsCount(
      {
        clicks,
        linkClicks: actionSummary.linkClicks,
        purchases,
        messages: actionSummary.messages,
        leads: actionSummary.leads,
      },
      campMeta?.objective,
      campMeta?.name,
    );

    return {
      account_link_id: link.id,
      client_id: link.client_id,
      flavor_id: link.flavor_id,
      source: "meta" as const,
      entity_level: entityLevel,
      entity_id: entityId,
      campaign_id: campaignId,
      metric_date: metricDate,
      spend,
      currency,
      impressions: Number(row.impressions ?? 0),
      clicks,
      link_clicks: Math.round(actionSummary.linkClicks),
      landing_page_views: Math.round(actionSummary.landingPageViews),
      ctr: row.ctr != null ? Number(row.ctr) : null,
      purchases,
      roas,
      results,
      messages: actionSummary.messages,
      leads: actionSummary.leads,
      frequency: row.frequency != null ? Number(row.frequency) : null,
      updated_at: now,
    };
  };

  for (const row of adRows) {
    if (!row.ad_id) continue;
    const payload = buildPayload("ad", row.ad_id, row.campaign_id ?? null, row);
    if (!payload) continue;
    const { error } = await admin
      .from("client_ad_entity_metrics_daily")
      .upsert(payload, {
        onConflict: "account_link_id,entity_level,entity_id,metric_date",
      });
    if (error) {
      console.warn("[meta-structure-sync] ad entity metrics upsert:", error.message);
    }
  }

  for (const row of campaignRows) {
    if (!row.campaign_id) continue;
    const payload = buildPayload("campaign", row.campaign_id, row.campaign_id, row);
    if (!payload) continue;
    const { error } = await admin
      .from("client_ad_entity_metrics_daily")
      .upsert(payload, {
        onConflict: "account_link_id,entity_level,entity_id,metric_date",
      });
    if (error) {
      console.warn("[meta-structure-sync] campaign entity metrics upsert:", error.message);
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

function resolveActivityForChange(
  change: MetaSyncChange,
  activities: MetaAccountActivityRow[],
): { actorName?: string; occurredAt?: string } {
  for (const act of activities) {
    if (act.object_id && act.object_id === change.externalId) {
      const occurredAt = act.event_time ? new Date(act.event_time) : undefined;
      return {
        actorName: act.actor_name ?? undefined,
        occurredAt:
          occurredAt && !Number.isNaN(occurredAt.getTime())
            ? occurredAt.toISOString()
            : undefined,
      };
    }
  }
  for (const act of activities) {
    if (act.object_name && act.object_name === change.name) {
      const occurredAt = act.event_time ? new Date(act.event_time) : undefined;
      return {
        actorName: act.actor_name ?? undefined,
        occurredAt:
          occurredAt && !Number.isNaN(occurredAt.getTime())
            ? occurredAt.toISOString()
            : undefined,
      };
    }
  }
  return {};
}

function mapActivityEvent(
  eventType?: string,
): { kind: MetaSyncChange["kind"]; level: MetaSyncChange["level"]; field?: string } | null {
  if (!eventType) return null;
  const e = eventType.toLowerCase();

  let level: MetaSyncChange["level"] | null = null;
  if (e.includes("ad_set") || e.includes("adset")) level = "adset";
  else if (e.includes("campaign")) level = "campaign";
  else if (e.includes("_ad") || e.startsWith("ad_")) level = "ad";
  if (!level) return null;

  if (e.startsWith("create_") || e.includes("_created")) {
    return { kind: "added", level };
  }
  if (
    e.includes("pause") ||
    e.includes("deactivate") ||
    e.includes("delete") ||
    e.includes("archive")
  ) {
    return { kind: "deactivated", level };
  }
  if (e.startsWith("update_") || e.includes("edit") || e.includes("change")) {
    const field = e.includes("budget")
      ? "dailyBudget"
      : e.includes("status")
        ? "status"
        : e.includes("name")
          ? "name"
          : undefined;
    return { kind: "changed", level, field };
  }
  return null;
}

async function enrichAndPersistStructureChanges(
  admin: SupabaseClient,
  link: AdAccountLink,
  changes: MetaSyncChange[],
): Promise<MetaSyncChange[]> {
  let activities: MetaAccountActivityRow[] = [];
  try {
    const sinceUnix = Math.floor((Date.now() - 7 * 24 * 60 * 60 * 1000) / 1000);
    activities = await fetchRecentAccountActivities(link.external_account_id, sinceUnix);
  } catch {
    // Best-effort: some accounts may not expose /activities with ads_read.
  }

  const now = new Date();
  const syncedAt = now.toISOString();
  const syncDate = getLocalSyncDateArt(now);

  const enriched = changes.map((c) => {
    const matched = resolveActivityForChange(c, activities);
    return {
      ...c,
      actorName: matched.actorName ?? c.actorName,
      occurredAt: matched.occurredAt,
    };
  });

  const rows = enriched.map((c) => ({
    account_link_id: link.id,
    client_id: link.client_id,
    flavor_id: link.flavor_id,
    source: "meta",
    sync_date: syncDate,
    synced_at: syncedAt,
    occurred_at: c.occurredAt ?? syncedAt,
    ad_account_id: link.external_account_id,
    change_kind: c.kind,
    entity_level: c.level,
    external_id: c.externalId,
    entity_name: c.name,
    changed_fields: c.changes ?? [],
    field_diffs: c.fieldDiffs ?? [],
    actor_name: c.actorName ?? null,
  }));

  const seenKeys = new Set(
    rows.map((r) => `${r.sync_date}:${r.change_kind}:${r.entity_level}:${r.external_id}`),
  );

  for (const act of activities) {
    if (!act.object_id || !act.object_name) continue;
    const mapped = mapActivityEvent(act.event_type);
    if (!mapped) continue;

    const eventDate = act.event_time ? new Date(act.event_time) : now;
    const actSyncDate = Number.isNaN(eventDate.getTime())
      ? syncDate
      : getLocalSyncDateArt(eventDate);
    const key = `${actSyncDate}:${mapped.kind}:${mapped.level}:${act.object_id}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    const eventIso = Number.isNaN(eventDate.getTime()) ? syncedAt : eventDate.toISOString();
    const activityDiffs = fieldDiffsFromActivityExtra(act.extra_data, mapped.field);
    rows.push({
      account_link_id: link.id,
      client_id: link.client_id,
      flavor_id: link.flavor_id,
      source: "meta",
      sync_date: actSyncDate,
      synced_at: eventIso,
      occurred_at: eventIso,
      ad_account_id: link.external_account_id,
      change_kind: mapped.kind,
      entity_level: mapped.level,
      external_id: act.object_id,
      entity_name: act.object_name,
      changed_fields:
        activityDiffs.length > 0
          ? [...new Set(activityDiffs.map((d) => d.field))]
          : mapped.field
            ? [mapped.field]
            : [],
      field_diffs: activityDiffs,
      actor_name: act.actor_name ?? null,
    });
  }

  if (rows.length > 0) {
    const { error } = await admin
      .from("client_ad_structure_changes")
      .upsert(rows, {
        onConflict: "account_link_id,sync_date,change_kind,entity_level,external_id",
        ignoreDuplicates: true,
      });

    if (error) {
      console.warn("[meta-structure-sync] structure changes upsert:", error.message);
    } else {
      const summary = buildMetaStructurePushSummary(
        rows.length,
        rows.slice(0, 3).map((r) => ({
          entity_name: r.entity_name,
          change_kind: r.change_kind,
        }))
      );
      const { error: pushEnqueueError } = await admin.rpc("enqueue_meta_structure_push", {
        p_client_id: link.client_id,
        p_flavor_id: link.flavor_id,
        p_batch_synced_at: syncedAt,
        p_change_count: rows.length,
        p_summary: summary,
      });
      if (pushEnqueueError) {
        console.warn("[meta-structure-sync] push enqueue:", pushEnqueueError.message);
      }
    }
  }

  return enriched;
}