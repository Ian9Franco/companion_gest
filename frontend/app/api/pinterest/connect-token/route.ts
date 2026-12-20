import { NextRequest, NextResponse } from "next/server";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import {
  fetchPinterestUserAccount,
  getPinterestConfig,
} from "@/lib/pinterest/client";
import {
  hasPinterestEncryptionKey,
  sealPinterestSecret,
} from "@/lib/pinterest/crypto";
import { aadForConnection } from "@/lib/pinterest/sync";

/**
 * Permite conectar o rotar un token de Pinterest ("Producción limitada") desde
 * la propia interfaz o desde PINTEREST_ACCESS_TOKEN en el servidor.
 * - Valida el token contra /v5/user_account antes de guardarlo.
 * - Siempre lo cifra con AES-256-GCM; nunca lo devuelve al navegador.
 */
export async function POST(request: NextRequest) {
  if (!hasPinterestEncryptionKey()) {
    return NextResponse.json(
      { ok: false, error: "Falta PINTEREST_TOKEN_ENCRYPTION_KEY (32 bytes base64) en el servidor." },
      { status: 503 },
    );
  }

  const body = (await request.json().catch(() => ({}))) as { token?: string };
  const inputToken = typeof body.token === "string" ? body.token.trim() : "";
  const cfg = getPinterestConfig();
  const token = inputToken || cfg.manualAccessToken;

  if (!token || token.length < 16) {
    return NextResponse.json(
      { ok: false, error: "Pegá un token de acceso válido de Pinterest (Producción limitada)." },
      { status: 400 },
    );
  }

  try {
    const { db, uid, flavor } = await metaFlavorMemberSession();
    const account = await fetchPinterestUserAccount(token);
    const aad = aadForConnection(uid, flavor);
    const nowIso = new Date().toISOString();

    const { error } = await db.from("pinterest_connections").upsert(
      {
        user_id: uid,
        flavor_id: flavor,
        pinterest_user_id: account.id ?? null,
        pinterest_username: account.username,
        pinterest_avatar_url: account.profileImage ?? null,
        access_token_encrypted: sealPinterestSecret(token, aad),
        refresh_token_encrypted: null,
        token_expires_at: null,
        scopes: "manual:limited_prod",
        status: "active",
        last_error: null,
        updated_at: nowIso,
      },
      { onConflict: "flavor_id,user_id" },
    );

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, username: account.username });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    }
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "Error validando el token de Pinterest." },
      { status: 502 },
    );
  }
}
