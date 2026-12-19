import { NextRequest, NextResponse } from "next/server";
import { getCronSecret } from "@/lib/meta/config";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { syncClientTiendanubeStore } from "@/lib/tiendanube/sync";

/**
 * G4: Cron diario de sincronización de tiendas Tiendanube por flavor.
 * GET /api/cron/tiendanube-sync?flavor=palo-alto (Bearer CRON_SECRET).
 */
export async function GET(request: NextRequest) {
  const secret = getCronSecret();
  const auth = request.headers.get("authorization") ?? "";
  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const db = getSupabaseAdminClient();
  if (!db) {
    return NextResponse.json({ error: "server_misconfigured" }, { status: 503 });
  }

  const flavorFilter = request.nextUrl.searchParams.get("flavor")?.trim();
  let query = db
    .from("client_store_links")
    .select("client_id, flavor_id")
    .eq("source", "tiendanube");

  if (flavorFilter) {
    query = query.eq("flavor_id", flavorFilter);
  }

  const { data: links, error } = await query.limit(50);
  if (error) {
    return NextResponse.json({ error: "list_links_failed" }, { status: 500 });
  }

  let synced = 0;
  const failed: { clientId: string; error: string }[] = [];

  for (const link of links ?? []) {
    const clientId = String(link.client_id);
    const res = await syncClientTiendanubeStore(db, clientId, "cron");
    if (res.ok) synced += 1;
    else failed.push({ clientId, error: res.error ?? "sync_failed" });
  }

  return NextResponse.json({
    ok: true,
    flavor: flavorFilter ?? null,
    synced,
    failed,
  });
}
