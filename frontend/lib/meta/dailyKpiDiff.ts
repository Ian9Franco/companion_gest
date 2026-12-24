import { getSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getArtDateString } from "@/lib/meta/changeFormat";
import { parseActionsSummary } from "@/lib/meta/graph";

type MetaActionRow = { action_type: string; value: string };

export type DailyKpiKey =
  | "purchases"
  | "messages"
  | "clicks"
  | "impressions"
  | "reach"
  | "spend";

export type DailyKpiValues = Record<DailyKpiKey, number>;

export type DailyKpiDelta = {
  key: DailyKpiKey;
  label: string;
  current: number;
  previous: number;
  delta: number;
};

export type KpiComparePeriod = "day" | "week" | "month";

export type ClientDailyKpiDiff = {
  clientId: string;
  currentDate: string;
  previousDate: string;
  /** Rango visible: un día, 7 días o el mes. */
  currentLabel?: string;
  previousLabel?: string;
  currency: string;
  current: DailyKpiValues;
  previous: DailyKpiValues;
  deltas: DailyKpiDelta[];
  /** True si no hay fila del período anterior: no se inventa un cero. */
  previousMissing: boolean;
};

export function newestKpiDate(diffs: ClientDailyKpiDiff[]): string | null {
  return diffs.reduce<string | null>(
    (latest, diff) => (!latest || diff.currentDate > latest ? diff.currentDate : latest),
    null,
  );
}

export function diffsOnDate(diffs: ClientDailyKpiDiff[], date: string): ClientDailyKpiDiff[] {
  return diffs.filter((diff) => diff.currentDate === date);
}

const KPI_LABEL: Record<DailyKpiKey, string> = {
  purchases: "Ventas",
  messages: "Mensajes",
  clicks: "Tráfico",
  impressions: "Impresiones",
  reach: "Alcance",
  spend: "Gasto",
};

const KPI_ORDER: DailyKpiKey[] = [
  "purchases",
  "messages",
  "clicks",
  "impressions",
  "reach",
  "spend",
];

type MetricRow = {
  client_id: string;
  metric_date: string;
  spend: number | null;
  currency: string | null;
  impressions: number | null;
  reach: number | null;
  clicks: number | null;
  conversions: number | null;
  actions: MetaActionRow[] | null;
};

function emptyValues(): DailyKpiValues {
  return {
    purchases: 0,
    messages: 0,
    clicks: 0,
    impressions: 0,
    reach: 0,
    spend: 0,
  };
}

function addRow(target: DailyKpiValues, row: MetricRow) {
  const parsed = parseActionsSummary(row.actions ?? undefined);
  target.purchases += parsed.purchases || Number(row.conversions ?? 0);
  target.messages += parsed.messages;
  target.clicks += Number(row.clicks ?? 0);
  target.impressions += Number(row.impressions ?? 0);
  target.reach += Number(row.reach ?? 0);
  target.spend += Number(row.spend ?? 0);
}

export function buildDailyKpiDeltas(
  current: DailyKpiValues,
  previous: DailyKpiValues,
): DailyKpiDelta[] {
  return KPI_ORDER.map((key) => ({
    key,
    label: KPI_LABEL[key],
    current: current[key],
    previous: previous[key],
    delta: current[key] - previous[key],
  }));
}

export function sumDailyKpiValues(rows: DailyKpiValues[]): DailyKpiValues {
  return rows.reduce((acc, row) => {
    for (const key of KPI_ORDER) acc[key] += row[key];
    return acc;
  }, emptyValues());
}

function shiftIsoDate(iso: string, days: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

function formatDayLabel(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  if (!year || !month || !day) return iso;
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("es-AR", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

function formatRangeLabel(start: string, end: string): string {
  if (start === end) return formatDayLabel(end);
  const [startYear, startMonth, startDay] = start.split("-").map(Number);
  const [endYear, endMonth, endDay] = end.split("-").map(Number);
  if (startYear === endYear && startMonth === endMonth) {
    const month = formatDayLabel(end).split(" ").slice(1).join(" ");
    return `${startDay}–${endDay} ${month}`;
  }
  return `${formatDayLabel(start)} – ${formatDayLabel(end)}`;
}

function formatMonthLabel(monthKey: string): string {
  const [year, month] = monthKey.split("-").map(Number);
  if (!year || !month) return monthKey;
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("es-AR", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

function shiftMonth(key: string, delta: number): string {
  const [year, month] = key.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return date.toISOString().slice(0, 7);
}

function monthEnd(key: string): string {
  const [year, month] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

type DateBucket = { values: DailyKpiValues; currency: string };

function sumBetween(
  dates: Map<string, DateBucket>,
  start: string,
  end: string,
): { values: DailyKpiValues; currency: string; days: number } {
  const values = emptyValues();
  let currency = "ARS";
  let days = 0;
  for (const [date, bucket] of dates) {
    if (date < start || date > end) continue;
    days += 1;
    currency = bucket.currency || currency;
    for (const key of KPI_ORDER) values[key] += bucket.values[key];
  }
  return { values, currency, days };
}

export function buildClientPeriodDiffs(
  rows: MetricRow[],
  period: KpiComparePeriod,
): ClientDailyKpiDiff[] {
  const byClient = new Map<string, Map<string, DateBucket>>();
  for (const raw of rows) {
    const dates = byClient.get(raw.client_id) ?? new Map();
    const bucket = dates.get(raw.metric_date) ?? {
      values: emptyValues(),
      currency: raw.currency || "ARS",
    };
    addRow(bucket.values, raw);
    dates.set(raw.metric_date, bucket);
    byClient.set(raw.client_id, dates);
  }

  const diffs: ClientDailyKpiDiff[] = [];
  for (const [clientId, dates] of byClient) {
    const ordered = [...dates.keys()].sort();
    const latest = ordered[ordered.length - 1];
    if (!latest) continue;
    const latestBucket = dates.get(latest);
    if (!latestBucket) continue;

    let currentStart = latest;
    let currentEnd = latest;
    let previousStart = shiftIsoDate(latest, -1);
    let previousEnd = previousStart;
    let alignDate = latest;

    if (period === "week") {
      currentEnd = latest;
      currentStart = shiftIsoDate(latest, -6);
      previousEnd = shiftIsoDate(latest, -7);
      previousStart = shiftIsoDate(latest, -13);
    } else if (period === "month") {
      const currentMonth = monthKey(latest);
      const previousMonth = shiftMonth(currentMonth, -1);
      currentStart = `${currentMonth}-01`;
      currentEnd = monthEnd(currentMonth);
      previousStart = `${previousMonth}-01`;
      previousEnd = monthEnd(previousMonth);
      alignDate = currentStart;
    }

    const currentSum =
      period === "day"
        ? { values: latestBucket.values, currency: latestBucket.currency, days: 1 }
        : sumBetween(dates, currentStart, currentEnd);
    const previousSum = sumBetween(dates, previousStart, previousEnd);
    const previousMissing = previousSum.days === 0;
    const previous = previousMissing ? emptyValues() : previousSum.values;

    diffs.push({
      clientId,
      currentDate: alignDate,
      previousDate: period === "day" ? previousEnd : previousStart,
      currentLabel:
        period === "month" ? formatMonthLabel(monthKey(latest)) : formatRangeLabel(currentStart, currentEnd),
      previousLabel:
        period === "month"
          ? formatMonthLabel(shiftMonth(monthKey(latest), -1))
          : formatRangeLabel(previousStart, previousEnd),
      currency: currentSum.currency,
      current: currentSum.values,
      previous,
      previousMissing,
      deltas: buildDailyKpiDeltas(currentSum.values, previous),
    });
  }

  return diffs.sort((a, b) => {
    const aMove = Math.abs(a.current.purchases - a.previous.purchases) + Math.abs(a.current.spend - a.previous.spend);
    const bMove = Math.abs(b.current.purchases - b.previous.purchases) + Math.abs(b.current.spend - b.previous.spend);
    return bMove - aMove;
  });
}

export interface MetaDailyRibbonPoint {
  date: string;
  label: string;
  currency: string;
  values: DailyKpiValues;
  changeCount: number;
}

/**
 * Serie diaria agregada (por cliente o todos los clientes) para el gráfico ActivityRibbon en Dashboard.
 * Incluye el conteo de cambios estructurales del dossier/Meta por día.
 */
export async function fetchMetaDailyRibbonSeries(options: {
  clientFilter?: string;
  flavorId?: string | null;
  period?: KpiComparePeriod;
}): Promise<MetaDailyRibbonPoint[]> {
  if (!isSupabaseConfigured()) return [];
  const supabase = getSupabaseClient();
  if (!supabase) return [];

  const period = options.period ?? "day";
  const daysBack = period === "month" ? 59 : period === "week" ? 13 : 6;
  const since = getArtDateString(-daysBack);

  let metricsQuery = supabase
    .from("client_ad_metrics_daily")
    .select(
      "client_id, metric_date, spend, currency, impressions, reach, clicks, conversions, actions",
    )
    .eq("source", "meta")
    .gte("metric_date", since)
    .order("metric_date", { ascending: true });

  let changesQuery = supabase
    .from("client_ad_structure_changes")
    .select("sync_date")
    .eq("source", "meta")
    .gte("sync_date", since);

  if (options.flavorId) {
    metricsQuery = metricsQuery.eq("flavor_id", options.flavorId);
    changesQuery = changesQuery.eq("flavor_id", options.flavorId);
  }
  if (options.clientFilter && options.clientFilter !== "all") {
    metricsQuery = metricsQuery.eq("client_id", options.clientFilter);
    changesQuery = changesQuery.eq("client_id", options.clientFilter);
  }

  const [{ data: metrics, error }, { data: changes }] = await Promise.all([
    metricsQuery,
    changesQuery,
  ]);

  if (error) {
    console.error("[fetchMetaDailyRibbonSeries]", error);
    return [];
  }

  const changeCounts = new Map<string, number>();
  for (const row of changes ?? []) {
    const key = String((row as { sync_date?: string }).sync_date ?? "");
    if (key) changeCounts.set(key, (changeCounts.get(key) ?? 0) + 1);
  }

  const byDate = new Map<string, { values: DailyKpiValues; currency: string }>();
  for (const raw of (metrics ?? []) as MetricRow[]) {
    const bucket = byDate.get(raw.metric_date) ?? {
      values: emptyValues(),
      currency: raw.currency || "ARS",
    };
    addRow(bucket.values, raw);
    byDate.set(raw.metric_date, bucket);
  }

  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, bucket]) => ({
      date,
      label: formatDayLabel(date),
      currency: bucket.currency,
      values: bucket.values,
      changeCount: changeCounts.get(date) ?? 0,
    }));
}

/**
 * Compara métricas diarias del dossier.
 * Día: último día contra el anterior. Semana: 7 días contra los 7 previos.
 * Mes: mes de la última fila contra el mes anterior.
 */
export async function fetchClientDailyKpiDiffs(options: {
  clientFilter?: string;
  flavorId?: string | null;
  period?: KpiComparePeriod;
}): Promise<ClientDailyKpiDiff[]> {
  if (!isSupabaseConfigured()) return [];
  const supabase = getSupabaseClient();
  if (!supabase) return [];

  const period = options.period ?? "day";
  const since = getArtDateString(period === "month" ? -80 : -21);
  let query = supabase
    .from("client_ad_metrics_daily")
    .select(
      "client_id, metric_date, spend, currency, impressions, reach, clicks, conversions, actions",
    )
    .eq("source", "meta")
    .gte("metric_date", since)
    .order("metric_date", { ascending: false });

  if (options.flavorId) query = query.eq("flavor_id", options.flavorId);
  if (options.clientFilter && options.clientFilter !== "all") {
    query = query.eq("client_id", options.clientFilter);
  }

  const { data, error } = await query;
  if (error) {
    console.error("[fetchClientDailyKpiDiffs]", error);
    return [];
  }

  return buildClientPeriodDiffs((data ?? []) as MetricRow[], period);
}
