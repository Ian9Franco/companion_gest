import { NextResponse } from "next/server";
import { loadMetaCredentialState } from "@/lib/meta/credentials";
import {
  normalizeInstagramUsername,
  pilotFetchInstagramMedia,
} from "@/lib/meta/organicMediaGraph";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import { MetaApiError } from "@/lib/meta/graph";
import { ensure } from "@/lib/drive/server";

/** Piloto IG orgánico — Palo Alto + @ian.franco._ por defecto. */
const PILOT_FLAVOR = "palo-alto";
const PILOT_DEFAULT_USERNAME = "ian.franco._";

export async function GET(request: Request) {
  try {
    const { db, flavor } = await metaFlavorMemberSession();
    ensure(
      flavor === PILOT_FLAVOR,
      "Este piloto solo está habilitado para el flavor palo-alto.",
      403,
    );

    const { searchParams } = new URL(request.url);
    const usernameRaw =
      searchParams.get("username")?.trim() ||
      searchParams.get("u")?.trim() ||
      PILOT_DEFAULT_USERNAME;
    const username = normalizeInstagramUsername(usernameRaw);
    const limit = Math.min(
      12,
      Math.max(1, Number(searchParams.get("limit") ?? "4") || 4),
    );

    const cred = await loadMetaCredentialState(db, flavor);
    ensure(cred.tokens.length > 0, "No hay token Meta configurado para palo-alto.", 503);

    const preferredIg = process.env.META_ORGANIC_IG_USER_ID?.trim();

    const result = await pilotFetchInstagramMedia(cred.tokens[0], username, {
      limit,
      preferredSearcherIgUserId: preferredIg,
    });

    return NextResponse.json({
      ok: result.items.length > 0,
      flavor,
      credentialSource: cred.source,
      profileUrl: `https://www.instagram.com/${username}/`,
      ...result,
    });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    }
    if (e instanceof MetaApiError) {
      return NextResponse.json(
        {
          ok: false,
          error: e.message,
          code: e.code,
          rateLimited: e.rateLimited,
        },
        { status: e.status >= 400 ? e.status : 502 },
      );
    }
  }

  return NextResponse.json({ ok: false, error: "Error inesperado" }, { status: 500 });
}