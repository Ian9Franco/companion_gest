import type { FlavorMetaSyncRow } from "@/lib/meta/flavorSyncStatusTypes";
import { isMetaSyncLockStale } from "@/lib/meta/flavorSyncStatusTypes";
import { metaSyncPercent, type MetaSyncProgress } from "@/lib/meta/metaSyncState";

export function isTeamMetaSyncRunning(
  row: FlavorMetaSyncRow | null | undefined,
  nowMs = Date.now(),
): boolean {
  return Boolean(row && row.status === "running" && !isMetaSyncLockStale(row, nowMs));
}

export function teamMetaSyncBlocksUser(
  row: FlavorMetaSyncRow | null | undefined,
  userId: string | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!isTeamMetaSyncRunning(row, nowMs)) return false;
  if (!userId || row?.started_by_user_id === userId) return false;
  return true;
}

export function mapTeamSyncRowToProgress(row: FlavorMetaSyncRow): MetaSyncProgress {
  const total = Math.max(0, row.total_count);
  const completed = Math.max(0, Math.min(total || row.completed_count, row.completed_count));
  return {
    status: "running",
    completed,
    total: total || Math.max(completed, 1),
    currentClientName: row.current_client_name || "…",
    percent: metaSyncPercent(completed, total || Math.max(completed, 1)),
    succeededCount: completed,
    failedCount: 0,
  };
}

export function teamMetaRunningLabel(row: FlavorMetaSyncRow | null | undefined): string | null {
  if (!row || row.status !== "running") return null;
  const name = row.started_by_name?.trim() || "otro usuario";
  const total = row.total_count;
  const done = row.completed_count;
  if (total > 0) {
    return `Sincronizando Meta · ${done}/${total} · por ${name}`;
  }
  return `Sincronizando Meta · por ${name}`;
}