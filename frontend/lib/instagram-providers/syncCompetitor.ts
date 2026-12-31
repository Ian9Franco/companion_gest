import type { InstagramProviderManager } from "@/lib/instagram-providers/manager";
import {
  normalizeHandle,
  type ExtractionAttempt,
  type InstagramProviderName,
  type NormalizedInstagramPost,
} from "@/lib/instagram-providers/types";
import {
  fetchLimitForFeedMode,
  selectFeedAndReels,
  type InstagramFeedMode,
} from "@/lib/instagram/feedMode";
import {
  persistCompetitorMediaBatch,
  type ExistingMediaUrls,
} from "@/lib/instagram/persistThumbnail";
import type { getSupabaseAdminClient } from "@/lib/supabase/admin";

type AdminDb = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

export type CompetitorTarget = {
  competitorId: string;
  clientId: string;
  flavorId: string;
  instagramUsername: string;
};

export type SyncCompetitorResult = {
  ok: boolean;
  competitorId: string;
  username: string;
  provider?: InstagramProviderName;
  itemsReturned: number;
  itemsNew: number;
  alertTriggered: boolean;
  attempts?: ExtractionAttempt[];
  error?: string;
};

/**
 * Extrae publicaciones de un competidor usando el Provider Manager,
 * deduplica por `platform_post_id` y actualiza métricas + metadata en Supabase.
 */
export async function syncCompetitorPosts(
  db: AdminDb,
  manager: InstagramProviderManager,
  target: CompetitorTarget,
  options: { limit?: number; mode?: InstagramFeedMode } = {},
): Promise<SyncCompetitorResult> {
  const handle = normalizeHandle(target.instagramUsername);
  const perBucketLimit = Math.min(12, Math.max(1, options.limit ?? 5));
  const mode: InstagramFeedMode = options.mode ?? "feed";
  const fetchLimit = fetchLimitForFeedMode(mode, perBucketLimit);
  const now = new Date().toISOString();

  try {
    const outcome = await manager.getPosts(handle, { limit: fetchLimit }, {
      flavorId: target.flavorId,
      clientId: target.clientId,
      competitorId: target.competitorId,
    });

    const posts = selectFeedAndReels(
      deduplicatePostsById(outcome.data),
      mode,
      perBucketLimit,
    );
    const postIds = posts.map((p) => p.platformPostId);

    const existingIds = new Set<string>();
    const existingMediaMap = new Map<string, ExistingMediaUrls>();
    if (postIds.length > 0) {
      const { data: existingRows } = await db
        .from("competitor_posts")
        .select("platform_post_id, thumbnail_url, media_url, raw_metadata")
        .eq("competitor_id", target.competitorId)
        .in("platform_post_id", postIds);

      for (const row of existingRows ?? []) {
        const pid = row.platform_post_id ? String(row.platform_post_id) : "";
        if (!pid) continue;
        existingIds.add(pid);
        const rawMeta =
          row.raw_metadata && typeof row.raw_metadata === "object"
            ? (row.raw_metadata as Record<string, unknown>)
            : null;
        const slides = Array.isArray(rawMeta?.media_urls)
          ? rawMeta.media_urls.filter((u): u is string => typeof u === "string")
          : undefined;
        existingMediaMap.set(pid, {
          thumbnail: typeof row.thumbnail_url === "string" ? row.thumbnail_url : undefined,
          media: typeof row.media_url === "string" ? row.media_url : undefined,
          slides,
        });
      }
    }

    const newCount = posts.filter((p) => !existingIds.has(p.platformPostId)).length;

    let persistedPosts = posts;
    if (posts.length > 0) {
      try {
        persistedPosts = await persistCompetitorMediaBatch(db, {
          flavorId: target.flavorId,
          competitorId: target.competitorId,
          posts,
          existingPosts: existingMediaMap,
        });
      } catch (storageErr) {
        console.warn(
          "[syncCompetitorPosts] thumbnail persistence skipped:",
          storageErr instanceof Error ? storageErr.message : String(storageErr),
        );
      }

      const upsertRows = persistedPosts.map((p) => ({
        competitor_id: target.competitorId,
        client_id: target.clientId,
        flavor_id: target.flavorId,
        platform_post_id: p.platformPostId,
        media_type: p.mediaType,
        permalink: p.permalink ?? null,
        thumbnail_url: p.thumbnailUrl ?? null,
        media_url: p.mediaUrl ?? null,
        caption: p.caption ?? null,
        published_at: p.publishedAt ?? null,
        likes_count: p.likesCount ?? null,
        comments_count: p.commentsCount ?? null,
        views_count: p.viewsCount ?? null,
        source_provider: p.sourceProvider,
        raw_metadata: {
          ...(p.rawMetadata ?? {}),
          ...(p.mediaUrls && p.mediaUrls.length > 1 ? { media_urls: p.mediaUrls } : {}),
        },
        fetched_at: now,
        updated_at: now,
      }));

      const { error: upsertError } = await db
        .from("competitor_posts")
        .upsert(upsertRows, { onConflict: "competitor_id,platform_post_id" });

      if (upsertError) {
        throw new Error(`Error guardando competitor_posts: ${upsertError.message}`);
      }
    }

    await db
      .from("client_competitors")
      .update({
        last_provider: outcome.provider,
        last_synced_at: now,
        last_error: null,
        updated_at: now,
      })
      .eq("id", target.competitorId);

    return {
      ok: true,
      competitorId: target.competitorId,
      username: handle,
      provider: outcome.provider,
      itemsReturned: outcome.itemsReturned,
      itemsNew: newCount,
      alertTriggered: outcome.alertTriggered,
      attempts: outcome.attempts,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await db
      .from("client_competitors")
      .update({
        last_error: message.slice(0, 500),
        updated_at: now,
      })
      .eq("id", target.competitorId);

    return {
      ok: false,
      competitorId: target.competitorId,
      username: handle,
      itemsReturned: 0,
      itemsNew: 0,
      alertTriggered: false,
      error: message,
    };
  }
}

export function deduplicatePostsById(
  posts: NormalizedInstagramPost[],
): NormalizedInstagramPost[] {
  const seen = new Set<string>();
  const result: NormalizedInstagramPost[] = [];
  for (const post of posts) {
    if (!post.platformPostId || seen.has(post.platformPostId)) continue;
    seen.add(post.platformPostId);
    result.push(post);
  }
  return result;
}
