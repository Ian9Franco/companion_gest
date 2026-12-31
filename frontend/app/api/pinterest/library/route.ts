import { NextRequest, NextResponse } from "next/server";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";

/**
 * Lee la biblioteca visual compartida de Pinterest del flavor activo desde Supabase.
 * No realiza llamadas externas a la API de Pinterest.
 */
export async function GET(request: NextRequest) {
  try {
    const { db, uid, flavor } = await metaFlavorMemberSession();
    const q = request.nextUrl.searchParams.get("q")?.trim().toLowerCase() || "";
    const boardId = request.nextUrl.searchParams.get("boardId")?.trim() || "";
    const memberId = request.nextUrl.searchParams.get("memberId")?.trim() || "";
    const daysRaw = Number(request.nextUrl.searchParams.get("days") ?? "");
    const favoritesOnly = request.nextUrl.searchParams.get("favorites") === "1";

    const { data: connRows } = await db
      .from("pinterest_connections")
      .select("id, user_id, pinterest_username, status")
      .eq("flavor_id", flavor)
      .neq("status", "disconnected");

    const connById = new Map<string, { userId: string; pinterestUsername: string }>();
    const userIds: string[] = [];
    for (const c of connRows ?? []) {
      connById.set(String(c.id), {
        userId: String(c.user_id),
        pinterestUsername: String(c.pinterest_username ?? ""),
      });
      userIds.push(String(c.user_id));
    }

    const profileMap = new Map<string, { name: string; avatarUrl?: string }>();
    if (userIds.length > 0) {
      const { data: profiles } = await db
        .from("profiles")
        .select("id, display_name, username, avatar_url")
        .in("id", Array.from(new Set(userIds)));
      for (const p of profiles ?? []) {
        profileMap.set(String(p.id), {
          name: String(p.display_name || p.username || "Integrante"),
          avatarUrl: p.avatar_url ? String(p.avatar_url) : undefined,
        });
      }
    }

    const { data: boardRows } = await db
      .from("pinterest_boards")
      .select("id, connection_id, pinterest_board_id, name, description, cover_image_url, board_url, owner_username, pin_count, synced_at")
      .eq("flavor_id", flavor)
      .order("name", { ascending: true });

    const boardNameById = new Map<string, string>();
    const boards = (boardRows ?? []).map((b) => {
      const conn = connById.get(String(b.connection_id));
      const member = conn ? profileMap.get(conn.userId) : undefined;
      boardNameById.set(String(b.id), String(b.name));
      return {
        id: String(b.id),
        connectionId: String(b.connection_id),
        userId: conn?.userId ?? "",
        memberName: member?.name ?? "Integrante",
        pinterestBoardId: String(b.pinterest_board_id),
        name: String(b.name),
        description: b.description ? String(b.description) : undefined,
        coverImageUrl: b.cover_image_url ? String(b.cover_image_url) : undefined,
        boardUrl: b.board_url ? String(b.board_url) : undefined,
        ownerUsername: b.owner_username ? String(b.owner_username) : undefined,
        pinCount: b.pin_count != null ? Number(b.pin_count) : undefined,
        syncedAt: b.synced_at ? String(b.synced_at) : null,
      };
    });

    const { data: favRows } = await db
      .from("pinterest_favorites")
      .select("pin_id")
      .eq("flavor_id", flavor)
      .eq("user_id", uid);
    const favSet = new Set((favRows ?? []).map((f) => String(f.pin_id)));

    let pinQuery = db
      .from("pinterest_pins")
      .select(
        "id, pinterest_pin_id, board_id, connection_id, title, description, image_url, destination_url, pinterest_url, media_type, pin_created_at, synced_at",
      )
      .eq("flavor_id", flavor)
      .order("pin_created_at", { ascending: false, nullsFirst: false })
      .order("synced_at", { ascending: false })
      .limit(200);

    if (boardId) pinQuery = pinQuery.eq("board_id", boardId);
    if (Number.isFinite(daysRaw) && daysRaw > 0) {
      const cutoff = new Date(Date.now() - daysRaw * 86_400_000).toISOString();
      pinQuery = pinQuery.gte("pin_created_at", cutoff);
    }

    const { data: pinRows, error: pinErr } = await pinQuery;
    if (pinErr) {
      return NextResponse.json({ ok: false, error: pinErr.message }, { status: 500 });
    }

    const pins = (pinRows ?? [])
      .map((p) => {
        const conn = connById.get(String(p.connection_id));
        const member = conn ? profileMap.get(conn.userId) : undefined;
        const id = String(p.id);
        return {
          id,
          pinterestPinId: String(p.pinterest_pin_id),
          boardId: p.board_id ? String(p.board_id) : null,
          boardName: p.board_id ? boardNameById.get(String(p.board_id)) ?? "" : "",
          userId: conn?.userId ?? "",
          memberName: member?.name ?? "Integrante",
          memberAvatarUrl: member?.avatarUrl,
          pinterestUsername: conn?.pinterestUsername ?? "",
          title: p.title ? String(p.title) : undefined,
          description: p.description ? String(p.description) : undefined,
          imageUrl: p.image_url ? String(p.image_url) : undefined,
          destinationUrl: p.destination_url ? String(p.destination_url) : undefined,
          pinterestUrl: p.pinterest_url ? String(p.pinterest_url) : undefined,
          mediaType: p.media_type ? String(p.media_type) : "image",
          pinCreatedAt: p.pin_created_at ? String(p.pin_created_at) : null,
          isFavorite: favSet.has(id),
        };
      })
      .filter((p) => {
        if (memberId && p.userId !== memberId) return false;
        if (favoritesOnly && !p.isFavorite) return false;
        if (q) {
          const hay = `${p.title ?? ""} ${p.description ?? ""} ${p.boardName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    return NextResponse.json({ ok: true, boards, pins });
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
