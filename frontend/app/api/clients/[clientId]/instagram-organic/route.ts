import { NextRequest, NextResponse } from "next/server";
import { apifyInstagramConfigured } from "@/lib/apify/instagramOrganic";
import {
  readInstagramOrganicCache,
  writeInstagramOrganicCache,
} from "@/lib/apify/instagramOrganicCache";
import {
  readCachedInstagramOrganicOnly,
  syncClientInstagramOrganic,
} from "@/lib/apify/syncClientInstagramOrganic";
import { resolveInstagramProfileFromClient } from "@/lib/clients/resolveInstagramProfile";
import { loadMetaCredentialState } from "@/lib/meta/credentials";
import {
  buildExternalConfirmPayload,
  isExternalFallbackAllowed,
  organicUsesMetaGraph,
} from "@/lib/meta/organicExternalFallback";
import { fetchIgMediaAndStoriesByUsername } from "@/lib/meta/organicMediaGraph";
import {
  fetchLimitForFeedMode,
  normalizeInstagramFeedMode,
  selectFeedAndReels,
} from "@/lib/instagram/feedMode";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { asDossier } from "@/lib/supabase/workspace";
import { ensure } from "@/lib/drive/server";

type Ctx = { params: Promise<{ clientId: string }> };

function buildResponse(
  base: {
    clientId: string;
    clientName: string;
    flavor: string;
    username: string;
    profileUrl: string;
    profileSource: string;
  },
  payload: ReturnType<typeof readCachedInstagramOrganicOnly>,
  method: "cache" | "apify" | "meta",
) {
  return NextResponse.json({
    ok: payload.ok,
    ...base,
    method,
    cached: payload.cached,
    syncing: payload.syncing,
    staleUsername: payload.staleUsername,
    fetchedAt: payload.fetchedAt,
    lastSyncSource: payload.lastSyncSource,
    posts: payload.posts,
    stories: payload.stories,
    storiesNote: payload.storiesNote,
    hints: payload.hints,
    syncStatus: payload.syncStatus,
    lastError: payload.lastError,
  });
}

/**
 * Caché persistente del feed IG.
 * - `fanger`: token personal solo para Ads → nunca Meta Graph, va directo a Apify.
 * - System User (`palo-alto`, `companion`, …): Meta Graph primero; si el perfil no
 *   está en el Business Portfolio se pide confirmación (`?allowExternalFallback=1`)
 *   antes de gastar cuota de Apify.
 */
export async function GET(request: NextRequest, ctx: Ctx) {
  const { clientId } = await ctx.params;
  try {
    const { supabase, flavor } = await metaFlavorMemberSession();
    const db = getSupabaseAdminClient();
    ensure(db, "Falta configurar Supabase en el servidor.", 503);

    const { data: row, error } = await supabase
      .from("clients")
      .select("id, name, flavor_id, website_url, dossier")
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
        {
          ok: false,
          error:
            "Agregá un enlace de Instagram en Webs & Redes (plataforma Instagram) para este cliente.",
        },
        { status: 422 },
      );
    }

    const base = {
      clientId,
      clientName: String(row.name ?? ""),
      flavor,
      username: profile.username,
      profileUrl: profile.profileUrl,
      profileSource: profile.source,
    };

    const { searchParams } = new URL(request.url);
    const refresh =
      searchParams.get("refresh") === "1" || searchParams.get("refresh") === "true";
    const limit = Math.min(
      12,
      Math.max(1, Number(searchParams.get("limit") ?? "5") || 5),
    );
    const mode = normalizeInstagramFeedMode(searchParams.get("mode"));
    const fetchLimit = fetchLimitForFeedMode(mode, limit);
    const storiesParam = searchParams.get("stories");
    const includeStories = storiesParam !== "0" && storiesParam !== "false";
    const allowExternalFallback = isExternalFallbackAllowed(
      searchParams.get("allowExternalFallback"),
    );

    const cacheRow = await readInstagramOrganicCache(db, clientId);
    const cachedPayload = () => readCachedInstagramOrganicOnly(cacheRow, profile.username);

    if (!refresh) {
      return buildResponse(base, cachedPayload(), "cache");
    }

    // 1) System User: Meta Graph API (0 cuota de Apify). `fanger` nunca entra acá.
    if (organicUsesMetaGraph(flavor)) {
      let hasMetaToken = false;
      let metaFailed = false;
      try {
        const cred = await loadMetaCredentialState(db, flavor);
        if (cred.tokens.length > 0) {
          hasMetaToken = true;
          const metaResult = await fetchIgMediaAndStoriesByUsername(
            cred.tokens[0],
            profile.username,
            { postsLimit: fetchLimit, includeStories },
          );
          if (metaResult.matched) {
            const selectedPosts = selectFeedAndReels(metaResult.posts, mode, limit);
            const fetchedAt = new Date().toISOString();
            const storiesToSave = includeStories ? metaResult.stories : (cacheRow?.stories ?? []);
            const storiesNote =
              includeStories && metaResult.stories.length === 0
                ? "No hay historias activas en este momento (últimas 24 h)."
                : null;
            const storiesNoteToSave = includeStories
              ? storiesNote
              : (cacheRow?.stories_note ?? null);

            await writeInstagramOrganicCache(db, {
              clientId,
              flavorId: flavor,
              username: profile.username,
              postsLimit: mode === "both" ? limit * 2 : limit,
              source: "manual",
              posts: selectedPosts,
              stories: storiesToSave,
              storiesNote: storiesNoteToSave ?? undefined,
              hints: [],
              syncStatus: "idle",
              lastError: null,
            });

            return NextResponse.json({
              ok: true,
              ...base,
              method: "meta",
              cached: false,
              syncing: false,
              staleUsername: false,
              fetchedAt,
              lastSyncSource: "manual",
              posts: selectedPosts,
              stories: storiesToSave,
              storiesNote: storiesNoteToSave,
              hints: [],
              syncStatus: "idle",
              lastError: null,
            });
          }
        }
      } catch (metaErr) {
        metaFailed = true;
        console.warn(
          "[instagram-organic] Meta Graph fallback:",
          metaErr instanceof Error ? metaErr.message : String(metaErr),
        );
      }

      // Sin token de Meta, perfil fuera del Business Portfolio o fallo de Graph: confirmar antes de Apify.
      if (!allowExternalFallback) {
        const reason = !hasMetaToken
          ? "no_meta_token"
          : metaFailed
            ? "meta_graph_unavailable"
            : "not_in_business_portfolio";
        return NextResponse.json(
          {
            ...cachedPayload(),
            ...base,
            ...buildExternalConfirmPayload({
              provider: "apify",
              username: profile.username,
              reason,
            }),
            method: "cache",
          },
          { status: 200 },
        );
      }
    }

    // 2) Proveedor externo (Apify): `fanger` siempre, System User solo con confirmación.
    if (!apifyInstagramConfigured()) {
      const payload = cachedPayload();
      return NextResponse.json(
        {
          ...payload,
          ok: payload.ok,
          ...base,
          method: "cache",
          error: "Apify no está configurado (APIFY_API_TOKEN).",
        },
        { status: payload.ok ? 200 : 503 },
      );
    }

    const payload = await syncClientInstagramOrganic(db, {
      clientId,
      flavorId: flavor,
      username: profile.username,
      profileUrl: profile.profileUrl,
      postsLimit: limit,
      mode,
      includeStories,
      source: "manual",
      force: true,
    });

    return buildResponse(base, payload, "apify");
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    }
    const message = e instanceof Error ? e.message : "Error inesperado";
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
