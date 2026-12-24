import { NextResponse } from "next/server";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import { mapCacheRow } from "@/lib/apify/instagramOrganicCache";
import {
  AR_TIMEZONE,
  buildShowcaseItemsFromCacheRows,
  getArgentinaDateKey,
  type ShowcaseCacheRowInput,
} from "@/lib/dashboard/showcaseData";

/**
 * Devuelve piezas publicadas reales (stories + posts) desde `client_instagram_organic_cache`
 * para el flavor activo. Calcula "hoy" en horario de Argentina y filtra URLs vencidas (`oe`).
 */
export async function GET() {
  try {
    const { db, flavor } = await metaFlavorMemberSession();

    const [{ data: cacheRows, error: cacheError }, { data: clients, error: clientsError }] =
      await Promise.all([
        db
          .from("client_instagram_organic_cache")
          .select("client_id, flavor_id, instagram_username, posts, stories, last_synced_at, updated_at")
          .eq("flavor_id", flavor),
        db
          .from("clients")
          .select("id, name, palette, archived_at")
          .eq("flavor_id", flavor),
      ]);

    if (cacheError) throw cacheError;
    if (clientsError) throw clientsError;

    const clientMap = new Map<string, { name: string; palette: string | null; archived: boolean }>();
    for (const c of clients ?? []) {
      clientMap.set(String(c.id), {
        name: String(c.name ?? "Cliente"),
        palette: c.palette != null ? String(c.palette) : null,
        archived: Boolean(c.archived_at),
      });
    }

    const inputs: ShowcaseCacheRowInput[] = [];
    for (const raw of cacheRows ?? []) {
      const mapped = mapCacheRow(raw as Record<string, unknown>);
      const client = clientMap.get(mapped.client_id);
      if (!client || client.archived) continue;

      inputs.push({
        client_id: mapped.client_id,
        client_name: client.name,
        client_palette: client.palette,
        posts: mapped.posts,
        stories: mapped.stories,
        last_synced_at: mapped.last_synced_at,
      });
    }

    const now = new Date();
    const { items, expiredSkipped } = buildShowcaseItemsFromCacheRows(inputs, now);

    return NextResponse.json(
      {
        items,
        timezone: AR_TIMEZONE,
        todayKey: getArgentinaDateKey(now),
        totalCachedClients: inputs.length,
        expiredSkipped,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    const msg = e instanceof Error ? e.message : "Error cargando publicaciones recientes";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
