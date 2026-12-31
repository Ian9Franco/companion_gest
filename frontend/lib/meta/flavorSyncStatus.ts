import type { SupabaseClient } from "@supabase/supabase-js";
import { DriveError, ensure } from "@/lib/drive/server";
import {
  type FlavorMetaSyncRow,
  isMetaSyncLockStale,
  type MetaSyncMode,
} from "@/lib/meta/flavorSyncStatusTypes";
import { batchCooldownRemainingMs } from "@/lib/meta/metaSyncCooldown";
import { assertMetaNotRateLimited } from "@/lib/meta/circuitBreaker";
import { isSupabaseSchemaCacheMiss } from "@/lib/meta/supabaseSchema";

export type { FlavorMetaSyncRow, MetaSyncMode, MetaTeamSyncStatus } from "@/lib/meta/flavorSyncStatusTypes";
export { META_SYNC_STALE_LOCK_MS, isMetaSyncLockStale } from "@/lib/meta/flavorSyncStatusTypes";

const LOCK_BUSY = "meta_sync_lock_busy";

function isLockBusyError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = String((error as { code?: string }).code ?? "");
  const msg = String((error as { message?: string }).message ?? "");
  return code === "P0001" || msg.includes(LOCK_BUSY);
}

export async function loadFlavorMetaSyncRow(
  db: SupabaseClient,
  flavorId: string,
): Promise<FlavorMetaSyncRow | null> {
  const { data, error } = await db
    .from("meta_sync_status")
    .select("*")
    .eq("flavor_id", flavorId)
    .maybeSingle();
  if (error) {
    if (isSupabaseSchemaCacheMiss(error)) return null;
    throw error;
  }
  return data as FlavorMetaSyncRow | null;
}

export async function fetchProfileDisplayName(db: SupabaseClient, uid: string): Promise<string> {
  const { data } = await db
    .from("profiles")
    .select("display_name, username")
    .eq("id", uid)
    .maybeSingle();
  const name = String(data?.display_name || data?.username || "").trim();
  return name || "Usuario";
}

async function upsertFlavorMetaSync(
  db: SupabaseClient,
  flavorId: string,
  patch: Record<string, unknown>,
): Promise<FlavorMetaSyncRow> {
  const now = new Date().toISOString();
  const { data, error } = await db
    .from("meta_sync_status")
    .upsert({ flavor_id: flavorId, updated_at: now, ...patch }, { onConflict: "flavor_id" })
    .select("*")
    .single();
  if (error) throw error;
  return data as FlavorMetaSyncRow;
}

export function assertBatchCooldown(
  row: FlavorMetaSyncRow | null,
  mode: "batch10" | "all",
): void {
  const remaining = batchCooldownRemainingMs(
    mode,
    row?.last_batch_synced_at ?? null,
    Date.now(),
    row?.last_attempt_at ?? null,
  );
  if (remaining > 0) {
    const retryAfterSec = Math.ceil(remaining / 1000);
    throw new DriveError(
      `Esperá ${retryAfterSec}s antes de lanzar otra pasada (${mode === "all" ? "todas" : "tanda 10"}).`,
      429,
    );
  }
}

export async function tryAcquireMetaSyncCronLock(
  db: SupabaseClient,
  flavorId: string,
): Promise<FlavorMetaSyncRow | null> {
  const { data, error } = await db.rpc("try_acquire_meta_sync_cron_lock", {
    p_flavor_id: flavorId,
  });
  if (error) {
    if (isLockBusyError(error) || isSupabaseSchemaCacheMiss(error)) return null;
    throw error;
  }
  return data as FlavorMetaSyncRow;
}

export async function acquireMetaSyncLock(
  db: SupabaseClient,
  flavorId: string,
  uid: string,
  userName: string,
  mode: MetaSyncMode,
  totalCount: number,
): Promise<FlavorMetaSyncRow> {
  await assertMetaNotRateLimited(db, flavorId);
  const existing = await loadFlavorMetaSyncRow(db, flavorId);
  if (mode === "batch10" || mode === "all") {
    assertBatchCooldown(existing, mode);
  }

  const { data, error } = await db.rpc("try_acquire_meta_sync_lock", {
    p_flavor_id: flavorId,
    p_user_id: uid,
    p_user_name: userName,
    p_mode: mode,
    p_total_count: totalCount,
  });

  if (error) {
    if (isLockBusyError(error)) {
      const who = existing?.started_by_name || "otro usuario";
      throw new DriveError(`Ya hay un sync en curso (${who}).`, 409);
    }
    if (isSupabaseSchemaCacheMiss(error)) {
      return upsertFlavorMetaSync(db, flavorId, {
        status: "running",
        mode,
        started_by_user_id: uid,
        started_by_name: userName,
        started_at: new Date().toISOString(),
        completed_count: 0,
        total_count: Math.max(0, totalCount),
        current_client_name: null,
      });
    }
    throw error;
  }

  return data as FlavorMetaSyncRow;
}

export async function touchMetaSyncProgress(
  db: SupabaseClient,
  flavorId: string,
  uid: string,
  progress: { completedCount: number; totalCount: number; currentClientName: string },
): Promise<void> {
  const existing = await loadFlavorMetaSyncRow(db, flavorId);
  ensure(existing && existing.status === "running", "No hay sync activo para esta agencia.", 409);
  if (
    existing.started_by_user_id &&
    existing.started_by_user_id !== uid &&
    !isMetaSyncLockStale(existing)
  ) {
    throw new DriveError("Ya hay un sync en curso.", 409);
  }
  await upsertFlavorMetaSync(db, flavorId, {
    status: "running",
    completed_count: progress.completedCount,
    total_count: progress.totalCount,
    current_client_name: progress.currentClientName,
    started_by_user_id: existing.started_by_user_id ?? uid,
    started_by_name: existing.started_by_name,
    mode: existing.mode,
    started_at: existing.started_at,
  });
}

export async function releaseMetaSyncLock(
  db: SupabaseClient,
  flavorId: string,
  uid: string,
  userName: string,
  summary: string,
): Promise<FlavorMetaSyncRow> {
  const existing = await loadFlavorMetaSyncRow(db, flavorId);
  if (
    existing?.status === "running" &&
    existing.started_by_user_id &&
    existing.started_by_user_id !== uid &&
    !isMetaSyncLockStale(existing)
  ) {
    throw new DriveError("No podés cerrar un sync iniciado por otra persona.", 409);
  }

  const now = new Date().toISOString();
  const patch: Record<string, unknown> = {
    status: "idle",
    mode: null,
    started_by_user_id: null,
    started_by_name: null,
    started_at: null,
    completed_count: 0,
    total_count: 0,
    current_client_name: null,
    last_synced_at: now,
    last_synced_by_name: userName,
    last_summary: summary.slice(0, 500),
  };
  if (existing?.mode === "batch10" || existing?.mode === "all") {
    patch.last_batch_synced_at = now;
  }
  return upsertFlavorMetaSync(db, flavorId, patch);
}

export async function recordCronMetaSyncComplete(
  db: SupabaseClient,
  flavorId: string,
  summary: string,
): Promise<void> {
  const now = new Date().toISOString();
  await upsertFlavorMetaSync(db, flavorId, {
    status: "idle",
    mode: "cron",
    started_by_user_id: null,
    started_by_name: null,
    started_at: null,
    completed_count: 0,
    total_count: 0,
    current_client_name: null,
    last_synced_at: now,
    last_synced_by_name: "Cron",
    last_summary: summary.slice(0, 500),
  });
}

export async function assertMetaSyncSlotForManualRun(
  db: SupabaseClient,
  flavorId: string,
  uid: string,
): Promise<void> {
  const row = await loadFlavorMetaSyncRow(db, flavorId);
  if (!row || row.status !== "running" || isMetaSyncLockStale(row)) return;
  if (row.started_by_user_id && row.started_by_user_id !== uid) {
    throw new DriveError(
      `Ya hay un sync en curso (${row.started_by_name || "otro usuario"}).`,
      409,
    );
  }
}