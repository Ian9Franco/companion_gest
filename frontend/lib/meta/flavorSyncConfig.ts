import type { SupabaseClient } from "@supabase/supabase-js";
import type { FlavorSyncSwitches } from "@/lib/meta/flavorSyncStatusTypes";
import { isSupabaseSchemaCacheMiss } from "@/lib/meta/supabaseSchema";

const SWITCH_COLUMNS = "flavor_id, auto_sync_enabled, manual_sync_enabled, paused_reason";

type FlavorSyncFlagsRow = {
  flavor_id: string;
  auto_sync_enabled?: boolean | null;
  manual_sync_enabled?: boolean | null;
  paused_reason?: string | null;
};

/** Comma separated list, e.g. `META_SYNC_DISABLED_FLAVORS=fanger,palo-alto`. */
export function parseDisabledFlavors(raw: string | null | undefined): Set<string> {
  if (!raw) return new Set();
  return new Set(
    raw
      .split(",")
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isFlavorDisabledByEnv(
  flavorId: string,
  raw: string | null | undefined = process.env.META_SYNC_DISABLED_FLAVORS,
): boolean {
  return parseDisabledFlavors(raw).has(flavorId.trim().toLowerCase());
}

/**
 * DB flags default to enabled (backwards compatible before the migration), then
 * the env kill switch can disable both flows without touching the database.
 */
export function resolveFlavorSyncSwitches(
  flavorId: string,
  row: Pick<FlavorSyncFlagsRow, "auto_sync_enabled" | "manual_sync_enabled" | "paused_reason"> | null | undefined,
  disabledFlavorsRaw: string | null | undefined = process.env.META_SYNC_DISABLED_FLAVORS,
): FlavorSyncSwitches {
  const disabledByEnv = isFlavorDisabledByEnv(flavorId, disabledFlavorsRaw);
  const auto = row?.auto_sync_enabled !== false;
  const manual = row?.manual_sync_enabled !== false;
  return {
    autoSyncEnabled: auto && !disabledByEnv,
    manualSyncEnabled: manual && !disabledByEnv,
    disabledByEnv,
    pausedReason: row?.paused_reason?.trim() || null,
  };
}

export async function loadFlavorSyncFlags(
  db: SupabaseClient,
  flavorId: string,
): Promise<FlavorSyncFlagsRow | null> {
  const { data, error } = await db
    .from("meta_sync_status")
    .select(SWITCH_COLUMNS)
    .eq("flavor_id", flavorId)
    .maybeSingle();
  if (error) {
    if (isSupabaseSchemaCacheMiss(error)) return null;
    throw error;
  }
  return (data as FlavorSyncFlagsRow | null) ?? null;
}

export async function loadFlavorSyncSwitches(
  db: SupabaseClient,
  flavorId: string,
): Promise<FlavorSyncSwitches> {
  const row = await loadFlavorSyncFlags(db, flavorId);
  return resolveFlavorSyncSwitches(flavorId, row);
}

/** Loads every flavor switch once, so cron runs never query per account. */
export async function loadFlavorSyncSwitchesMap(
  db: SupabaseClient,
): Promise<Map<string, FlavorSyncSwitches>> {
  const { data, error } = await db.from("meta_sync_status").select(SWITCH_COLUMNS);
  if (error) {
    if (isSupabaseSchemaCacheMiss(error)) return new Map();
    throw error;
  }
  const map = new Map<string, FlavorSyncSwitches>();
  for (const row of (data ?? []) as FlavorSyncFlagsRow[]) {
    const flavorId = String(row.flavor_id);
    map.set(flavorId, resolveFlavorSyncSwitches(flavorId, row));
  }
  return map;
}

export function switchesForFlavor(
  map: Map<string, FlavorSyncSwitches>,
  flavorId: string,
): FlavorSyncSwitches {
  return map.get(flavorId) ?? resolveFlavorSyncSwitches(flavorId, null);
}

export async function updateFlavorSyncSwitches(
  db: SupabaseClient,
  flavorId: string,
  patch: {
    autoSyncEnabled?: boolean;
    manualSyncEnabled?: boolean;
    pausedReason?: string | null;
  },
): Promise<FlavorSyncSwitches> {
  const update: Record<string, unknown> = {
    flavor_id: flavorId,
    updated_at: new Date().toISOString(),
  };
  if (patch.autoSyncEnabled !== undefined) update.auto_sync_enabled = patch.autoSyncEnabled;
  if (patch.manualSyncEnabled !== undefined) update.manual_sync_enabled = patch.manualSyncEnabled;
  if (patch.pausedReason !== undefined) {
    update.paused_reason = patch.pausedReason;
  } else if (patch.manualSyncEnabled === true) {
    update.paused_reason = null;
  }

  const { data, error } = await db
    .from("meta_sync_status")
    .upsert(update, { onConflict: "flavor_id" })
    .select(SWITCH_COLUMNS)
    .single();
  if (error) throw error;
  return resolveFlavorSyncSwitches(flavorId, data as FlavorSyncFlagsRow);
}
