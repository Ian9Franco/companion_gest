import { NextRequest, NextResponse } from "next/server";
import { ensure } from "@/lib/drive/server";
import {
  createSupabaseUsageStore,
  currentPeriodMonth,
  InstaGapiInstagramProvider,
  isQuotaExhausted,
} from "@/lib/instagram-providers";
import { fetchStoriesViaInstaGapi } from "@/lib/instagram-providers/providers/instagapi";
import { isSupabaseSchemaCacheMiss } from "@/lib/meta/supabaseSchema";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

type Ctx = { params: Promise<{ clientId: string; competitorId: string }> };

const STORIES_COOLDOWN_MS = 12 * 60 * 60 * 1000;

/**
 * Historias activas (24 h) de un competidor bajo demanda vía InstaGapi.
 * Nunca usa Meta Graph. Respeta cupo mensual compartido y cooldown de 12 h por competidor.
 */
export async function POST(_request: NextRequest, ctx: Ctx) {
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
      .select("id, client_id, flavor_id, instagram_username")
      .eq("id", competitorId)
      .eq("client_id", clientId)
      .maybeSingle();

    if (compErr || !competitor) {
      return NextResponse.json({ ok: false, error: "Competidor no encontrado" }, { status: 404 });
    }

    if (String(competitor.flavor_id) !== flavor) {
      return NextResponse.json({ ok: false, error: "Competidor no encontrado" }, { status: 404 });
    }

    const username = String(competitor.instagram_username);

    const provider = new InstaGapiInstagramProvider();
    if (!provider.isConfigured()) {
      return NextResponse.json(
        { ok: false, error: "InstaGapi no está configurado (INSTAGAPI_API_KEY)." },
        { status: 503 },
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

    const { data: recentRun } = await db
      .from("instagram_extraction_runs")
      .select("created_at")
      .eq("competitor_id", competitorId)
      .eq("provider", "instagapi")
      .eq("status", "success")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (recentRun?.created_at) {
      const elapsedMs = Date.now() - new Date(String(recentRun.created_at)).getTime();
      if (Number.isFinite(elapsedMs) && elapsedMs < STORIES_COOLDOWN_MS) {
        const remainingMin = Math.ceil((STORIES_COOLDOWN_MS - elapsedMs) / 60000);
        const h = Math.floor(remainingMin / 60);
        const m = remainingMin % 60;
        const waitLabel = h > 0 ? `${h} h ${m} min` : `${m} min`;
        return NextResponse.json(
          {
            ok: false,
            cooldown: true,
            error: `Historias ya consultadas recientemente para este competidor. Próxima consulta en ${waitLabel}.`,
          },
          { status: 429 },
        );
      }
    }

    const startedAt = Date.now();
    try {
      const { stories, unitsConsumed } = await fetchStoriesViaInstaGapi(username);
      const durationMs = Date.now() - startedAt;

      const { state: nextUsage } = await usageStore.recordSuccess(usageState, unitsConsumed);
      await usageStore.logRun({
        competitorId,
        clientId,
        flavorId: flavor,
        instagramUsername: username,
        provider: "instagapi",
        operation: "posts",
        status: "success",
        unitsConsumed,
        itemsReturned: stories.length,
        durationMs,
      });

      const storiesNote =
        stories.length === 0 ? "Sin historias activas en las últimas 24 h." : null;
      const nowIso = new Date().toISOString();

      const { error: updateErr } = await db
        .from("client_competitors")
        .update({
          stories,
          stories_note: storiesNote,
          stories_synced_at: nowIso,
          updated_at: nowIso,
        })
        .eq("id", competitorId)
        .eq("client_id", clientId);

      if (updateErr && !isSupabaseSchemaCacheMiss(updateErr)) {
        return NextResponse.json(
          { ok: false, error: updateErr.message ?? "No se pudo guardar el caché de historias." },
          { status: 500 },
        );
      }

      if (updateErr && isSupabaseSchemaCacheMiss(updateErr)) {
        return NextResponse.json({
          ok: true,
          username,
          stories,
          storiesNote,
          storiesSyncedAt: nowIso,
          cacheWarning:
            "Historias obtenidas pero el caché en Supabase aún no tiene las columnas nuevas. Aplicá la migración de competidores.",
          usage: {
            usedUnits: nextUsage.usedUnits,
            quotaLimit: nextUsage.quotaLimit,
          },
        });
      }

      return NextResponse.json({
        ok: true,
        username,
        stories,
        storiesNote,
        storiesSyncedAt: nowIso,
        usage: {
          usedUnits: nextUsage.usedUnits,
          quotaLimit: nextUsage.quotaLimit,
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Error consultando historias en InstaGapi.";
      await usageStore.recordFailure(usageState, msg);
      await usageStore.logRun({
        competitorId,
        clientId,
        flavorId: flavor,
        instagramUsername: username,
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