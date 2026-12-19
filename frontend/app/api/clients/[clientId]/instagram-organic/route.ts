import { NextRequest, NextResponse } from "next/server";
import { asDossier } from "@/lib/supabase/workspace";
import { resolveInstagramProfileFromClient } from "@/lib/clients/resolveInstagramProfile";
import {
  apifyInstagramConfigured,
  fetchInstagramOrganicViaApify,
} from "@/lib/apify/instagramOrganic";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";

type Ctx = { params: Promise<{ clientId: string }> };

/** Últimas publicaciones (+ historias si Apify las ve) desde el IG del dossier del cliente. */
export async function GET(request: NextRequest, ctx: Ctx) {
  const { clientId } = await ctx.params;
  try {
    if (!apifyInstagramConfigured()) {
      return NextResponse.json(
        {
          ok: false,
          error: "Apify no está configurado (APIFY_API_TOKEN).",
        },
        { status: 503 },
      );
    }

    const { supabase, flavor } = await metaFlavorMemberSession();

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

    const { searchParams } = new URL(request.url);
    const limit = Math.min(
      12,
      Math.max(1, Number(searchParams.get("limit") ?? "4") || 4),
    );
    const storiesParam = searchParams.get("stories");
    const includeStories = storiesParam !== "0" && storiesParam !== "false";

    const result = await fetchInstagramOrganicViaApify(profile.profileUrl, {
      postsLimit: limit,
      includeStories,
    });

    return NextResponse.json({
      ok: result.posts.length > 0,
      clientId,
      clientName: row.name,
      flavor,
      username: profile.username,
      profileUrl: profile.profileUrl,
      profileSource: profile.source,
      ...result,
    });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    }
    const message = e instanceof Error ? e.message : "Error inesperado";
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}