import { NextResponse } from "next/server";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import { getPinterestConfig } from "@/lib/pinterest/client";
import { hasPinterestEncryptionKey } from "@/lib/pinterest/crypto";

/** Lista conexiones del flavor activo SIN exponer jamás tokens ni secretos. */
export async function GET() {
  const cfg = getPinterestConfig();
  try {
    const { db, uid, flavor } = await metaFlavorMemberSession();
    const { data: rows, error } = await db
      .from("pinterest_connections")
      .select(
        "id, user_id, pinterest_username, pinterest_avatar_url, scopes, status, last_synced_at, last_error, created_at",
      )
      .eq("flavor_id", flavor)
      .neq("status", "disconnected")
      .order("created_at", { ascending: true });

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    const userIds = Array.from(new Set((rows ?? []).map((r) => String(r.user_id))));
    const profileMap = new Map<string, { name: string; avatarUrl?: string }>();
    if (userIds.length > 0) {
      const { data: profiles } = await db
        .from("profiles")
        .select("id, display_name, username, avatar_url")
        .in("id", userIds);
      for (const p of profiles ?? []) {
        profileMap.set(String(p.id), {
          name: String(p.display_name || p.username || "Integrante"),
          avatarUrl: p.avatar_url ? String(p.avatar_url) : undefined,
        });
      }
    }

    const connections = (rows ?? []).map((r) => {
      const member = profileMap.get(String(r.user_id));
      return {
        id: String(r.id),
        userId: String(r.user_id),
        isMine: String(r.user_id) === uid,
        memberName: member?.name ?? "Integrante",
        memberAvatarUrl: member?.avatarUrl,
        pinterestUsername: String(r.pinterest_username ?? ""),
        pinterestAvatarUrl: r.pinterest_avatar_url ? String(r.pinterest_avatar_url) : undefined,
        scopes: String(r.scopes ?? ""),
        status: String(r.status ?? "active"),
        lastSyncedAt: r.last_synced_at ? String(r.last_synced_at) : null,
        lastError: r.last_error ? String(r.last_error) : null,
      };
    });

    return NextResponse.json({
      ok: true,
      configured: cfg.configured,
      manualTokenAvailable: Boolean(cfg.manualAccessToken),
      hasEncryptionKey: hasPinterestEncryptionKey(),
      missingEnv: cfg.missing,
      connections,
      myConnection: connections.find((c) => c.isMine) ?? null,
    });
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

/**
 * Desconecta la cuenta de Pinterest del usuario actual en el flavor activo.
 * Elimina la conexión (tokens cifrados) y, por cascada, sus tableros y Pines sincronizados.
 */
export async function DELETE() {
  try {
    const { db, uid, flavor } = await metaFlavorMemberSession();
    const { error } = await db
      .from("pinterest_connections")
      .delete()
      .eq("flavor_id", flavor)
      .eq("user_id", uid);

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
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
