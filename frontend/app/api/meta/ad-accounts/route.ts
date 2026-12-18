import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isMetaAdsConfigured, withMetaFlavorCredentials } from "@/lib/meta/credentials";
import { listMetaAdAccountsUnion } from "@/lib/meta/accountGraph";
import { normalizeActId, MetaApiError } from "@/lib/meta/graph";
import { DriveError, metaAdminSession } from "@/lib/meta/serverAuth";

export type MetaExistingAccountLink = {
  accountId: string;
  clientId: string;
  clientName: string;
};

async function loadExistingLinks(
  db: SupabaseClient,
  flavor: string,
): Promise<MetaExistingAccountLink[]> {
  const { data: links, error } = await db
    .from("client_ad_account_links")
    .select("external_account_id, client_id")
    .eq("source", "meta")
    .eq("active", true)
    .eq("flavor_id", flavor);
  if (error) throw error;

  const clientIds = [...new Set((links ?? []).map((row) => String(row.client_id)))];
  const nameById = new Map<string, string>();
  if (clientIds.length > 0) {
    const { data: clients, error: clientErr } = await db
      .from("clients")
      .select("id, name")
      .in("id", clientIds)
      .is("deleted_at", null);
    if (clientErr) throw clientErr;
    for (const client of clients ?? []) {
      nameById.set(String(client.id), String(client.name || "Cliente"));
    }
  }

  return (links ?? []).map((row) => ({
    accountId: normalizeActId(String(row.external_account_id)),
    clientId: String(row.client_id),
    clientName: nameById.get(String(row.client_id)) ?? "Cliente",
  }));
}

export async function GET() {
  try {
    const { db, flavor } = await metaAdminSession();
    const existingLinks = await loadExistingLinks(db, flavor);

    if (!isMetaAdsConfigured(flavor)) {
      return NextResponse.json(
        {
          configured: false,
          accounts: [],
          existingLinks,
          message:
            "Faltan credenciales de Meta para esta agencia. Los administradores pueden vincular cuentas ingresando el ID act_ manualmente.",
        },
        { status: 200 },
      );
    }
    const accounts = await withMetaFlavorCredentials(flavor, listMetaAdAccountsUnion);
    return NextResponse.json({ configured: true, accounts, existingLinks });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    if (e instanceof MetaApiError) {
      const { formatMetaErrorMessage } = await import("@/lib/meta/tokens");
      return NextResponse.json(
        { error: formatMetaErrorMessage(e), code: e.code },
        { status: 502 },
      );
    }
    return NextResponse.json({ error: "No se pudieron listar las cuentas" }, { status: 500 });
  }
}
