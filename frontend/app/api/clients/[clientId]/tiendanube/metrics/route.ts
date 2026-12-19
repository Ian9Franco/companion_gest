import { NextRequest, NextResponse } from "next/server";
import { metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import { readTiendanubeCache, syncClientTiendanubeStore } from "@/lib/tiendanube/sync";

/**
 * G4: GET /api/clients/[clientId]/tiendanube/metrics
 * - Sin ?refresh=1: devuelve solo caché desde Supabase (instantáneo).
 * - Con ?refresh=1: sincroniza con Tiendanube API y devuelve la caché actualizada.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ clientId: string }> },
) {
  try {
    const { clientId } = await context.params;
    const { db, flavor } = await metaFlavorMemberSession();

    const { data: client } = await db
      .from("clients")
      .select("id")
      .eq("id", clientId)
      .eq("flavor_id", flavor)
      .is("deleted_at", null)
      .maybeSingle();

    if (!client) {
      return NextResponse.json({ error: "Cliente no encontrado." }, { status: 404 });
    }

    const doRefresh = request.nextUrl.searchParams.get("refresh") === "1";
    let syncError: string | undefined;

    if (doRefresh) {
      const synced = await syncClientTiendanubeStore(db, clientId, "manual");
      if (!synced.ok) syncError = synced.error;
    }

    const payload = await readTiendanubeCache(db, clientId);
    return NextResponse.json({
      ...payload,
      cached: !doRefresh,
      syncError: syncError ?? null,
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "No autorizado." },
      { status: 401 },
    );
  }
}
