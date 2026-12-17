import type { SupabaseClient } from "@supabase/supabase-js";
import { DriveError, ensure } from "@/lib/drive/server";
import {
  type FlavorMetaSyncRow,
  isMetaSyncLockStale,
  type MetaSyncMode,
} from "@/lib/meta/flavorSyncStatusTypes";
import { isSupabaseSchemaCacheMiss } from "@/lib/meta/supabaseSchema";

export type { FlavorMetaSyncRow, MetaSyncMode, MetaTeamSyncStatus } from "@/lib/meta/flavorSyncStatusTypes";
export { META_SYNC_STALE_LOCK_MS, isMetaSyncLockStale } from "@/lib/meta/flavorSyncStatusTypes";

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
  const { data } = await db.from("profiles").select("name, username").eq("id", uid).maybeSingle();
  const name = String(data?.name || data?.username || "").trim();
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

export async function acquireMetaSyncLock(
  db: SupabaseClient,
  flavorId: string,
  uid: string,
  userName: string,
  mode: MetaSyncMode,
  totalCount: number,
): Promise<FlavorMetaSyncRow> {
  const existing = await loadFlavorMetaSyncRow(db, flavorId);
  if (
    existing &&
    existing.status === "running" &&
    !isMetaSyncLockStale(existing) &&
    existing.started_by_user_id &&
    existing.started_by_user_id !== uid
  ) {
    throw new DriveError(
      `Ya hay un sync en curso (${existing.started_by_name || "otro usuario"}).`,
      409,
    );
  }

  const now = new Date().toISOString();
  return upsertFlavorMetaSync(db, flavorId, {
    status: "running",
    mode,
    started_by_user_id: uid,
    started_by_name: userName,
    started_at: now,
    completed_count: 0,
    total_count: Math.max(0, totalCount),
    current_client_name: null,
  });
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
  return upsertFlavorMetaSync(db, flavorId, {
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
  });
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