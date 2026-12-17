/** Shared date windows for Meta sync (wider storage, no extra Graph calls). */

export function formatDateUtc(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDaysUtc(d: Date, days: number): Date {
  const x = new Date(d);
  x.setUTCDate(x.getUTCDate() + days);
  return x;
}

/** Earliest date for account daily insights: month start vs 14d (PoP) — one time_range per fetch. */
export function accountDailyInsightsSince(until: Date): string {
  const monthStart = new Date(Date.UTC(until.getUTCFullYear(), until.getUTCMonth(), 1));
  const fourteenAgo = addDaysUtc(until, -13);
  const since = new Date(Math.min(monthStart.getTime(), fourteenAgo.getTime()));
  return formatDateUtc(since);
}

export const ENTITY_METRICS_STORAGE_DAYS = 14;
export const ENTITY_METRICS_DISPLAY_DAYS = 7;