export type MetaSyncMode = "batch10" | "all" | "client" | "cron";
export type MetaTeamSyncStatus = "idle" | "running";

/** Effective sync switches for a flavor (DB flags + env kill switch). */
export type FlavorSyncSwitches = {
  autoSyncEnabled: boolean;
  manualSyncEnabled: boolean;
  disabledByEnv: boolean;
  pausedReason: string | null;
};

export type FlavorMetaSyncRow = {
  flavor_id: string;
  status: MetaTeamSyncStatus;
  mode: MetaSyncMode | null;
  started_by_user_id: string | null;
  started_by_name: string | null;
  started_at: string | null;
  completed_count: number;
  total_count: number;
  current_client_name: string | null;
  last_synced_at: string | null;
  last_batch_synced_at: string | null;
  last_synced_by_name: string | null;
  last_summary: string | null;
  auto_sync_enabled?: boolean | null;
  manual_sync_enabled?: boolean | null;
  paused_reason?: string | null;
  rate_limited_until?: string | null;
  usage_peak_pct?: number | null;
  last_attempt_at?: string | null;
  last_error_code?: number | null;
  updated_at: string;
};

export const META_SYNC_STALE_LOCK_MS = 5 * 60 * 1000;

export function isMetaSyncLockStale(
  row: Pick<FlavorMetaSyncRow, "status" | "updated_at">,
  nowMs = Date.now(),
): boolean {
  if (row.status !== "running") return false;
  const updated = Date.parse(row.updated_at);
  if (Number.isNaN(updated)) return true;
  return nowMs - updated > META_SYNC_STALE_LOCK_MS;
}