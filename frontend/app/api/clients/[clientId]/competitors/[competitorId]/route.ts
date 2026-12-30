import { NextRequest, NextResponse } from "next/server";
import { ensure } from "@/lib/drive/server";
import {
  createCompetitorProviderManager,
  syncCompetitorPosts,
} from "@/lib/instagram-providers";
import { normalizeInstagramFeedMode } from "@/lib/instagram/feedMode";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

type Ctx = { params: Promise<{ clientId: string; competitorId: string }> };

const MANUAL_SYNC_COOLDOWN_MS = 10 * 60 * 1000;

/** Sincronización manual de un competidor con cooldown de 10 min para cuidar la cuota. */
export async function POST(request: NextRequest, ctx: Ctx) {
  const { clientId, competitorId } = await ctx.params;
  try {
    const { supabase, flavor } = await metaFlavorMemberSession();
    const db = getSupabaseAdminClient();
    ensure(db, "Falta configurar Supabase en el servidor.", 503);

    const { data: clientRow } = await supabase
      .from("clients")
      .select("id, flavor_id")
      .eq("id", clientId)
      .maybeSingle();

    if (!clientRow || clientRow.flavor_id !== flavor) {
      return NextResponse.json({ ok: false, error: "Cliente no encontrado" }, { status: 404 });
    }

    const { data: competitor, error: compErr } = await db
      .from("client_competitors")
      .select("id, client_id, flavor_id, instagram_username, last_synced_at")
      .eq("id", competitorId)
      .eq("client_id", clientId)
      .maybeSingle();

    if (compErr || !competitor) {
      return NextResponse.json({ ok: false, error: "Competidor no encontrado" }, { status: 404 });
    }

    const lastSyncedMs = competitor.last_synced_at
      ? new Date(String(competitor.last_synced_at)).getTime()
      : 0;
    const remainingMs = lastSyncedMs ? lastSyncedMs + MANUAL_SYNC_COOLDOWN_MS - Date.now() : 0;

    if (remainingMs > 0) {
      const waitMin = Math.ceil(remainingMs / 60000);
      return NextResponse.json(
        {
          ok: false,
          cooldown: true,
          error: `Ya se sincronizó hace poco. Esperá ${waitMin} min para volver a consultar y cuidar la cuota.`,
        },
        { status: 429 },
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      limit?: number;
      mode?: string;
    };
    const limit = Math.min(12, Math.max(1, Number(body.limit ?? 5) || 5));
    const mode = normalizeInstagramFeedMode(body.mode);

    const manager = createCompetitorProviderManager(db);
    if (manager.getConfiguredProviders().length === 0) {
      return NextResponse.json(
        { ok: false, error: "No hay proveedores de Instagram configurados en el servidor." },
        { status: 503 },
      );
    }

    const result = await syncCompetitorPosts(
      db,
      manager,
      {
        competitorId: String(competitor.id),
        clientId,
        flavorId: flavor,
        instagramUsername: String(competitor.instagram_username),
      },
      { limit, mode },
    );

    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error ?? "No se pudo sincronizar el competidor." },
        { status: 502 },
      );
    }

    return NextResponse.json(result);
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    }
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "Error inesperado" },
      { status: 500 },
    );
  }
}

/** Elimina un competidor y sus posts cacheados (on delete cascade). */
export async function DELETE(_request: NextRequest, ctx: Ctx) {
  const { clientId, competitorId } = await ctx.params;
  try {
    const { supabase, flavor } = await metaFlavorMemberSession();
    const db = getSupabaseAdminClient();
    ensure(db, "Falta configurar Supabase en el servidor.", 503);

    const { data: clientRow } = await supabase
      .from("clients")
      .select("id, flavor_id")
      .eq("id", clientId)
      .maybeSingle();

    if (!clientRow || clientRow.flavor_id !== flavor) {
      return NextResponse.json({ ok: false, error: "Cliente no encontrado" }, { status: 404 });
    }

    const { error } = await db
      .from("client_competitors")
      .delete()
      .eq("id", competitorId)
      .eq("client_id", clientId);

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    }
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "Error inesperado" },
      { status: 500 },
    );
  }
}
