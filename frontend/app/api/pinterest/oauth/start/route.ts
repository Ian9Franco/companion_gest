import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import {
  getPinterestConfig,
  PINTEREST_AUTH_URL,
  PINTEREST_READ_SCOPES,
} from "@/lib/pinterest/client";
import { sealPinterestSecret } from "@/lib/pinterest/crypto";

const STATE_COOKIE = "companion_pin_oauth_state";

/**
 * Inicia el flujo OAuth 2.0 de Pinterest (solo lectura: user_accounts:read, boards:read, pins:read).
 * Cada integrante puede conectar su propia cuenta dentro del flavor activo.
 */
export async function GET() {
  const cfg = getPinterestConfig();
  if (!cfg.configured) {
    return NextResponse.json(
      { ok: false, error: `Faltan variables de Pinterest: ${cfg.missing.join(", ")}` },
      { status: 503 },
    );
  }

  try {
    const { uid, flavor } = await metaFlavorMemberSession();
    const nonce = randomBytes(24).toString("base64url");
    const statePayload = JSON.stringify({
      nonce,
      uid,
      flavor,
      exp: Date.now() + 10 * 60_000,
    });
    const sealed = sealPinterestSecret(statePayload, "oauth-state");

    const authUrl = new URL(PINTEREST_AUTH_URL);
    authUrl.searchParams.set("client_id", cfg.clientId);
    authUrl.searchParams.set("redirect_uri", cfg.redirectUri);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("scope", PINTEREST_READ_SCOPES.join(","));
    authUrl.searchParams.set("state", nonce);

    const res = NextResponse.redirect(authUrl, { status: 302 });
    res.cookies.set(STATE_COOKIE, sealed, {
      httpOnly: true,
      sameSite: "lax",
      secure: cfg.appUrl.startsWith("https:"),
      path: "/api/pinterest/oauth",
      maxAge: 600,
    });
    return res;
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "No autorizado." },
      { status: 401 },
    );
  }
}
