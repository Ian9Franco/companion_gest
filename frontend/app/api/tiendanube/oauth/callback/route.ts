import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  getTiendanubeConfig,
  sealTiendanubeSecret,
  unsealTiendanubeSecret,
} from "@/lib/tiendanube/client";

const STATE_COOKIE = "companion_tn_oauth_state";

type StatePayload = {
  nonce: string;
  clientId: string;
  flavor: string;
  uid: string;
  exp: number;
};

/**
 * G2: Callback OAuth de Tiendanube. Valida state cifrado, intercambia code por
 * access_token y guarda el vínculo cifrado en `client_store_links`.
 */
export async function GET(request: NextRequest) {
  const config = getTiendanubeConfig();
  if (!config.configured) {
    return NextResponse.json({ error: "Tiendanube no configurado." }, { status: 503 });
  }

  const code = request.nextUrl.searchParams.get("code")?.trim();
  const stateParam = request.nextUrl.searchParams.get("state")?.trim();
  const sealedCookie = request.cookies.get(STATE_COOKIE)?.value;

  const failRedirect = (reason: string, clientId?: string) => {
    const dest = new URL(
      clientId ? `/clients/${encodeURIComponent(clientId)}?tab=web` : "/clients",
      config.appUrl,
    );
    dest.searchParams.set("tiendanube", reason);
    const res = NextResponse.redirect(dest, { status: 303 });
    res.cookies.set(STATE_COOKIE, "", { path: "/api/tiendanube/oauth", maxAge: 0 });
    return res;
  };

  if (!code || !stateParam || !sealedCookie) {
    return failRedirect("cancelled");
  }

  let state: StatePayload;
  try {
    state = JSON.parse(unsealTiendanubeSecret(sealedCookie, "tiendanube:oauth-state")) as StatePayload;
  } catch {
    return failRedirect("invalid_state");
  }

  if (state.exp < Date.now() || state.nonce !== stateParam) {
    return failRedirect("expired_state", state.clientId);
  }

  try {
    const tokenRes = await fetch("https://www.tiendanube.com/apps/authorize/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": config.userAgent,
      },
      body: JSON.stringify({
        client_id: config.appId,
        client_secret: config.appSecret,
        grant_type: "authorization_code",
        code,
      }),
      cache: "no-store",
    });

    if (!tokenRes.ok) {
      return failRedirect("token_error", state.clientId);
    }

    const tokenData = (await tokenRes.json()) as {
      access_token?: string;
      scope?: string;
      user_id?: string | number;
    };

    const accessToken = String(tokenData.access_token ?? "").trim();
    const storeId = String(tokenData.user_id ?? "").trim();
    if (!accessToken || !storeId) {
      return failRedirect("token_error", state.clientId);
    }

    const db = getSupabaseAdminClient();
    if (!db) return failRedirect("server_error", state.clientId);

    const aad = `tiendanube:${state.clientId}:${state.flavor}`;
    const encryptedAccessToken = sealTiendanubeSecret(accessToken, aad);
    const nowIso = new Date().toISOString();

    const { error } = await db.from("client_store_links").upsert(
      {
        client_id: state.clientId,
        flavor_id: state.flavor,
        source: "tiendanube",
        store_id: storeId,
        encrypted_access_token: encryptedAccessToken,
        scopes: String(tokenData.scope ?? ""),
        connected_at: nowIso,
        last_error: null,
        updated_at: nowIso,
      },
      { onConflict: "client_id,source" },
    );

    if (error) return failRedirect("db_error", state.clientId);

    const dest = new URL(`/clients/${encodeURIComponent(state.clientId)}?tab=web`, config.appUrl);
    dest.searchParams.set("tiendanube", "connected");
    const res = NextResponse.redirect(dest, { status: 303 });
    res.cookies.set(STATE_COOKIE, "", { path: "/api/tiendanube/oauth", maxAge: 0 });
    return res;
  } catch {
    return failRedirect("token_error", state.clientId);
  }
}
