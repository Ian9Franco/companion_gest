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

export type ClientDailyKpiDiff = {
  clientId: string;
  currentDate: string;
  previousDate: string;
  currency: string;
  current: DailyKpiValues;
  previous: DailyKpiValues;
  deltas: DailyKpiDelta[];
  /** True si no hay fila del día anterior: no se inventa un cero. */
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

/**
 * Compara el día más reciente con métricas contra el día anterior.
 * Si el cliente ya tiene datos de hoy, el dashboard usa hoy vs ayer.
 */
export async function fetchClientDailyKpiDiffs(options: {
  clientFilter?: string;
  flavorId?: string | null;
}): Promise<ClientDailyKpiDiff[]> {
  if (!isSupabaseConfigured()) return [];
  const supabase = getSupabaseClient();
  if (!supabase) return [];

  const since = getArtDateString(-14);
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

  const byClient = new Map<string, Map<string, { values: DailyKpiValues; currency: string }>>();
  for (const raw of (data ?? []) as MetricRow[]) {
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
    const currentDate = ordered[ordered.length - 1];
    if (!currentDate) continue;
    const previousDate = shiftIsoDate(currentDate, -1);
    const currentBucket = dates.get(currentDate);
    if (!currentBucket) continue;
    const previousBucket = dates.get(previousDate);
    const previousMissing = !previousBucket;
    const previous = previousBucket?.values ?? emptyValues();
    diffs.push({
      clientId,
      currentDate,
      previousDate,
      currency: currentBucket.currency,
      current: currentBucket.values,
      previous,
      previousMissing,
      deltas: buildDailyKpiDeltas(currentBucket.values, previous),
    });
  }

  return diffs.sort((a, b) => {
    const aMove = Math.abs(a.current.purchases - a.previous.purchases) + Math.abs(a.current.spend - a.previous.spend);
    const bMove = Math.abs(b.current.purchases - b.previous.purchases) + Math.abs(b.current.spend - b.previous.spend);
    return bMove - aMove;
  });
}
