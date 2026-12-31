export const AR_TIMEZONE = "America/Argentina/Buenos_Aires";

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface PlanDateParts {
  plan_year: number;
  /** 0..11 (igual que JS Date y `tasks.plan_month`). */
  plan_month: number;
  /** 1..31 */
  plan_day: number;
  /** YYYY-MM-DD */
  due_date: string;
}

export function todayInArgentina(now: Date = new Date()): PlanDateParts {
  const formatted = new Intl.DateTimeFormat("en-CA", {
    timeZone: AR_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const match = formatted.match(ISO_DATE_RE);
  if (!match) {
    return {
      plan_year: now.getFullYear(),
      plan_month: now.getMonth(),
      plan_day: now.getDate(),
      due_date: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`,
    };
  }
  const year = Number(match[1]);
  const month1 = Number(match[2]);
  const day = Number(match[3]);
  return {
    plan_year: year,
    plan_month: month1 - 1,
    plan_day: day,
    due_date: formatted,
  };
}

export function parseIsoPlanDate(raw: unknown): PlanDateParts | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  const match = trimmed.match(ISO_DATE_RE);
  if (!match) return null;
  const year = Number(match[1]);
  const month1 = Number(match[2]);
  const day = Number(match[3]);
  if (year < 2000 || year > 2100 || month1 < 1 || month1 > 12 || day < 1 || day > 31) {
    return null;
  }
  const check = new Date(Date.UTC(year, month1 - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month1 - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return {
    plan_year: year,
    plan_month: month1 - 1,
    plan_day: day,
    due_date: trimmed,
  };
}

export function resolvePlanDate(rawDueDate?: unknown, now: Date = new Date()): PlanDateParts {
  return parseIsoPlanDate(rawDueDate) ?? todayInArgentina(now);
}

export function formatPlanDate(year: unknown, month0: unknown, day: unknown): string | null {
  const y = Number(year);
  const m = Number(month0);
  const d = Number(day);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null;
  if (y < 2000 || m < 0 || m > 11 || d < 1 || d > 31) return null;
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function planDateToNumber(year: unknown, month0: unknown, day: unknown): number {
  const y = Number(year);
  const m = Number(month0);
  const d = Number(day);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return 0;
  return y * 10000 + (m + 1) * 100 + d;
}
