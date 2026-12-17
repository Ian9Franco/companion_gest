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

export function batchCooldownRemainingMs(
  mode: "batch10" | "all",
  lastBatchSyncedAt: string | null | undefined,
  nowMs = Date.now(),
): number {
  return msUntilCooldownEnds(lastBatchSyncedAt, batchModeCooldownMs(mode)!, nowMs);
}