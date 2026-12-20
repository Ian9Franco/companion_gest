import type { getSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  fetchPinterestBoardPinsPage,
  fetchPinterestBoardsPage,
  PinterestApiError,
  refreshPinterestToken,
} from "@/lib/pinterest/client";
import { sealPinterestSecret, unsealPinterestSecret } from "@/lib/pinterest/crypto";

type AdminDb = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

export type PinterestConnectionRow = {
  id: string;
  user_id: string;
  flavor_id: string;
  pinterest_user_id: string | null;
  pinterest_username: string;
  pinterest_avatar_url: string | null;
  access_token_encrypted: string;
  refresh_token_encrypted: string | null;
  token_expires_at: string | null;
  scopes: string;
  status: string;
  last_synced_at: string | null;
  last_error: string | null;
};

export type SyncPinterestSummary = {
  ok: boolean;
  boardsSynced: number;
  pinsNew: number;
  pinsUpdated: number;
  error?: string;
};

const REFRESH_BUFFER_MS = 5 * 60_000;
const MAX_BOARDS_PER_SYNC = 15;
const MAX_PIN_PAGES_PER_BOARD = 2;
const PINS_PAGE_SIZE = 25;

function aadForConnection(userId: string, flavorId: string): string {
  return `conn:${userId}:${flavorId}`;
}

export async function getValidPinterestAccessToken(
  db: AdminDb,
  conn: PinterestConnectionRow,
): Promise<string> {
  const aad = aadForConnection(conn.user_id, conn.flavor_id);
  const expiresAtMs = conn.token_expires_at ? new Date(conn.token_expires_at).getTime() : null;
  const needsRefresh =
    expiresAtMs !== null && Number.isFinite(expiresAtMs) && expiresAtMs - Date.now() < REFRESH_BUFFER_MS;

  if (!needsRefresh) {
    return unsealPinterestSecret(conn.access_token_encrypted, aad);
  }

  if (!conn.refresh_token_encrypted) {
    await db
      .from("pinterest_connections")
      .update({
        status: "expired",
        last_error: "El token expiró y no hay refresh_token disponible. Reconectá Pinterest.",
        updated_at: new Date().toISOString(),
      })
      .eq("id", conn.id);
    throw new PinterestApiError("Tu sesión de Pinterest expiró. Volvé a conectar tu cuenta.", 401);
  }

  const refreshToken = unsealPinterestSecret(conn.refresh_token_encrypted, aad);
  const renewed = await refreshPinterestToken(refreshToken);
  const now = Date.now();
  const nextExpires = renewed.expires_in
    ? new Date(now + renewed.expires_in * 1000).toISOString()
    : null;

  await db
    .from("pinterest_connections")
    .update({
      access_token_encrypted: sealPinterestSecret(renewed.access_token, aad),
      refresh_token_encrypted: renewed.refresh_token
        ? sealPinterestSecret(renewed.refresh_token, aad)
        : conn.refresh_token_encrypted,
      token_expires_at: nextExpires,
      status: "active",
      last_error: null,
      updated_at: new Date(now).toISOString(),
    })
    .eq("id", conn.id);

  return renewed.access_token;
}

/**
 * Sincronización manual/programada de tableros y Pines de una conexión Pinterest.
 * - Acotada por llamada (máx 15 tableros, máx 2 páginas por tablero) para cuidar la cuota Trial (1.000 req/día).
 * - Deduplica por `(connection_id, pinterest_pin_id)` y `(connection_id, pinterest_board_id)`.
 * - Persiste `next_bookmark` por tablero.
 */
export async function syncPinterestConnection(
  db: AdminDb,
  conn: PinterestConnectionRow,
): Promise<SyncPinterestSummary> {
  const nowIso = new Date().toISOString();
  try {
    const accessToken = await getValidPinterestAccessToken(db, conn);

    // 1. Traer tableros (paginado, acotado)
    const allBoards: Awaited<ReturnType<typeof fetchPinterestBoardsPage>>["items"] = [];
    let boardBookmark: string | undefined;
    while (allBoards.length < MAX_BOARDS_PER_SYNC) {
      const page = await fetchPinterestBoardsPage(accessToken, {
        pageSize: Math.min(25, MAX_BOARDS_PER_SYNC - allBoards.length),
        bookmark: boardBookmark,
      });
      allBoards.push(...page.items);
      if (!page.bookmark || page.items.length === 0) break;
      boardBookmark = page.bookmark;
    }

    let boardsSynced = 0;
    let pinsNew = 0;
    let pinsUpdated = 0;

    for (const board of allBoards.slice(0, MAX_BOARDS_PER_SYNC)) {
      const { data: upsertedBoard, error: boardErr } = await db
        .from("pinterest_boards")
        .upsert(
          {
            connection_id: conn.id,
            flavor_id: conn.flavor_id,
            pinterest_board_id: board.pinterestBoardId,
            name: board.name,
            description: board.description ?? null,
            cover_image_url: board.coverImageUrl ?? null,
            board_url: board.boardUrl ?? null,
            owner_username: board.ownerUsername ?? null,
            pin_count: board.pinCount ?? null,
            synced_at: nowIso,
          },
          { onConflict: "connection_id,pinterest_board_id" },
        )
        .select("id, pinterest_board_id")
        .single();

      if (boardErr || !upsertedBoard) {
        continue;
      }
      boardsSynced += 1;

      // 2. Traer Pines del tablero con cursor bookmark (acotado)
      let pinBookmark: string | undefined;
      let pagesFetched = 0;
      while (pagesFetched < MAX_PIN_PAGES_PER_BOARD) {
        const page = await fetchPinterestBoardPinsPage(accessToken, board.pinterestBoardId, {
          pageSize: PINS_PAGE_SIZE,
          bookmark: pinBookmark,
        });
        pagesFetched += 1;

        if (page.items.length > 0) {
          const ids = page.items.map((p) => p.pinterestPinId);
          const { data: existingRows } = await db
            .from("pinterest_pins")
            .select("pinterest_pin_id")
            .eq("connection_id", conn.id)
            .in("pinterest_pin_id", ids);

          const existingSet = new Set(
            (existingRows ?? []).map((r) => String(r.pinterest_pin_id)),
          );
          const newCount = ids.filter((id) => !existingSet.has(id)).length;
          pinsNew += newCount;
          pinsUpdated += ids.length - newCount;

          const pinRows = page.items.map((p) => ({
            pinterest_pin_id: p.pinterestPinId,
            board_id: upsertedBoard.id,
            connection_id: conn.id,
            flavor_id: conn.flavor_id,
            title: p.title ?? null,
            description: p.description ?? null,
            image_url: p.imageUrl ?? null,
            destination_url: p.destinationUrl ?? null,
            pinterest_url: p.pinterestUrl ?? null,
            media_type: p.mediaType ?? "image",
            pin_created_at: p.pinCreatedAt ?? null,
            synced_at: nowIso,
          }));

          await db
            .from("pinterest_pins")
            .upsert(pinRows, { onConflict: "connection_id,pinterest_pin_id" });
        }

        pinBookmark = page.bookmark ?? undefined;
        if (!pinBookmark || page.items.length === 0) break;
      }

      await db
        .from("pinterest_boards")
        .update({ next_bookmark: pinBookmark ?? null, synced_at: nowIso })
        .eq("id", upsertedBoard.id);
    }

    await db
      .from("pinterest_connections")
      .update({
        status: "active",
        last_synced_at: nowIso,
        last_error: null,
        updated_at: nowIso,
      })
      .eq("id", conn.id);

    return {
      ok: true,
      boardsSynced,
      pinsNew,
      pinsUpdated,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const isAuth = err instanceof PinterestApiError && err.status === 401;
    await db
      .from("pinterest_connections")
      .update({
        status: isAuth ? "expired" : "error",
        last_error: message.slice(0, 500),
        updated_at: nowIso,
      })
      .eq("id", conn.id);

    return {
      ok: false,
      boardsSynced: 0,
      pinsNew: 0,
      pinsUpdated: 0,
      error: message,
    };
  }
}

export { aadForConnection };
