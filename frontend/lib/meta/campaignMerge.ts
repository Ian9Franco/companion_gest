import type { ClientAd, ClientAdResults, ClientAdSet, ClientCampaign, ClientDossier } from "@/lib/types";
import type { AggregatedInsights } from "@/lib/meta/structureGraph";
import {
  aggregateInsightRows,
  ctrFromAgg,
  extractCreativeCopy,
  formatInsightPeriodLabel,
  formatMetaBudgetCents,
  formatMetaMoney,
  mapMetaAdFormat,
  mapMetaAdSetStatus,
  mapMetaAdStatus,
  mapMetaCampaignStatus,
  mapMetaCta,
  mapMetaObjective,
  metaStartDate,
  summarizeTargeting,
  type MetaAdRow,
  type MetaAdSetRow,
  type MetaCampaignRow,
} from "@/lib/meta/structureGraph";
import { findAdMatchAcrossSets, findEntityMatch } from "@/lib/meta/mergeMatch";
import { healMetaCampaigns } from "@/lib/meta/mergeHeal";
import { resultLabelForObjective } from "@/lib/meta/metricsCompare";

export type BuiltMetaTree = {
  campaign: MetaCampaignRow;
  adSets: Array<{ row: MetaAdSetRow; ads: MetaAdRow[] }>;
};

export type MergeContext = {
  currency: string;
  since: string;
  until: string;
  adInsights: Map<string, AggregatedInsights>;
  /** All manual/synced ads in Meta campaigns (for cross-set / account-wide name match). */
  accountAds?: ClientAd[];
};

function makeId(prefix: string): string {
  return `${prefix}_sync_${Math.random().toString(36).slice(2, 10)}`;
}

function unionNotes(a?: string, b?: string): string | undefined {
  const x = a?.trim() ?? "";
  const y = b?.trim() ?? "";
  if (!x) return y || undefined;
  if (!y) return x || undefined;
  if (x === y) return x;
  return x;
}

function isMetaManagedCampaign(c: ClientCampaign): boolean {
  return c.channel === "Meta Ads" && Boolean(c.metaSynced || c.externalId);
}

function formatRoas(roas: number | null): string | undefined {
  if (roas == null || !Number.isFinite(roas)) return undefined;
  const rounded = Math.round(roas * 100) / 100;
  return rounded.toFixed(2).replace(".", ",");
}

function formatCtr(ctr: number): string | undefined {
  if (ctr <= 0) return undefined;
  return `${ctr.toFixed(2).replace(".", ",")}%`;
}

function primaryResultsCount(agg: AggregatedInsights, objective?: string): number {
  const key = (objective ?? "").toUpperCase();
  if (key.includes("TRAFFIC") || key.includes("LINK_CLICK")) {
    return Math.round(agg.clicks);
  }
  if (agg.purchases > 0) return Math.round(agg.purchases);
  if (key.includes("MESSAGE") || key.includes("LEAD")) return 0;
  return Math.round(agg.clicks);
}

function buildAdResults(
  agg: AggregatedInsights,
  ctx: MergeContext,
  campaignObjective?: string,
): ClientAdResults | undefined {
  if (agg.spend <= 0 && agg.clicks <= 0 && agg.impressions <= 0) return undefined;
  const ctr = ctrFromAgg(agg);
  const resultsLabel = resultLabelForObjective(campaignObjective);
  const count = primaryResultsCount(agg, campaignObjective);
  return {
    period: formatInsightPeriodLabel(ctx.since, ctx.until),
    spend: formatMetaMoney(agg.spend, ctx.currency),
    impressions: agg.impressions > 0 ? String(Math.round(agg.impressions)) : undefined,
    clicks: agg.clicks > 0 ? String(Math.round(agg.clicks)) : undefined,
    ctr: formatCtr(ctr),
    purchases: agg.purchases > 0 ? String(Math.round(agg.purchases)) : undefined,
    roas: formatRoas(agg.roas),
    resultsLabel,
    resultsCount: count > 0 ? String(count) : undefined,
  };
}

function mergeAd(
  prev: ClientAd | undefined,
  row: MetaAdRow,
  ctx: MergeContext,
  campaignObjective?: string,
): ClientAd {
  const copy = extractCreativeCopy(row.creative);
  const agg = ctx.adInsights.get(row.id) ?? aggregateInsightRows([]);
  const results = buildAdResults(agg, ctx, campaignObjective);
  const thumb = row.creative?.thumbnail_url || row.creative?.image_url;
  const base: ClientAd = prev ?? {
    id: makeId("ad"),
    name: row.name?.trim() || `Anuncio ${row.id}`,
    format: "Imagen",
    primaryText: "",
    headline: "",
    cta: "Comprar",
    url: "",
    utmParams: "",
    status: "activo",
  };

  const syncedOwned = !prev || prev.metaSynced;
  const nextResults = syncedOwned ? results : (results ?? prev?.results);

  return {
    ...base,
    name: row.name?.trim() || base.name,
    externalId: row.id,
    metaSynced: true,
    metaAbsent: false,
    createdTime: row.created_time ?? base.createdTime,
    format: mapMetaAdFormat(row.creative),
    status: mapMetaAdStatus(row.effective_status ?? row.status),
    headline: copy.headline || base.headline,
    primaryText: copy.primaryText || base.primaryText,
    cta: mapMetaCta(row.creative?.call_to_action_type) || base.cta,
    url: prev?.url?.trim() ? prev.url : copy.url || base.url,
    utmParams: prev?.utmParams?.trim() ? prev.utmParams : base.utmParams,
    notes: unionNotes(prev?.notes, base.notes),
    results: nextResults,
    creativeThumbnailUrl: thumb || prev?.creativeThumbnailUrl,
    creativeImageUrl: row.creative?.image_url || prev?.creativeImageUrl,
  };
}

function mergeAdsForSet(
  metaAds: MetaAdRow[],
  existingAds: ClientAd[],
  accountAdSets: ClientAdSet[],
  ctx: MergeContext,
  campaignObjective?: string,
): ClientAd[] {
  const consumed = new Set<string>();
  const merged: ClientAd[] = [];
  const seenMeta = new Set<string>();

  for (const adRow of metaAds) {
    const metaName = adRow.name?.trim() || "";
    let matched = findEntityMatch(existingAds, {
      metaId: adRow.id,
      metaName,
      consumedLocalIds: consumed,
    });
    if (!matched) {
      const inCampaign = findAdMatchAcrossSets(accountAdSets, {
        metaId: adRow.id,
        metaName,
        consumedLocalIds: consumed,
      });
      if (inCampaign) {
        matched =
          existingAds.find((a) => a.id === inCampaign.id) ??
          (ctx.accountAds?.find((a) => a.id === inCampaign.id) as ClientAd | undefined);
      }
    }
    if (!matched && ctx.accountAds?.length) {
      matched = findEntityMatch(ctx.accountAds, {
        metaId: adRow.id,
        metaName,
        consumedLocalIds: consumed,
      });
    }
    if (matched) consumed.add(matched.id);
    seenMeta.add(adRow.id);
    merged.push(mergeAd(matched, adRow, ctx, campaignObjective));
  }

  for (const manual of existingAds) {
    if (consumed.has(manual.id)) continue;
    if (manual.metaSynced && manual.externalId) {
      if (!seenMeta.has(manual.externalId)) {
        merged.push({
          ...manual,
          metaAbsent: true,
          status: manual.status === "activo" ? "pausado" : manual.status,
        });
      }
      continue;
    }
    if (!manual.externalId && !manual.metaSynced) {
      merged.push(manual);
    }
  }

  return merged;
}

function mergeAdSet(
  prev: ClientAdSet | undefined,
  row: MetaAdSetRow,
  ads: MetaAdRow[],
  ctx: MergeContext,
  siblingSets: ClientAdSet[],
  campaignObjective?: string,
): ClientAdSet {
  const audienceLabel = summarizeTargeting(row.targeting);
  const base: ClientAdSet = prev ?? {
    id: makeId("adset"),
    name: row.name?.trim() || `Conjunto ${row.id}`,
    status: "activo",
    ads: [],
  };
  const existingAds = prev?.ads ?? [];

  return {
    ...base,
    name: row.name?.trim() || base.name,
    externalId: row.id,
    metaSynced: true,
    metaAbsent: false,
    createdTime: row.created_time ?? base.createdTime,
    status: mapMetaAdSetStatus(row.effective_status ?? row.status),
    dailyBudget: formatMetaBudgetCents(row.daily_budget, ctx.currency) ?? base.dailyBudget,
    audienceId: base.audienceId,
    audienceLabel: audienceLabel || base.audienceLabel,
    notes: unionNotes(prev?.notes, base.notes),
    ads: mergeAdsForSet(ads, existingAds, siblingSets, ctx, campaignObjective),
  };
}

function mergeCampaign(
  prev: ClientCampaign | undefined,
  tree: BuiltMetaTree,
  ctx: MergeContext,
): ClientCampaign {
  const { campaign: row, adSets: sets } = tree;
  const base: ClientCampaign = prev ?? {
    id: makeId("cmp"),
    name: row.name?.trim() || `Campaña ${row.id}`,
    channel: "Meta Ads",
    monthlyBudget: "",
    status: "activa",
    adSets: [],
  };

  let campSpend = 0;
  let campPurchases = 0;

  const existingSets = base.adSets ?? [];
  const consumedSetIds = new Set<string>();
  const mergedSets: ClientAdSet[] = [];
  const seenSetMeta = new Set<string>();

  const siblingSetsAll = existingSets;

  for (const { row: setRow, ads } of sets) {
    const matched = findEntityMatch(existingSets, {
      metaId: setRow.id,
      metaName: setRow.name?.trim() || "",
      consumedLocalIds: consumedSetIds,
    });
    if (matched) consumedSetIds.add(matched.id);
    seenSetMeta.add(setRow.id);
    const campaignObjective = row.objective;
    const merged = mergeAdSet(matched, setRow, ads, ctx, siblingSetsAll, campaignObjective);
    for (const ad of merged.ads) {
      if (ad.metaAbsent) continue;
      const agg = ad.externalId ? ctx.adInsights.get(ad.externalId) : undefined;
      if (agg) {
        campSpend += agg.spend;
        campPurchases += agg.purchases;
      }
    }
    mergedSets.push(merged);
  }

  for (const manual of existingSets) {
    if (consumedSetIds.has(manual.id)) continue;
    if (manual.metaSynced && manual.externalId) {
      if (!seenSetMeta.has(manual.externalId)) {
        mergedSets.push({
          ...manual,
          metaAbsent: true,
          status: "pausado",
          ads: (manual.ads ?? []).map((a) =>
            a.metaSynced
              ? { ...a, metaAbsent: true, status: a.status === "activo" ? "pausado" : a.status }
              : a,
          ),
        });
      }
      continue;
    }
    if (!manual.externalId && !manual.metaSynced) {
      mergedSets.push(manual);
    }
  }

  return {
    ...base,
    channel: "Meta Ads",
    name: row.name?.trim() || base.name,
    externalId: row.id,
    metaSynced: true,
    metaAbsent: false,
    createdTime: row.created_time ?? base.createdTime,
    objective: mapMetaObjective(row.objective),
    status: mapMetaCampaignStatus(row.effective_status, row.status),
    dailyBudget: formatMetaBudgetCents(row.daily_budget, ctx.currency) ?? base.dailyBudget,
    startDate: metaStartDate(row.start_time) ?? base.startDate,
    endDate: metaStartDate(row.stop_time) ?? base.endDate,
    monthlyBudget: base.monthlyBudget,
    notes: unionNotes(prev?.notes, base.notes),
    adSets: mergedSets,
    metaSevenDaySpend:
      campSpend > 0 ? formatMetaMoney(campSpend, ctx.currency) : base.metaSevenDaySpend,
    metaSevenDayPurchases:
      campPurchases > 0 ? String(Math.round(campPurchases)) : base.metaSevenDayPurchases,
  };
}

export function mergeMetaStructureIntoDossier(
  dossier: ClientDossier,
  trees: BuiltMetaTree[],
  ctx: MergeContext,
): ClientDossier {
  const existing = dossier.activeCampaigns ?? [];
  const nonMeta = existing.filter((c) => c.channel !== "Meta Ads");
  const metaPool = existing.filter((c) => c.channel === "Meta Ads");

  const accountAds = metaPool.flatMap((c) =>
    (c.adSets ?? []).flatMap((as) => as.ads ?? []),
  );
  const mergeCtx: MergeContext = { ...ctx, accountAds };

  const mergedMeta: ClientCampaign[] = [];
  const seenCampaignMeta = new Set<string>();
  const consumedCampaignIds = new Set<string>();

  for (const tree of trees) {
    const id = tree.campaign.id;
    seenCampaignMeta.add(id);
    const matched = findEntityMatch(metaPool, {
      metaId: id,
      metaName: tree.campaign.name?.trim() || "",
      consumedLocalIds: consumedCampaignIds,
    });
    if (matched) consumedCampaignIds.add(matched.id);
    mergedMeta.push(mergeCampaign(matched, tree, mergeCtx));
  }

  for (const manual of metaPool) {
    if (consumedCampaignIds.has(manual.id)) continue;
    if (manual.metaSynced && manual.externalId && !seenCampaignMeta.has(manual.externalId)) {
      mergedMeta.push({
        ...manual,
        metaAbsent: true,
        status: "pausada",
        adSets: (manual.adSets ?? []).map((as) => ({
          ...as,
          metaAbsent: as.metaSynced ? true : as.metaAbsent,
          status: as.metaSynced && as.status === "activo" ? "pausado" : as.status,
        })),
      });
      continue;
    }
    if (!manual.metaSynced && !manual.externalId) {
      mergedMeta.push(manual);
    }
  }

  const healed = healMetaCampaigns(mergedMeta);

  return {
    ...dossier,
    audiences: dossier.audiences,
    activeCampaigns: [...healed, ...nonMeta],
    metaCampaignsLastSyncedAt: new Date().toISOString(),
  };
}

export function buildTreesFromFlat(
  campaigns: MetaCampaignRow[],
  adSets: MetaAdSetRow[],
  ads: MetaAdRow[],
): BuiltMetaTree[] {
  const adsBySet = new Map<string, MetaAdRow[]>();
  for (const ad of ads) {
    const setId = ad.adset_id;
    if (!setId) continue;
    const list = adsBySet.get(setId) ?? [];
    list.push(ad);
    adsBySet.set(setId, list);
  }

  const setsByCampaign = new Map<string, MetaAdSetRow[]>();
  for (const set of adSets) {
    const campId = set.campaign_id;
    if (!campId) continue;
    const list = setsByCampaign.get(campId) ?? [];
    list.push(set);
    setsByCampaign.set(campId, list);
  }

  return campaigns.map((campaign) => ({
    campaign,
    adSets: (setsByCampaign.get(campaign.id) ?? []).map((row) => ({
      row,
      ads: adsBySet.get(row.id) ?? [],
    })),
  }));
}
