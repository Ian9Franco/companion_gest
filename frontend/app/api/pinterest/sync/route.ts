import { NextResponse } from "next/server";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import { getPinterestConfig } from "@/lib/pinterest/client";
import { hasPinterestEncryptionKey } from "@/lib/pinterest/crypto";
import {
  type PinterestConnectionRow,
  syncPinterestConnection,
} from "@/lib/pinterest/sync";

const SYNC_COOLDOWN_MS = 2 * 60_000;

/** Sincronización manual de tableros y Pines de la conexión del usuario actual. */
export async function POST() {
  if (!hasPinterestEncryptionKey()) {
    return NextResponse.json(
      { ok: false, error: "Falta PINTEREST_TOKEN_ENCRYPTION_KEY en el servidor." },
      { status: 503 },
    );
  }

  try {
    const { db, uid, flavor } = await metaFlavorMemberSession();
    const { data: conn, error } = await db
      .from("pinterest_connections")
      .select(
        "id, user_id, flavor_id, pinterest_user_id, pinterest_username, pinterest_avatar_url, access_token_encrypted, refresh_token_encrypted, token_expires_at, scopes, status, last_synced_at, last_error",
      )
      .eq("flavor_id", flavor)
      .eq("user_id", uid)
      .maybeSingle();

    if (error || !conn) {
      return NextResponse.json(
        { ok: false, error: "Primero conectá tu cuenta de Pinterest." },
        { status: 404 },
      );
    }

    const row = conn as PinterestConnectionRow;
    if (row.last_synced_at) {
      const elapsed = Date.now() - new Date(row.last_synced_at).getTime();
      if (Number.isFinite(elapsed) && elapsed < SYNC_COOLDOWN_MS) {
        const waitSec = Math.ceil((SYNC_COOLDOWN_MS - elapsed) / 1000);
        return NextResponse.json(
          { ok: false, error: `Esperá ${waitSec}s antes de volver a sincronizar para cuidar la cuota.` },
          { status: 429 },
        );
      }
    }

    const summary = await syncPinterestConnection(db, row);
    return NextResponse.json(summary, { status: summary.ok ? 200 : 502 });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    }
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "Error inesperado" },
      { status: 500 },
    );
  }
}
