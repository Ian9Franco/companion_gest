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
import { loadMetaCredentialState } from "@/lib/meta/credentials";
import {
  buildExternalConfirmPayload,
  organicUsesMetaGraph,
  readAllowExternalFallbackBody,
} from "@/lib/meta/organicExternalFallback";
import { fetchIgStoriesByUsername } from "@/lib/meta/organicMediaGraph";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { asDossier } from "@/lib/supabase/workspace";

type Ctx = { params: Promise<{ clientId: string }> };

const STORIES_COOLDOWN_MS = 12 * 60 * 60 * 1000;

/**
 * Endpoint manual bajo demanda: busca historias activas de hoy (24 h).
 * - System User (`palo-alto`, `companion`, …): Meta Graph primero; si el perfil no
 *   está en el Business Portfolio se pide confirmación (`allowExternalFallback`)
 *   antes de gastar cuota de InstaGapi.
 * - `fanger`: token personal solo para Ads → nunca Meta Graph, va directo a InstaGapi.
 * - Consume 1 request del cupo mensual de InstaGapi (30/mes).
 * - Guarda las historias en `client_instagram_organic_cache` para no re-consultar.
 */
export async function POST(request: NextRequest, ctx: Ctx) {
  const { clientId } = await ctx.params;
  try {
    const allowExternalFallback = await readAllowExternalFallbackBody(request);
    const { supabase, flavor } = await metaFlavorMemberSession();
    const db = getSupabaseAdminClient();
    ensure(db, "Falta configurar Supabase en el servidor.", 503);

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

    // 1) System User: Meta Graph API (0 cuota de InstaGapi/Apify). `fanger` nunca entra acá.
    if (organicUsesMetaGraph(flavor)) {
      let hasMetaToken = false;
      let metaFailed = false;
      try {
        const cred = await loadMetaCredentialState(db, flavor);
        if (cred.tokens.length > 0) {
          hasMetaToken = true;
          const metaResult = await fetchIgStoriesByUsername(cred.tokens[0], profile.username);
          if (metaResult.matched) {
            const storiesNote =
              metaResult.stories.length === 0
                ? "No hay historias activas en este momento (últimas 24 h)."
                : null;

            await db.from("client_instagram_organic_cache").upsert(
              {
                client_id: clientId,
                flavor_id: flavor,
                instagram_username: profile.username,
                stories: metaResult.stories,
                stories_note: storiesNote,
                updated_at: new Date().toISOString(),
              },
              { onConflict: "client_id" },
            );

            return NextResponse.json({
              ok: true,
              source: "meta",
              username: profile.username,
              stories: metaResult.stories,
              storiesNote,
            });
          }
        }
      } catch (metaErr) {
        metaFailed = true;
        console.warn(
          "[instagram-stories] Meta Graph fallback to InstaGapi:",
          metaErr instanceof Error ? metaErr.message : String(metaErr),
        );
      }

      // Sin token de Meta, perfil fuera del Business Portfolio o fallo de Graph: confirmar antes de InstaGapi.
      if (!allowExternalFallback) {
        const reason = !hasMetaToken
          ? "no_meta_token"
          : metaFailed
            ? "meta_graph_unavailable"
            : "not_in_business_portfolio";
        return NextResponse.json(
          {
            ...buildExternalConfirmPayload({
              provider: "instagapi",
              username: profile.username,
              reason,
            }),
            source: "confirm_required",
          },
          { status: 200 },
        );
      }
    }

    // 2) Fallback externo: InstaGapi bajo demanda (cuota + cooldown 12 h).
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

    // Cooldown de 12 h por cliente para proteger el cupo mensual de 30 requests.
    const { data: recentRun } = await db
      .from("instagram_extraction_runs")
      .select("created_at")
      .eq("client_id", clientId)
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
            error: `Historias ya consultadas recientemente para este cliente. Próxima consulta en ${waitLabel}.`,
          },
          { status: 429 },
        );
      }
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
