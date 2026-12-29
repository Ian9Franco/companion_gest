import type { MetaSyncMode } from "@/lib/meta/flavorSyncStatusTypes";

export const META_CLIENT_COOLDOWN_MS = 90 * 1000;
export const META_BATCH10_COOLDOWN_MS = 5 * 60 * 1000;
export const META_ALL_BATCH_COOLDOWN_MS = 20 * 60 * 1000;

export function msUntilCooldownEnds(
  lastAt: string | null | undefined,
  cooldownMs: number,
  nowMs = Date.now(),
): number {
  if (!lastAt) return 0;
  const last = Date.parse(lastAt);
  if (Number.isNaN(last)) return 0;
  const remaining = cooldownMs - (nowMs - last);
  return remaining > 0 ? remaining : 0;
}

export function batchModeCooldownMs(mode: MetaSyncMode): number | null {
  if (mode === "batch10") return META_BATCH10_COOLDOWN_MS;
  if (mode === "all") return META_ALL_BATCH_COOLDOWN_MS;
  return null;
}

export function greatestIsoTimestamp(
  a: string | null | undefined,
  b: string | null | undefined,
): string | null {
  const ta = a ? Date.parse(a) : Number.NaN;
  const tb = b ? Date.parse(b) : Number.NaN;
  const validA = !Number.isNaN(ta);
  const validB = !Number.isNaN(tb);
  if (validA && validB) return ta >= tb ? a! : b!;
  if (validA) return a!;
  if (validB) return b!;
  return null;
}

export function batchCooldownRemainingMs(
  mode: "batch10" | "all",
  lastBatchSyncedAt: string | null | undefined,
  nowMs = Date.now(),
  lastAttemptAt?: string | null,
): number {
  const effective = greatestIsoTimestamp(lastBatchSyncedAt, lastAttemptAt);
  return msUntilCooldownEnds(effective, batchModeCooldownMs(mode)!, nowMs);
}

export const META_SYNC_TIMEZONE = "America/Argentina/Buenos_Aires";

/** True if `lastSyncedAt` falls on the same calendar day (AR timezone) as `nowMs`. */
export function isSyncedTodayAr(
  lastSyncedAt: string | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!lastSyncedAt) return false;
  const parsed = Date.parse(lastSyncedAt);
  if (Number.isNaN(parsed)) return false;
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: META_SYNC_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return fmt.format(new Date(parsed)) === fmt.format(new Date(nowMs));
}