import type { SupabaseClient } from "@supabase/supabase-js";
import type { ClientDossier } from "@/lib/types";
import { asDossier } from "@/lib/supabase/workspace";

/** Pull latest dossier JSON for one client (after Meta structure sync). */
export async function fetchClientDossier(
  supabase: SupabaseClient,
  clientId: string,
): Promise<ClientDossier | null> {
  const { data, error } = await supabase
    .from("clients")
    .select("dossier")
    .eq("id", clientId)
    .maybeSingle();
  if (error || !data) return null;
  return asDossier(data.dossier);
}