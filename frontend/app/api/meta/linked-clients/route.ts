import { NextResponse } from "next/server";
import { loadMetaCredentialState, type MetaCredentialPublicInfo } from "@/lib/meta/credentials";
import { loadFlavorMetaSyncRow } from "@/lib/meta/flavorSyncStatus";
import { loadFlavorSyncSwitches } from "@/lib/meta/flavorSyncConfig";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";

export type MetaLinkedClientRow = {
  clientId: string;
  clientName: string;
  linkId: string;
  lastSyncedAt: string | null;
};

/** Read-only list of active Meta ad account links for the session flavor (global sync loop). */
export async function GET() {
  try {
    const { db, flavor, supabase } = await metaFlavorMemberSession();
    const switches = await loadFlavorSyncSwitches(db, flavor);
    const { data: isFlavorAdmin } = await supabase.rpc("is_flavor_admin", { p_flavor: flavor });

    const cred = await loadMetaCredentialState(db, flavor);
    const availableCredentials: MetaCredentialPublicInfo[] = cred.availableCredentials ?? [];
    if (cred.tokens.length === 0) {
      return NextResponse.json({
        configured: false,
        accounts: [] as MetaLinkedClientRow[],
        availableCredentials: [] as MetaCredentialPublicInfo[],
        teamSync: null,
        isFlavorAdmin: Boolean(isFlavorAdmin),
        ...switches,
      });
    }

    const { data: links, error } = await db
      .from("client_ad_account_links")
      .select("id, client_id, last_synced_at")
      .eq("source", "meta")
      .eq("active", true)
      .eq("flavor_id", flavor)
      .order("last_synced_at", { ascending: true, nullsFirst: true });

    if (error) throw error;

    const clientIds = [...new Set((links ?? []).map((l) => String(l.client_id)))];
    const nameById = new Map<string, string>();
    if (clientIds.length > 0) {
      const { data: clients, error: clientErr } = await db
        .from("clients")
        .select("id, name")
        .in("id", clientIds)
        .is("deleted_at", null);
      if (clientErr) throw clientErr;
      for (const c of clients ?? []) {
        nameById.set(String(c.id), String(c.name || "Cliente"));
      }
    }

    const accounts: MetaLinkedClientRow[] = (links ?? []).map((row) => ({
      clientId: String(row.client_id),
      clientName: nameById.get(String(row.client_id)) ?? "Cliente",
      linkId: String(row.id),
      lastSyncedAt: row.last_synced_at ? String(row.last_synced_at) : null,
    }));

    const teamSync = await loadFlavorMetaSyncRow(db, flavor);

    return NextResponse.json({
      configured: true,
      accounts,
      availableCredentials,
      teamSync,
      isFlavorAdmin: Boolean(isFlavorAdmin),
      ...switches,
    });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    return NextResponse.json({ error: "No se pudieron listar cuentas Meta" }, { status: 500 });
  }
}