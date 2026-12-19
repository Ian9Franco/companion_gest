import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import { getTiendanubeConfig, sealTiendanubeSecret } from "@/lib/tiendanube/client";

const STATE_COOKIE = "companion_tn_oauth_state";

/**
 * G2: Inicia el flujo OAuth de Tiendanube (solo is_flavor_admin del flavor activo).
 * Emite una cookie HttpOnly firmada/cifrada con clientId + flavor + uid + nonce.
 */
export async function GET(request: NextRequest) {
  const config = getTiendanubeConfig();
  if (!config.configured) {
    return NextResponse.json(
      { error: "Faltan TIENDANUBE_APP_ID, TIENDANUBE_APP_SECRET o clave de cifrado." },
      { status: 503 },
    );
  }

  const clientId = request.nextUrl.searchParams.get("clientId")?.trim();
  if (!clientId) {
    return NextResponse.json({ error: "Falta clientId." }, { status: 400 });
  }

  try {
    const { db, flavor, uid, supabase } = await metaFlavorMemberSession();
    const { data: isFlavorAdmin } = await supabase.rpc("is_flavor_admin", {
      p_flavor: flavor,
    });
    if (!isFlavorAdmin) {
      return NextResponse.json(
        { error: "Solo administradores pueden conectar Tiendanube." },
        { status: 403 },
      );
    }

    const { data: client } = await db
      .from("clients")
      .select("id")
      .eq("id", clientId)
      .eq("flavor_id", flavor)
      .is("deleted_at", null)
      .maybeSingle();

    if (!client) {
      return NextResponse.json({ error: "Cliente no encontrado en este flavor." }, { status: 404 });
    }

    const nonce = randomBytes(24).toString("base64url");
    const statePayload = JSON.stringify({
      nonce,
      clientId,
      flavor,
      uid,
      exp: Date.now() + 10 * 60_000,
    });
    const sealed = sealTiendanubeSecret(statePayload, "tiendanube:oauth-state");

    const authUrl = new URL(
      `https://www.tiendanube.com/apps/${encodeURIComponent(config.appId)}/authorize`,
    );
    authUrl.searchParams.set("state", nonce);

    const res = NextResponse.redirect(authUrl, { status: 302 });
    res.cookies.set(STATE_COOKIE, sealed, {
      httpOnly: true,
      sameSite: "lax",
      secure: config.appUrl.startsWith("https:"),
      path: "/api/tiendanube/oauth",
      maxAge: 600,
    });
    return res;
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "No autorizado." },
      { status: 401 },
    );
  }
}
