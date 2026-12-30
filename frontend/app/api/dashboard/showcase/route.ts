import { NextResponse } from "next/server";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import { mapCacheRow } from "@/lib/apify/instagramOrganicCache";
import type { ApifyInstagramStoryItem } from "@/lib/apify/instagramOrganic";
import type { OrganicMediaItem } from "@/lib/meta/organicMediaGraph";
import { isSupabaseSchemaCacheMiss } from "@/lib/meta/supabaseSchema";
import {
  AR_TIMEZONE,
  buildShowcaseItemsFromCacheRows,
  getArgentinaDateKey,
  type ShowcaseCacheRowInput,
} from "@/lib/dashboard/showcaseData";

function mapCompetitorStories(raw: unknown): ApifyInstagramStoryItem[] {
  if (!Array.isArray(raw)) return [];
  const out: ApifyInstagramStoryItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const s = item as Record<string, unknown>;
    const id = String(s.id ?? "").trim();
    if (!id) continue;
    out.push({
      id,
      media_type: "STORY",
      permalink: s.permalink ? String(s.permalink) : undefined,
      thumbnail_url: s.thumbnail_url ? String(s.thumbnail_url) : undefined,
      media_url: s.media_url ? String(s.media_url) : undefined,
      timestamp: s.timestamp ? String(s.timestamp) : undefined,
      caption: s.caption ? String(s.caption) : undefined,
    });
  }
  return out;
}

/**
 * Devuelve piezas publicadas reales (stories + posts) desde `client_instagram_organic_cache`
 * y también desde competencia (`client_competitors` + `competitor_posts`) para el flavor activo.
 * Calcula "hoy" en horario de Argentina y filtra URLs vencidas (`oe`).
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

    // Sumar feed y stories de competencia (solo lectura de caché en Supabase)
    let competitorRows: Record<string, unknown>[] = [];
    const withStories = await db
      .from("client_competitors")
      .select("id, client_id, instagram_username, display_name, last_synced_at, stories")
      .eq("flavor_id", flavor)
      .eq("active", true);

    if (withStories.error && isSupabaseSchemaCacheMiss(withStories.error)) {
      const legacy = await db
        .from("client_competitors")
        .select("id, client_id, instagram_username, display_name, last_synced_at")
        .eq("flavor_id", flavor)
        .eq("active", true);
      competitorRows = (legacy.data ?? []) as Record<string, unknown>[];
    } else if (!withStories.error) {
      competitorRows = (withStories.data ?? []) as Record<string, unknown>[];
    }

    const validCompetitors = competitorRows.filter((row) => {
      const parent = clientMap.get(String(row.client_id ?? ""));
      return Boolean(parent && !parent.archived);
    });

    if (validCompetitors.length > 0) {
      const compIds = validCompetitors.map((r) => String(r.id));
      const { data: compPosts } = await db
        .from("competitor_posts")
        .select(
          "competitor_id, platform_post_id, media_type, permalink, thumbnail_url, media_url, caption, published_at, likes_count, comments_count, raw_metadata, fetched_at",
        )
        .in("competitor_id", compIds)
        .order("published_at", { ascending: false, nullsFirst: false })
        .order("fetched_at", { ascending: false })
        .limit(compIds.length * 6);

      const postsByComp = new Map<string, OrganicMediaItem[]>();
      for (const p of compPosts ?? []) {
        const compId = String(p.competitor_id);
        const list = postsByComp.get(compId) ?? [];
        if (list.length >= 4) continue;
        const rawMeta =
          p.raw_metadata && typeof p.raw_metadata === "object"
            ? (p.raw_metadata as Record<string, unknown>)
            : null;
        const mediaUrls = Array.isArray(rawMeta?.media_urls)
          ? rawMeta.media_urls.filter((u): u is string => typeof u === "string" && u.trim() !== "")
          : undefined;
        list.push({
          id: String(p.platform_post_id),
          media_type: p.media_type ? String(p.media_type) : "POST",
          permalink: p.permalink ? String(p.permalink) : undefined,
          thumbnail_url: p.thumbnail_url ? String(p.thumbnail_url) : undefined,
          media_url: p.media_url ? String(p.media_url) : undefined,
          media_urls: mediaUrls && mediaUrls.length > 1 ? mediaUrls : undefined,
          caption: p.caption ? String(p.caption) : undefined,
          timestamp: p.published_at ? String(p.published_at) : undefined,
          like_count: p.likes_count != null ? Number(p.likes_count) : undefined,
          comments_count: p.comments_count != null ? Number(p.comments_count) : undefined,
        });
        postsByComp.set(compId, list);
      }

      for (const comp of validCompetitors) {
        const compId = String(comp.id);
        const parentClientId = String(comp.client_id);
        const username = String(comp.instagram_username ?? "").trim();
        const label = username ? `@${username}` : String(comp.display_name ?? "Competencia");
        inputs.push({
          client_id: `comp-${compId}`,
          client_name: label,
          client_palette: "violet",
          href_override: `/clients/${encodeURIComponent(parentClientId)}`,
          posts: postsByComp.get(compId) ?? [],
          stories: mapCompetitorStories(comp.stories),
          last_synced_at: comp.last_synced_at ? String(comp.last_synced_at) : null,
        });
      }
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
