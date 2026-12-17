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

export async function fetchMetaHeaderQuickView(limit = 10): Promise<MetaStructureChangeRowLoaded[]> {
  const rows = await fetchMetaStructureChangesForToday({ limit: 200 });
  return rows.slice(0, limit);
}