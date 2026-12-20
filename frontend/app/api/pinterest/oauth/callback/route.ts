import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  exchangePinterestCode,
  fetchPinterestUserAccount,
  getPinterestConfig,
} from "@/lib/pinterest/client";
import { sealPinterestSecret, unsealPinterestSecret } from "@/lib/pinterest/crypto";
import { aadForConnection } from "@/lib/pinterest/sync";

const STATE_COOKIE = "companion_pin_oauth_state";

type StatePayload = {
  nonce: string;
  uid: string;
  flavor: string;
  exp: number;
};

/**
 * Callback OAuth 2.0 de Pinterest.
 * Valida state cifrado, intercambia authorization code por tokens, los cifra
 * con AES-256-GCM y vincula la cuenta al usuario y flavor actual.
 */
export async function GET(request: NextRequest) {
  const cfg = getPinterestConfig();
  if (!cfg.configured) {
    return NextResponse.json({ ok: false, error: "Pinterest no configurado." }, { status: 503 });
  }

  const code = request.nextUrl.searchParams.get("code")?.trim();
  const stateParam = request.nextUrl.searchParams.get("state")?.trim();
  const sealedCookie = request.cookies.get(STATE_COOKIE)?.value;

  const redirectToResources = (status: string) => {
    const dest = new URL("/resources", cfg.appUrl);
    dest.searchParams.set("pinterest", status);
    const res = NextResponse.redirect(dest, { status: 303 });
    res.cookies.set(STATE_COOKIE, "", { path: "/api/pinterest/oauth", maxAge: 0 });
    return res;
  };

  if (!code || !stateParam || !sealedCookie) {
    return redirectToResources("cancelled");
  }

  let state: StatePayload;
  try {
    state = JSON.parse(unsealPinterestSecret(sealedCookie, "oauth-state")) as StatePayload;
  } catch {
    return redirectToResources("invalid_state");
  }

  if (state.exp < Date.now() || state.nonce !== stateParam) {
    return redirectToResources("expired_state");
  }

  try {
    const tokens = await exchangePinterestCode(code);
    if (!tokens.access_token) {
      return redirectToResources("token_error");
    }

    const account = await fetchPinterestUserAccount(tokens.access_token).catch(() => ({
      id: undefined,
      username: "",
      profileImage: undefined,
    }));

    const db = getSupabaseAdminClient();
    if (!db) return redirectToResources("server_error");

    const aad = aadForConnection(state.uid, state.flavor);
    const nowMs = Date.now();
    const expiresAt = tokens.expires_in
      ? new Date(nowMs + tokens.expires_in * 1000).toISOString()
      : null;

    const { error } = await db.from("pinterest_connections").upsert(
      {
        user_id: state.uid,
        flavor_id: state.flavor,
        pinterest_user_id: account.id ?? null,
        pinterest_username: account.username,
        pinterest_avatar_url: account.profileImage ?? null,
        access_token_encrypted: sealPinterestSecret(tokens.access_token, aad),
        refresh_token_encrypted: tokens.refresh_token
          ? sealPinterestSecret(tokens.refresh_token, aad)
          : null,
        token_expires_at: expiresAt,
        scopes: tokens.scope ?? "",
        status: "active",
        last_error: null,
        updated_at: new Date(nowMs).toISOString(),
      },
      { onConflict: "flavor_id,user_id" },
    );

    if (error) return redirectToResources("db_error");
    return redirectToResources("connected");
  } catch {
    return redirectToResources("token_error");
  }
}
