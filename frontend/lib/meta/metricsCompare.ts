import { parseActionsSummary } from "@/lib/meta/graph";

export type MetricTotals = {
  spend: number;
  impressions: number;
  clicks: number;
  results: number;
  ctr: number;
  frequency: number | null;
  roas: number | null;
  purchaseValue: number;
};

export type PeriodDelta = {
  current: number;
  previous: number;
  pctChange: number | null;
};

export function aggregateAccountMetricRows(
  rows: Array<{
    spend?: number | null;
    impressions?: number | null;
    clicks?: number | null;
    results?: number | null;
    frequency?: number | null;
    roas?: number | null;
    purchase_value?: number | null;
  }>,
): MetricTotals {
  let spend = 0;
  let impressions = 0;
  let clicks = 0;
  let results = 0;
  let freqWeighted = 0;
  let freqWeight = 0;
  let purchaseValueAttributed = 0;

  for (const r of rows) {
    const s = Number(r.spend ?? 0);
    spend += s;
    impressions += Number(r.impressions ?? 0);
    clicks += Number(r.clicks ?? 0);
    results += Number(r.results ?? 0);
    const freq = r.frequency != null ? Number(r.frequency) : null;
    const imp = Number(r.impressions ?? 0);
    if (freq != null && Number.isFinite(freq) && imp > 0) {
      freqWeighted += freq * imp;
      freqWeight += imp;
    }
    const roas = r.roas != null ? Number(r.roas) : null;
    const rowPurchaseValue = Number(r.purchase_value ?? 0);
    if (roas != null && Number.isFinite(roas) && s > 0) {
      purchaseValueAttributed += roas * s;
    } else if (rowPurchaseValue > 0) {
      purchaseValueAttributed += rowPurchaseValue;
    }
  }

  const ctr = impressions > 0 ? (clicks / impressions) * 100 : 0;
  const frequency = freqWeight > 0 ? freqWeighted / freqWeight : null;
  const roas =
    spend > 0 && purchaseValueAttributed > 0 ? purchaseValueAttributed / spend : null;

  return {
    spend,
    impressions,
    clicks,
    results,
    ctr,
    frequency,
    roas,
    purchaseValue: purchaseValueAttributed,
  };
}

export function pctDelta(current: number, previous: number): number | null {
  if (previous === 0) {
    if (current === 0) return null;
    return 100;
  }
  return ((current - previous) / Math.abs(previous)) * 100;
}

export function buildPeriodDelta(current: number, previous: number): PeriodDelta {
  return { current, previous, pctChange: pctDelta(current, previous) };
}

export function costPerResult(spend: number, results: number): number | null {
  if (results <= 0 || spend <= 0) return null;
  return spend / results;
}

export function formatDeltaBadge(pct: number | null): string {
  if (pct == null) return "—";
  const sign = pct > 0 ? "+" : "";
  return `${sign}${pct.toFixed(0)}%`;
}

const OBJECTIVE_RESULT_LABELS: Record<string, string> = {
  MESSAGE: "Mensajes",
  LEAD: "Leads",
  SALE: "Compras",
  CONVERSION: "Conversiones",
  TRAFFIC: "Clics",
  LINK_CLICK: "Clics",
  AWARENESS: "Alcance",
  REACH: "Alcance",
  ENGAGEMENT: "Interacciones",
};

export function resultLabelForObjective(objective?: string, campaignName?: string): string {
  const key = (objective ?? "").toUpperCase();
  const nameKey = (campaignName ?? "").toUpperCase();
  const looksLikeMessaging =
    key.includes("MESSAGE") ||
    nameKey.includes("MENSAJE") ||
    nameKey.includes("WHATSAPP") ||
    nameKey.includes("->IG") ||
    nameKey.includes("-> IG");
  if (key.includes("SALE") || key.includes("CONVERSION")) return "Compras";
  if (looksLikeMessaging) return "Mensajes";
  if (key.includes("LEAD")) return "Leads";
  for (const [fragment, label] of Object.entries(OBJECTIVE_RESULT_LABELS)) {
    if (key.includes(fragment)) return label;
  }
  return "Resultados";
}

/**
 * Resultado principal ESTRICTAMENTE según objetivo (nunca fallback a clics):
 * - Ventas / Conversiones -> solo purchases (0 si no hubo)
 * - Mensajes / Tráfico a mensajes (IG/DM/WhatsApp) -> solo messages (0 si no hubo)
 * - Leads -> solo leads (0 si no hubo)
 * - Tráfico puro sin objetivo de mensajería -> solo linkClicks/clicks si el objetivo es explícitamente TRAFFIC/LINK_CLICK
 * - Sin objetivo claro -> 0 (sin fallback a clics)
 */
export function primaryResultsCount(
  agg: {
    clicks: number;
    linkClicks?: number;
    purchases: number;
    messages: number;
    leads: number;
  },
  objective?: string,
  campaignName?: string,
): number {
  const key = (objective ?? "").toUpperCase();
  const nameKey = (campaignName ?? "").toUpperCase();
  const looksLikeMessaging =
    key.includes("MESSAGE") ||
    nameKey.includes("MENSAJE") ||
    nameKey.includes("WHATSAPP") ||
    nameKey.includes("->IG") ||
    nameKey.includes("-> IG");

  if (key.includes("SALE") || key.includes("CONVERSION")) {
    return Math.round(agg.purchases);
  }
  if (looksLikeMessaging) {
    return Math.round(agg.messages);
  }
  if (key.includes("LEAD")) {
    return Math.round(agg.leads);
  }
  if (key.includes("TRAFFIC") || key.includes("LINK_CLICK")) {
    return Math.round(agg.linkClicks ?? agg.clicks);
  }
  if (agg.purchases > 0) return Math.round(agg.purchases);
  if (agg.messages > 0) return Math.round(agg.messages);
  if (agg.leads > 0) return Math.round(agg.leads);
  return 0;
}

export function resultsFromActions(
  actions: { action_type: string; value: string }[] | undefined,
  objective?: string,
): { label: string; count: number } {
  const { results } = parseActionsSummary(actions);
  return { label: resultLabelForObjective(objective), count: results };
}

export type ObjectiveRollup = {
  objectiveKey: string;
  label: string;
  spend: number;
  results: number;
  currentResults: number;
  previousResults: number;
};

export function rollupByObjective(
  campaigns: Array<{ objective?: string; externalId?: string }>,
  currentByCampaign: Map<string, number>,
  previousByCampaign: Map<string, number>,
  currentSpendByCampaign: Map<string, number>,
): ObjectiveRollup[] {
  const map = new Map<string, ObjectiveRollup>();

  for (const c of campaigns) {
    if (!c.externalId) continue;
    const objKey = (c.objective ?? "Otros").trim() || "Otros";
    const label = c.objective?.trim() || objKey;
    const cur = currentByCampaign.get(c.externalId) ?? 0;
    const prev = previousByCampaign.get(c.externalId) ?? 0;
    const spend = currentSpendByCampaign.get(c.externalId) ?? 0;
    const row = map.get(objKey) ?? {
      objectiveKey: objKey,
      label,
      spend: 0,
      results: 0,
      currentResults: 0,
      previousResults: 0,
    };
    row.spend += spend;
    row.currentResults += cur;
    row.previousResults += prev;
    row.results += cur;
    map.set(objKey, row);
  }

  return [...map.values()].sort((a, b) => b.spend - a.spend);
}