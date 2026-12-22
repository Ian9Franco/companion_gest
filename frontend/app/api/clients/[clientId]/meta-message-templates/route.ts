import { NextRequest, NextResponse } from "next/server";
import { resolveInstagramProfileFromClient } from "@/lib/clients/resolveInstagramProfile";
import { ensure } from "@/lib/drive/server";
import { loadMetaCredentialState } from "@/lib/meta/credentials";
import { MetaApiError } from "@/lib/meta/graph";
import { organicUsesMetaGraph } from "@/lib/meta/organicExternalFallback";
import { fetchPageWelcomeMessageFlowsByUsername } from "@/lib/meta/organicMediaGraph";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { asDossier } from "@/lib/supabase/workspace";

type Ctx = { params: Promise<{ clientId: string }> };

const USER_TOKEN_FLAVOR_MESSAGE =
  "Las plantillas de Conversaciones usan Meta Graph con System User Token. En este workspace el token es personal y solo sirve para Meta Ads (solo lectura).";

/**
 * Endpoint solo lectura: lista las plantillas guardadas de Conversaciones
 * (`/{page_id}/welcome_message_flows`) para la Página vinculada al cliente.
 * `fanger` (token personal solo para Ads) no llama Meta Graph: responde 403.
 */
export async function GET(_request: NextRequest, ctx: Ctx) {
  const { clientId } = await ctx.params;
  try {
    const { supabase, flavor } = await metaFlavorMemberSession();
    const db = getSupabaseAdminClient();
    ensure(db, "Falta configurar Supabase en el servidor.", 503);

    // Cortamos antes de tocar credenciales o Meta Graph.
    if (!organicUsesMetaGraph(flavor)) {
      return NextResponse.json(
        {
          ok: false,
          error: USER_TOKEN_FLAVOR_MESSAGE,
          needsSystemUserToken: true,
        },
        { status: 403 },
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

    const cred = await loadMetaCredentialState(db, flavor);
    ensure(cred.tokens.length > 0, "No hay token Meta configurado para este flavor.", 503);

    const result = await fetchPageWelcomeMessageFlowsByUsername(cred.tokens[0], profile.username);
    return NextResponse.json({
      ok: true,
      username: profile.username,
      ...result,
    });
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
      { ok: false, error: e instanceof Error ? e.message : "Error consultando plantillas" },
      { status: 500 },
    );
  }
}
