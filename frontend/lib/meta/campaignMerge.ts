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

export type BuiltMetaTree = {
  campaign: MetaCampaignRow;
  adSets: Array<{ row: MetaAdSetRow; ads: MetaAdRow[] }>;
};

export type MergeContext = {
  currency: string;
  since: string;
  until: string;
  adInsights: Map<string, AggregatedInsights>;
};

function makeId(prefix: string): string {
  return `${prefix}_sync_${Math.random().toString(36).slice(2, 10)}`;
}

function isMetaManagedCampaign(c: ClientCampaign): boolean {
  return c.channel === "Meta Ads" && Boolean(c.metaSynced || c.externalId);
}

function matchCampaign(existing: ClientCampaign[], metaId: string, name: string): ClientCampaign | undefined {
  return (
    existing.find((c) => c.externalId === metaId) ??
    existing.find((c) => c.channel === "Meta Ads" && c.name.trim() === name.trim())
  );
}

function matchAdSet(existing: ClientAdSet[], metaId: string, name: string): ClientAdSet | undefined {
  return (
    existing.find((a) => a.externalId === metaId) ??
    existing.find((a) => a.name.trim() === name.trim())
  );
}

function matchAd(existing: ClientAd[], metaId: string, name: string): ClientAd | undefined {
  return (
    existing.find((a) => a.externalId === metaId) ??
    existing.find((a) => a.name.trim() === name.trim())
  );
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

function buildAdResults(agg: AggregatedInsights, ctx: MergeContext): ClientAdResults | undefined {
  if (agg.spend <= 0 && agg.clicks <= 0 && agg.impressions <= 0) return undefined;
  const ctr = ctrFromAgg(agg);
  return {
    period: formatInsightPeriodLabel(ctx.since, ctx.until),
    spend: formatMetaMoney(agg.spend, ctx.currency),
    impressions: agg.impressions > 0 ? String(Math.round(agg.impressions)) : undefined,
    clicks: agg.clicks > 0 ? String(Math.round(agg.clicks)) : undefined,
    ctr: formatCtr(ctr),
    purchases: agg.purchases > 0 ? String(Math.round(agg.purchases)) : undefined,
    roas: formatRoas(agg.roas),
  };
}

function mergeAd(
  prev: ClientAd | undefined,
  row: MetaAdRow,
  ctx: MergeContext,
): ClientAd {
  const copy = extractCreativeCopy(row.creative);
  const agg = ctx.adInsights.get(row.id) ?? aggregateInsightRows([]);
  const results = buildAdResults(agg, ctx);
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

  return {
    ...base,
    name: row.name?.trim() || base.name,
    externalId: row.id,
    metaSynced: true,
    metaAbsent: false,
    format: mapMetaAdFormat(row.creative),
    status: mapMetaAdStatus(row.effective_status ?? row.status),
    headline: copy.headline || base.headline,
    primaryText: copy.primaryText || base.primaryText,
    cta: mapMetaCta(row.creative?.call_to_action_type) || base.cta,
    url: prev?.url?.trim() ? prev.url : copy.url || base.url,
    utmParams: prev?.utmParams ?? base.utmParams,
    results: !prev || prev.metaSynced ? results : (results ?? prev.results),
  };
}

function mergeAdSet(
  prev: ClientAdSet | undefined,
  row: MetaAdSetRow,
  ads: MetaAdRow[],
  ctx: MergeContext,
  existingAds: ClientAd[],
): ClientAdSet {
  const audienceLabel = summarizeTargeting(row.targeting);
  const base: ClientAdSet = prev ?? {
    id: makeId("adset"),
    name: row.name?.trim() || `Conjunto ${row.id}`,
    status: "activo",
    ads: [],
  };

  const mergedAds: ClientAd[] = [];
  const seenMetaAdIds = new Set<string>();

  for (const adRow of ads) {
    seenMetaAdIds.add(adRow.id);
    const matched = matchAd(existingAds, adRow.id, adRow.name?.trim() || "");
    mergedAds.push(mergeAd(matched, adRow, ctx));
  }

  for (const manual of existingAds) {
    if (manual.metaSynced && manual.externalId && !seenMetaAdIds.has(manual.externalId)) {
      mergedAds.push({
        ...manual,
        metaAbsent: true,
        status: manual.status === "activo" ? "pausado" : manual.status,
      });
    } else if (!manual.metaSynced) {
      mergedAds.push(manual);
    }
  }

  return {
    ...base,
    name: row.name?.trim() || base.name,
    externalId: row.id,
    metaSynced: true,
    metaAbsent: false,
    status: mapMetaAdSetStatus(row.effective_status ?? row.status),
    dailyBudget: formatMetaBudgetCents(row.daily_budget, ctx.currency) ?? base.dailyBudget,
    audienceId: base.audienceId,
    audienceLabel: audienceLabel || base.audienceLabel,
    ads: mergedAds,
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
  const mergedSets: ClientAdSet[] = [];
  const seenSetIds = new Set<string>();

  for (const { row: setRow, ads } of sets) {
    seenSetIds.add(setRow.id);
    const matched = matchAdSet(existingSets, setRow.id, setRow.name?.trim() || "");
    const merged = mergeAdSet(matched, setRow, ads, ctx, matched?.ads ?? []);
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
    if (manual.metaSynced && manual.externalId && !seenSetIds.has(manual.externalId)) {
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
    } else if (!manual.metaSynced) {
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
    objective: mapMetaObjective(row.objective),
    status: mapMetaCampaignStatus(row.effective_status, row.status),
    dailyBudget: formatMetaBudgetCents(row.daily_budget, ctx.currency) ?? base.dailyBudget,
    startDate: metaStartDate(row.start_time) ?? base.startDate,
    endDate: metaStartDate(row.stop_time) ?? base.endDate,
    monthlyBudget: base.monthlyBudget,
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
  const nonMeta = existing.filter((c) => !isMetaManagedCampaign(c) && c.channel !== "Meta Ads");
  const metaPool = existing.filter((c) => c.channel === "Meta Ads");

  const mergedMeta: ClientCampaign[] = [];
  const seenCampaignIds = new Set<string>();

  for (const tree of trees) {
    const id = tree.campaign.id;
    seenCampaignIds.add(id);
    const matched = matchCampaign(metaPool, id, tree.campaign.name?.trim() || "");
    mergedMeta.push(mergeCampaign(matched, tree, ctx));
  }

  for (const manual of metaPool) {
    if (manual.metaSynced && manual.externalId && !seenCampaignIds.has(manual.externalId)) {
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
    } else if (!manual.metaSynced && !manual.externalId && !mergedMeta.some((m) => m.name === manual.name)) {
      mergedMeta.push(manual);
    } else if (!manual.metaSynced && manual.externalId && !seenCampaignIds.has(manual.externalId)) {
      mergedMeta.push(manual);
    }
  }

  return {
    ...dossier,
    activeCampaigns: [...mergedMeta, ...nonMeta],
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