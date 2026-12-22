import { NextRequest, NextResponse } from "next/server";
import { getMetaApiVersion } from "@/lib/meta/config";
import { loadMetaCredentialState } from "@/lib/meta/credentials";
import { graphFetchObject } from "@/lib/meta/graph";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";

/** Redirige a una URL de miniatura vigente (las de fbcdn caducan). */
export async function GET(request: NextRequest) {
  try {
    const id = request.nextUrl.searchParams.get("id")?.trim();
    if (!id || !/^\d+$/.test(id)) {
      return NextResponse.json({ error: "id de creative inválido" }, { status: 400 });
    }

    const { db, flavor } = await metaFlavorMemberSession();
    const cred = await loadMetaCredentialState(db, flavor);
    if (cred.tokens.length === 0) {
      return NextResponse.json({ error: "Sin token Meta" }, { status: 503 });
    }

    const version = getMetaApiVersion();
    const url = `https://graph.facebook.com/${version}/${id}?fields=${encodeURIComponent("image_url,thumbnail_url")}&thumbnail_width=1080&thumbnail_height=1080`;
    const creative = await graphFetchObject<{
      thumbnail_url?: string;
      image_url?: string;
    }>(url, {
      token: cred.tokens[0],
    });

    const imageUrl = creative.image_url || creative.thumbnail_url;
    if (!imageUrl) {
      return NextResponse.json({ error: "Creative sin imagen" }, { status: 404 });
    }

    return NextResponse.redirect(imageUrl, { status: 302 });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    return NextResponse.json({ error: "No se pudo cargar el creative" }, { status: 502 });
  }
}