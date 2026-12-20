import { NextRequest, NextResponse } from "next/server";
import { resolveInstagramProfileFromClient } from "@/lib/clients/resolveInstagramProfile";
import { ensure } from "@/lib/drive/server";
import {
  createSupabaseUsageStore,
  currentPeriodMonth,
  InstaGapiInstagramProvider,
  isQuotaExhausted,
} from "@/lib/instagram-providers";
import { fetchStoriesViaInstaGapi } from "@/lib/instagram-providers/providers/instagapi";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { asDossier } from "@/lib/supabase/workspace";

type Ctx = { params: Promise<{ clientId: string }> };

/**
 * Endpoint manual bajo demanda: busca historias activas de hoy (24 h) usando
 * InstaGapi (`/api/v1/user/stories/by/username`).
 * - Consume 1 request del cupo mensual de InstaGapi (30/mes).
 * - Guarda las historias en `client_instagram_organic_cache` para no re-consultar.
 */
export async function POST(_request: NextRequest, ctx: Ctx) {
  const { clientId } = await ctx.params;
  try {
    const { supabase, flavor } = await metaFlavorMemberSession();
    const db = getSupabaseAdminClient();
    ensure(db, "Falta configurar Supabase en el servidor.", 503);

    const provider = new InstaGapiInstagramProvider();
    if (!provider.isConfigured()) {
      return NextResponse.json(
        { ok: false, error: "InstaGapi no está configurado (INSTAGAPI_API_KEY)." },
        { status: 503 },
      );
    }

    const { data: row, error } = await supabase
      .from("clients")
      .select("id, flavor_id, website_url, dossier")
      .eq("id", clientId)
      .maybeSingle();

    if (error || !row || row.flavor_id !== flavor) {
      return NextResponse.json({ ok: false, error: "Cliente no encontrado" }, { status: 404 });
    }

    const dossier = asDossier(row.dossier);
    const profile = resolveInstagramProfileFromClient(
      { websiteUrl: row.website_url ? String(row.website_url) : undefined },
      dossier,
    );

    if (!profile) {
      return NextResponse.json(
        { ok: false, error: "El cliente no tiene un perfil de Instagram configurado." },
        { status: 422 },
      );
    }

    const usageStore = createSupabaseUsageStore(db);
    const periodMonth = currentPeriodMonth();
    const usageState = await usageStore.getUsage("instagapi", {
      unitType: "requests",
      quotaLimit: provider.defaultMonthlyQuota,
      periodMonth,
    });

    if (isQuotaExhausted(usageState)) {
      return NextResponse.json(
        {
          ok: false,
          error: `Cupo mensual de InstaGapi agotado (${usageState.usedUnits}/${usageState.quotaLimit}).`,
        },
        { status: 429 },
      );
    }

    const startedAt = Date.now();
    try {
      const { stories, unitsConsumed } = await fetchStoriesViaInstaGapi(profile.username);
      const durationMs = Date.now() - startedAt;

      const { state: nextUsage } = await usageStore.recordSuccess(usageState, unitsConsumed);
      await usageStore.logRun({
        clientId,
        flavorId: flavor,
        instagramUsername: profile.username,
        provider: "instagapi",
        operation: "posts",
        status: "success",
        unitsConsumed,
        itemsReturned: stories.length,
        durationMs,
      });

      const storiesNote =
        stories.length === 0 ? "No hay historias activas en este momento (últimas 24 h)." : null;

      await db.from("client_instagram_organic_cache").upsert(
        {
          client_id: clientId,
          flavor_id: flavor,
          instagram_username: profile.username,
          stories,
          stories_note: storiesNote,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "client_id" },
      );

      return NextResponse.json({
        ok: true,
        username: profile.username,
        stories,
        storiesNote,
        usage: {
          usedUnits: nextUsage.usedUnits,
          quotaLimit: nextUsage.quotaLimit,
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Error consultando historias en InstaGapi.";
      await usageStore.recordFailure(usageState, msg);
      await usageStore.logRun({
        clientId,
        flavorId: flavor,
        instagramUsername: profile.username,
        provider: "instagapi",
        operation: "posts",
        status: "error",
        unitsConsumed: 0,
        itemsReturned: 0,
        durationMs: Date.now() - startedAt,
        errorMessage: msg,
      });
      return NextResponse.json({ ok: false, error: msg }, { status: 502 });
    }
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
