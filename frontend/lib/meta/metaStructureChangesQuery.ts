import { getSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getArtDateString, type MetaStructureChangeRow } from "@/lib/meta/changeFormat";
import { sortMetaChangesByEventTimeDesc } from "@/lib/meta/structureChangeSort";

export const META_STRUCTURE_CHANGE_SELECT =
  "id,client_id,flavor_id,sync_date,occurred_at,synced_at,change_kind,entity_level,external_id,entity_name,changed_fields,field_diffs,actor_name,ad_account_id,account_link_id";

export type MetaStructureChangeRowLoaded = MetaStructureChangeRow & {
  account_link_id?: string;
};

export async function fetchMetaStructureChangesForToday(options: {
  clientFilter?: string;
  flavorId?: string;
  limit?: number;
}): Promise<MetaStructureChangeRowLoaded[]> {
  if (!isSupabaseConfigured()) return [];
  const supabase = getSupabaseClient();
  if (!supabase) return [];

  const todayStr = getArtDateString(0);
  const limit = options.limit ?? 200;

  let query = supabase
    .from("client_ad_structure_changes")
    .select(META_STRUCTURE_CHANGE_SELECT)
    .eq("source", "meta")
    .eq("sync_date", todayStr)
    .order("occurred_at", { ascending: false })
    .limit(limit);

  if (options.flavorId) {
    query = query.eq("flavor_id", options.flavorId);
  }
  if (options.clientFilter && options.clientFilter !== "all") {
    query = query.eq("client_id", options.clientFilter);
  }

  const { data, error } = await query;
  if (error) {
    console.error("[fetchMetaStructureChangesForToday]", error);
    return [];
  }

  return sortMetaChangesByEventTimeDesc((data ?? []) as MetaStructureChangeRowLoaded[]);
}

export async function fetchMetaHeaderQuickView(
  limit = 10,
  flavorId?: string,
): Promise<MetaStructureChangeRowLoaded[]> {
  const rows = await fetchMetaStructureChangesForToday({ limit: 200, flavorId });
  return rows.slice(0, limit);
}

/** Rango del historial Meta: sin límite de días, últimos 30 o últimos 7. */
export type MetaStructureHistoryRange = "all" | 30 | 7;

/**
 * Historial completo (o por rango) de cambios estructurales de Meta Ads
 * de UN cliente, para el Historial Git unificado del dossier.
 * `hasLinks=false` cuando el cliente no tiene cuentas Meta vinculadas.
 */
export async function fetchClientMetaStructureHistory(
  clientId: string,
  options?: { range?: MetaStructureHistoryRange; limit?: number },
): Promise<{ hasLinks: boolean; rows: MetaStructureChangeRowLoaded[] }> {
  if (!isSupabaseConfigured()) return { hasLinks: false, rows: [] };
  const supabase = getSupabaseClient();
  if (!supabase) return { hasLinks: false, rows: [] };

  const range = options?.range ?? "all";
  const limit = options?.limit ?? 120;

  const { data: links, error: linksError } = await supabase
    .from("client_ad_account_links")
    .select("id")
    .eq("client_id", clientId)
    .eq("source", "meta")
    .eq("active", true);

  if (linksError || !links?.length) {
    return { hasLinks: false, rows: [] };
  }

  let query = supabase
    .from("client_ad_structure_changes")
    .select(META_STRUCTURE_CHANGE_SELECT)
    .eq("client_id", clientId)
    .eq("source", "meta")
    .order("sync_date", { ascending: false })
    .order("occurred_at", { ascending: false })
    .limit(limit);

  if (range !== "all") {
    query = query.gte("sync_date", getArtDateString(-(range - 1)));
  }

  const { data, error } = await query;
  if (error) {
    console.error("[fetchClientMetaStructureHistory]", error);
    return { hasLinks: true, rows: [] };
  }

  return {
    hasLinks: true,
    rows: sortMetaChangesByEventTimeDesc((data ?? []) as MetaStructureChangeRowLoaded[]),
  };
}