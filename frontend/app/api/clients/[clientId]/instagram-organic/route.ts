import { NextRequest, NextResponse } from "next/server";
import { apifyInstagramConfigured } from "@/lib/apify/instagramOrganic";
import { readInstagramOrganicCache } from "@/lib/apify/instagramOrganicCache";
import {
  readCachedInstagramOrganicOnly,
  syncClientInstagramOrganic,
} from "@/lib/apify/syncClientInstagramOrganic";
import { resolveInstagramProfileFromClient } from "@/lib/clients/resolveInstagramProfile";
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
  method: "cache" | "apify",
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

/** Caché persistente del feed IG; Apify solo con `?refresh=1` (o cron futuro). */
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
      Math.max(1, Number(searchParams.get("limit") ?? "4") || 4),
    );
    const storiesParam = searchParams.get("stories");
    const includeStories = storiesParam !== "0" && storiesParam !== "false";

    const cacheRow = await readInstagramOrganicCache(db, clientId);

    if (!refresh) {
      const payload = readCachedInstagramOrganicOnly(cacheRow, profile.username);
      return buildResponse(base, payload, "cache");
    }

    if (!apifyInstagramConfigured()) {
      const payload = readCachedInstagramOrganicOnly(cacheRow, profile.username);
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