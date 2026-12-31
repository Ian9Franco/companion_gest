import { getArtDateString } from "@/lib/meta/changeFormat";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;
const MAX_RANGE_DAYS = 185;

export interface DateWindow {
  from: string;
  to: string;
  days: number;
  label: string;
}

export interface PeriodSummaryMetrics {
  spend: number;
  impressions: number;
  reach: number;
  clicks: number;
  ctrPct: number | null;
  cpc: number | null;
  cpm: number | null;
  avgFrequency: number | null;
  results: number;
  metaPurchases: number;
  metaPurchaseValue: number | null;
  metaReportedRoas: number | null;
}

function parseUtcDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y!, (m ?? 1) - 1, d ?? 1));
}

function formatUtcDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDays(iso: string, delta: number): string {
  const dt = parseUtcDate(iso);
  dt.setUTCDate(dt.getUTCDate() + delta);
  return formatUtcDate(dt);
}

function diffDaysInclusive(from: string, to: string): number {
  const ms = parseUtcDate(to).getTime() - parseUtcDate(from).getTime();
  return Math.floor(ms / 86_400_000) + 1;
}

export function monthToDateWindow(month: string): DateWindow | null {
  if (!MONTH_RE.test(month)) return null;
  const [yStr, mStr] = month.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) return null;
  const first = new Date(Date.UTC(y, m - 1, 1));
  const last = new Date(Date.UTC(y, m, 0));
  const from = formatUtcDate(first);
  const to = formatUtcDate(last);
  return { from, to, days: diffDaysInclusive(from, to), label: month };
}

export function previousMonthString(month: string): string | null {
  if (!MONTH_RE.test(month)) return null;
  const [yStr, mStr] = month.split("-");
  let y = Number(yStr);
  let m = Number(mStr) - 1;
  if (m < 1) {
    m = 12;
    y -= 1;
  }
  return `${y}-${String(m).padStart(2, "0")}`;
}

function clampRange(from: string, to: string, label?: string): DateWindow {
  let start = from;
  let end = to;
  if (start > end) {
    [start, end] = [end, start];
  }
  const span = diffDaysInclusive(start, end);
  if (span > MAX_RANGE_DAYS) {
    start = addDays(end, -(MAX_RANGE_DAYS - 1));
  }
  const finalDays = diffDaysInclusive(start, end);
  return {
    from: start,
    to: end,
    days: finalDays,
    label: label ?? `${start}..${end}`,
  };
}

export function resolveDateWindows(args: Record<string, unknown>): {
  primary: DateWindow;
  compare: DateWindow | null;
} {
  const rawMonth = typeof args.month === "string" ? args.month.trim() : "";
  const rawFrom = typeof args.fromDate === "string" ? args.fromDate.trim() : "";
  const rawTo = typeof args.toDate === "string" ? args.toDate.trim() : "";
  const rawDays = Number(args.days);
  const fallbackDays = Number.isFinite(rawDays)
    ? Math.min(MAX_RANGE_DAYS, Math.max(1, Math.round(rawDays)))
    : 30;

  let primary: DateWindow;
  let usedMonth: string | null = null;
  if (rawMonth && monthToDateWindow(rawMonth)) {
    primary = monthToDateWindow(rawMonth)!;
    usedMonth = rawMonth;
  } else if (DATE_RE.test(rawFrom) && DATE_RE.test(rawTo)) {
    primary = clampRange(rawFrom, rawTo);
  } else if (DATE_RE.test(rawFrom)) {
    primary = clampRange(rawFrom, getArtDateString(0));
  } else {
    const to = getArtDateString(0);
    const from = getArtDateString(-(fallbackDays - 1));
    primary = { from, to, days: fallbackDays, label: `last_${fallbackDays}d` };
  }

  const rawCompareMonth =
    typeof args.compareMonth === "string" ? args.compareMonth.trim() : "";
  const rawCompareFrom =
    typeof args.compareFromDate === "string" ? args.compareFromDate.trim() : "";
  const rawCompareTo =
    typeof args.compareToDate === "string" ? args.compareToDate.trim() : "";
  const comparePrevious = Boolean(args.comparePrevious);

  let compare: DateWindow | null = null;
  if (rawCompareMonth && monthToDateWindow(rawCompareMonth)) {
    compare = monthToDateWindow(rawCompareMonth)!;
  } else if (DATE_RE.test(rawCompareFrom) && DATE_RE.test(rawCompareTo)) {
    compare = clampRange(rawCompareFrom, rawCompareTo);
  } else if (comparePrevious) {
    if (usedMonth) {
      const prevM = previousMonthString(usedMonth);
      compare = prevM ? monthToDateWindow(prevM) : null;
    } else {
      const prevTo = addDays(primary.from, -1);
      const prevFrom = addDays(prevTo, -(primary.days - 1));
      compare = {
        from: prevFrom,
        to: prevTo,
        days: primary.days,
        label: `prev_${primary.days}d`,
      };
    }
  }

  return { primary, compare };
}

export function pctDelta(prev: number | null | undefined, curr: number | null | undefined): number | null {
  if (prev == null || curr == null || !Number.isFinite(prev) || !Number.isFinite(curr)) return null;
  if (prev === 0) return null;
  return Math.round(((curr - prev) / prev) * 1000) / 10;
}

export function buildMetricsComparison(
  primary: PeriodSummaryMetrics,
  compare: PeriodSummaryMetrics,
) {
  return {
    spendPct: pctDelta(compare.spend, primary.spend),
    impressionsPct: pctDelta(compare.impressions, primary.impressions),
    reachPct: pctDelta(compare.reach, primary.reach),
    clicksPct: pctDelta(compare.clicks, primary.clicks),
    ctrPct: pctDelta(compare.ctrPct, primary.ctrPct),
    cpcPct: pctDelta(compare.cpc, primary.cpc),
    cpmPct: pctDelta(compare.cpm, primary.cpm),
    avgFrequencyPct: pctDelta(compare.avgFrequency, primary.avgFrequency),
    resultsPct: pctDelta(compare.results, primary.results),
    metaPurchasesPct: pctDelta(compare.metaPurchases, primary.metaPurchases),
    metaPurchaseValuePct: pctDelta(compare.metaPurchaseValue, primary.metaPurchaseValue),
    metaReportedRoasPct: pctDelta(compare.metaReportedRoas, primary.metaReportedRoas),
  };
}
