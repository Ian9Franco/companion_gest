import { NextRequest, NextResponse } from "next/server";
import { ensure } from "@/lib/drive/server";
import { getMetaApiVersion } from "@/lib/meta/config";
import { loadMetaCredentialState } from "@/lib/meta/credentials";
import { graphFetchObject, MetaApiError } from "@/lib/meta/graph";
import { organicUsesMetaGraph } from "@/lib/meta/organicExternalFallback";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

const GRAPH = "https://graph.facebook.com";
const DEBUG_AD_FIELDS =
  "id,name,status,effective_status,creative{id,name,title,body,call_to_action_type,object_type,effective_object_story_id,asset_feed_spec,object_story_spec,url_tags}";

/**
 * Endpoint temporal solo lectura para inspeccionar el JSON crudo del `creative`
 * de un anuncio en Meta Graph (útil para ubicar plantillas de WhatsApp/IG/Messenger).
 * Uso: GET /api/meta/debug-ad-creative?adId=<META_AD_ID>
 */
export async function GET(request: NextRequest) {
  try {
    const { flavor } = await metaFlavorMemberSession();
    if (!organicUsesMetaGraph(flavor)) {
      return NextResponse.json(
        { ok: false, error: "No disponible para este flavor." },
        { status: 403 },
      );
    }

    const adId = request.nextUrl.searchParams.get("adId")?.trim() ?? "";
    if (!/^\d+$/.test(adId)) {
      return NextResponse.json(
        { ok: false, error: "Pasá un ?adId= numérico válido." },
        { status: 400 },
      );
    }

    const db = getSupabaseAdminClient();
    ensure(db, "Falta configurar Supabase en el servidor.", 503);

    const cred = await loadMetaCredentialState(db, flavor);
    ensure(cred.tokens.length > 0, "No hay token Meta configurado para este flavor.", 503);

    const version = getMetaApiVersion();
    const url = new URL(`${GRAPH}/${version}/${adId}`);
    url.searchParams.set("fields", DEBUG_AD_FIELDS);

    const data = await graphFetchObject<Record<string, unknown>>(url.toString(), {
      token: cred.tokens[0],
    });

    return NextResponse.json({ ok: true, adId, data });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    }
    if (e instanceof MetaApiError) {
      return NextResponse.json(
        { ok: false, error: e.message, code: e.code, rateLimited: e.rateLimited },
        { status: e.status >= 400 ? e.status : 502 },
      );
    }
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "Error inesperado" },
      { status: 500 },
    );
  }
}
