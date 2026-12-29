import { NextRequest, NextResponse } from "next/server";
import { getMetaApiVersion } from "@/lib/meta/config";
import { loadMetaCredentialState } from "@/lib/meta/credentials";
import { graphFetchObject, MetaApiError } from "@/lib/meta/graph";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import {
  isMetaAccountAccessError,
  isMetaTokenExpiredError,
} from "@/lib/meta/tokens";

type CreativeThumbResponse = {
  thumbnail_url?: string;
  image_url?: string;
  object_story_spec?: {
    video_data?: { image_url?: string };
    link_data?: { picture?: string };
  };
};

/** Redirige a una URL de imagen de alta resolución vigente (con fallback multi-token). */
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
    const fields =
      "image_url,thumbnail_url,object_story_spec{video_data{image_url},link_data{picture}}";
    const url = `https://graph.facebook.com/${version}/${id}?fields=${encodeURIComponent(fields)}&thumbnail_width=1080&thumbnail_height=1080`;

    let creative: CreativeThumbResponse | null = null;
    for (let i = 0; i < cred.tokens.length; i++) {
      try {
        creative = await graphFetchObject<CreativeThumbResponse>(url, {
          token: cred.tokens[i]!,
        });
        break;
      } catch (e) {
        if (
          e instanceof MetaApiError &&
          i < cred.tokens.length - 1 &&
          (isMetaTokenExpiredError(e.code) ||
            isMetaAccountAccessError(e.code, e.subcode))
        ) {
          continue;
        }
        throw e;
      }
    }

    const imageUrl =
      creative?.image_url ||
      creative?.object_story_spec?.video_data?.image_url ||
      creative?.thumbnail_url ||
      creative?.object_story_spec?.link_data?.picture;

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
