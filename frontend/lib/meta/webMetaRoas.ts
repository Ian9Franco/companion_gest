import type { ClientCampaign } from "@/lib/types";

export type WebDailyInput = {
  day: string;
  ordersCount: number;
  grossSales: number;
  shippingTotal: number;
  currency?: string;
};

export type MetaDailyInput = {
  metric_date: string;
  spend: number;
  roas: number | null;
  purchase_value: number | null;
  purchases: number;
  clicks: number;
};

export type MetaEntitySpendInput = {
  entity_id: string;
  metric_date: string;
  spend: number;
};

export type WebMetaRoasDailyPoint = {
  day: string;
  webSales: number;
  webOrders: number;
  metaSpend: number;
  dailyRoas: number | null;
};

export type SpendByObjectiveRow = {
  objective: string;
  spend: number;
  sharePct: number;
  campaignCount: number;
  isSalesObjective: boolean;
};

export type SpendByObjectivePeriod = "range" | "7d_snapshot" | "none";

export type WebMetaRoasSummary = {
  hasMetaData: boolean;
  /** Ingresos usados como base para el ROAS (subtotal sin envíos por defecto si hay envíos). */
  webRevenue: number;
  /** Ingresos brutos con envíos incluidos. */
  webRevenueGross: number;
  /** Total de envíos en el período. */
  webShippingTotal: number;
  /** True si `webRevenue` excluye envíos (subtotal de productos). */
  revenueExcludesShipping: boolean;
  webOrders: number;
  avgTicket: number;
  metaSpend: number;
  metaPurchaseValue: number;
  metaPurchases: number;
  /** ROAS real mezclado (MER): Ventas web Tiendanube / Gasto total Meta. */
  realRoas: number | null;
  /** ROAS calculado solo sobre campañas de Ventas/Conversiones (cuando hay gasto por objetivo en el mismo rango y objetivos mixtos). */
  salesOnlyRoas: number | null;
  salesOnlySpend: number;
  /** ROAS reportado por el píxel / atribución de Meta. */
  metaReportedRoas: number | null;
  /** Diferencia % entre ingresos atribuidos por Meta y ventas reales en Tiendanube. */
  attributionGapPct: number | null;
  /** Costo real por orden pagada web (Gasto Meta / Órdenes web). */
  realCpa: number | null;
  /** Incidencia publicitaria: % de ventas web consumido por pauta Meta. */
  adSpendSharePct: number | null;
  /** Ingresos web menos gasto publicitario en Meta. */
  netAfterAds: number;
  dailySeries: WebMetaRoasDailyPoint[];
  spendByObjective: SpendByObjectiveRow[];
  spendByObjectivePeriod: SpendByObjectivePeriod;
  spendByObjectiveTotal: number;
};

function isSalesObjectiveLabel(objective: string): boolean {
  const o = objective.toLowerCase();
  return o.includes("venta") || o.includes("sales") || o.includes("convers");
}

function parseLooseMoney(raw?: string): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[^\d.,]/g, "");
  if (!cleaned) return 0;
  let normalized = cleaned;
  if (cleaned.includes(",") && cleaned.includes(".")) {
    normalized =
      cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")
        ? cleaned.replace(/\./g, "").replace(",", ".")
        : cleaned.replace(/,/g, "");
  } else if (cleaned.includes(",")) {
    const parts = cleaned.split(",");
    normalized = parts.length === 2 && parts[1].length <= 2 ? parts.join(".") : parts.join("");
  } else if (cleaned.includes(".")) {
    const parts = cleaned.split(".");
    if (parts.length > 1 && parts[parts.length - 1].length === 3 && parts.every((p) => p.length <= 3)) {
      normalized = parts.join("");
    }
  }
  const n = Number(normalized);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function computeWebMetaRoas(params: {
  webDaily: WebDailyInput[];
  metaDaily: MetaDailyInput[];
  campaigns?: ClientCampaign[];
  /** Gasto diario por anuncio (`client_ad_entity_metrics_daily`) en el mismo rango seleccionado. */
  entitySpendRows?: MetaEntitySpendInput[];
  /** Excluir envíos de las ventas base para un ROAS más honesto (default: true). */
  excludeShipping?: boolean;
}): WebMetaRoasSummary {
  const {
    webDaily,
    metaDaily,
    campaigns = [],
    entitySpendRows = [],
    excludeShipping = true,
  } = params;

  const webByDay = new Map<string, { gross: number; shipping: number; orders: number }>();
  for (const w of webDaily) {
    const prev = webByDay.get(w.day) ?? { gross: 0, shipping: 0, orders: 0 };
    prev.gross += Number(w.grossSales || 0);
    prev.shipping += Math.max(0, Number(w.shippingTotal || 0));
    prev.orders += Number(w.ordersCount || 0);
    webByDay.set(w.day, prev);
  }

  const metaByDay = new Map<
    string,
    { spend: number; purchaseValue: number; purchases: number }
  >();
  for (const m of metaDaily) {
    const spend = Number(m.spend || 0);
    const attributedValue =
      m.purchase_value != null && m.purchase_value > 0
        ? Number(m.purchase_value)
        : m.roas != null && m.roas > 0 && spend > 0
          ? Number(m.roas) * spend
          : 0;
    const prev = metaByDay.get(m.metric_date) ?? {
      spend: 0,
      purchaseValue: 0,
      purchases: 0,
    };
    prev.spend += spend;
    prev.purchaseValue += attributedValue;
    prev.purchases += Number(m.purchases || 0);
    metaByDay.set(m.metric_date, prev);
  }

  const allDays = [...new Set([...webByDay.keys(), ...metaByDay.keys()])].sort((a, b) =>
    a.localeCompare(b),
  );

  let webRevenueGross = 0;
  let webShippingTotal = 0;
  let webRevenue = 0;
  let webOrders = 0;
  let metaSpend = 0;
  let metaPurchaseValue = 0;
  let metaPurchases = 0;

  const dailySeries: WebMetaRoasDailyPoint[] = allDays.map((day) => {
    const w = webByDay.get(day) ?? { gross: 0, shipping: 0, orders: 0 };
    const m = metaByDay.get(day) ?? { spend: 0, purchaseValue: 0, purchases: 0 };
    const dayNetSales = excludeShipping ? Math.max(0, w.gross - w.shipping) : w.gross;
    webRevenueGross += w.gross;
    webShippingTotal += w.shipping;
    webRevenue += dayNetSales;
    webOrders += w.orders;
    metaSpend += m.spend;
    metaPurchaseValue += m.purchaseValue;
    metaPurchases += m.purchases;
    return {
      day,
      webSales: dayNetSales,
      webOrders: w.orders,
      metaSpend: m.spend,
      dailyRoas: m.spend > 0 ? dayNetSales / m.spend : null,
    };
  });

  const revenueExcludesShipping = Boolean(excludeShipping && webShippingTotal > 0);
  const avgTicket = webOrders > 0 ? webRevenue / webOrders : 0;
  const realRoas = metaSpend > 0 ? webRevenue / metaSpend : null;
  const metaReportedRoas =
    metaSpend > 0 && metaPurchaseValue > 0 ? metaPurchaseValue / metaSpend : null;
  const attributionGapPct =
    webRevenue > 0 && metaPurchaseValue > 0
      ? ((metaPurchaseValue - webRevenue) / webRevenue) * 100
      : null;
  const realCpa = webOrders > 0 && metaSpend > 0 ? metaSpend / webOrders : null;
  const adSpendSharePct = webRevenue > 0 ? (metaSpend / webRevenue) * 100 : null;
  const netAfterAds = webRevenue - metaSpend;

  // Mapeo ad externalId -> objetivo de campaña
  const adToObjective = new Map<string, { objective: string; campaignId: string }>();
  for (const camp of campaigns) {
    if (camp.channel !== "Meta Ads") continue;
    const obj = (camp.objective || "Otros").trim() || "Otros";
    for (const adSet of camp.adSets ?? []) {
      for (const ad of adSet.ads ?? []) {
        if (ad.externalId) {
          adToObjective.set(ad.externalId, { objective: obj, campaignId: camp.id });
        }
      }
    }
  }

  // 1) Preferimos gasto diario por entidad en el MISMO rango seleccionado.
  const rangeBuckets = new Map<string, { spend: number; campaignIds: Set<string> }>();
  for (const row of entitySpendRows) {
    const spend = Number(row.spend || 0);
    if (spend <= 0) continue;
    const mapped = adToObjective.get(row.entity_id);
    if (!mapped) continue;
    const prev = rangeBuckets.get(mapped.objective) ?? {
      spend: 0,
      campaignIds: new Set<string>(),
    };
    prev.spend += spend;
    prev.campaignIds.add(mapped.campaignId);
    rangeBuckets.set(mapped.objective, prev);
  }

  let spendByObjectivePeriod: SpendByObjectivePeriod = "none";
  let spendByObjective: SpendByObjectiveRow[] = [];
  let spendByObjectiveTotal = 0;

  if (rangeBuckets.size > 0) {
    spendByObjectivePeriod = "range";
    spendByObjectiveTotal = [...rangeBuckets.values()].reduce((s, b) => s + b.spend, 0);
    spendByObjective = [...rangeBuckets.entries()]
      .map(([objective, bucket]) => ({
        objective,
        spend: bucket.spend,
        sharePct: spendByObjectiveTotal > 0 ? (bucket.spend / spendByObjectiveTotal) * 100 : 0,
        campaignCount: bucket.campaignIds.size,
        isSalesObjective: isSalesObjectiveLabel(objective),
      }))
      .sort((a, b) => b.spend - a.spend);
  } else {
    // 2) Fallback explícito al snapshot de 7 días de `ad.results.spend`.
    const snapBuckets = new Map<string, { spend: number; count: number }>();
    for (const camp of campaigns) {
      if (camp.channel !== "Meta Ads") continue;
      const obj = (camp.objective || "Otros").trim() || "Otros";
      let spend = 0;
      for (const adSet of camp.adSets ?? []) {
        for (const ad of adSet.ads ?? []) {
          spend += parseLooseMoney(ad.results?.spend);
        }
      }
      if (spend <= 0) continue;
      const prev = snapBuckets.get(obj) ?? { spend: 0, count: 0 };
      prev.spend += spend;
      prev.count += 1;
      snapBuckets.set(obj, prev);
    }
    if (snapBuckets.size > 0) {
      spendByObjectivePeriod = "7d_snapshot";
      spendByObjectiveTotal = [...snapBuckets.values()].reduce((s, b) => s + b.spend, 0);
      spendByObjective = [...snapBuckets.entries()]
        .map(([objective, bucket]) => ({
          objective,
          spend: bucket.spend,
          sharePct: spendByObjectiveTotal > 0 ? (bucket.spend / spendByObjectiveTotal) * 100 : 0,
          campaignCount: bucket.count,
          isSalesObjective: isSalesObjectiveLabel(objective),
        }))
        .sort((a, b) => b.spend - a.spend);
    }
  }

  // ROAS solo sobre campañas de Ventas/Conversiones (solo cuando tenemos el mismo rango y objetivos mixtos).
  const salesRows = spendByObjective.filter((r) => r.isSalesObjective);
  const nonSalesRows = spendByObjective.filter((r) => !r.isSalesObjective);
  const salesOnlySpend =
    spendByObjectivePeriod === "range"
      ? salesRows.reduce((s, r) => s + r.spend, 0)
      : 0;
  const salesOnlyRoas =
    spendByObjectivePeriod === "range" && salesOnlySpend > 0 && nonSalesRows.length > 0
      ? webRevenue / salesOnlySpend
      : null;

  return {
    hasMetaData: metaSpend > 0,
    webRevenue,
    webRevenueGross,
    webShippingTotal,
    revenueExcludesShipping,
    webOrders,
    avgTicket,
    metaSpend,
    metaPurchaseValue,
    metaPurchases,
    realRoas,
    salesOnlyRoas,
    salesOnlySpend,
    metaReportedRoas,
    attributionGapPct,
    realCpa,
    adSpendSharePct,
    netAfterAds,
    dailySeries,
    spendByObjective,
    spendByObjectivePeriod,
    spendByObjectiveTotal,
  };
}
