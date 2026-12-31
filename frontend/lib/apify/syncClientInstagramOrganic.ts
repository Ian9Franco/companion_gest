import { randomUUID } from "node:crypto";
import { fetchInstagramOrganicViaApify, type ApifyInstagramOrganicResult } from "@/lib/apify/instagramOrganic";
import {
  isSyncInProgress,
  markInstagramOrganicSyncing,
  readInstagramOrganicCache,
  writeInstagramOrganicCache,
  type InstagramOrganicCachePayload,
  type InstagramOrganicCacheRow,
  type InstagramOrganicSyncSource,
  cacheRowToPayload,
} from "@/lib/apify/instagramOrganicCache";
import {
  createSupabaseUsageStore,
  currentPeriodMonth,
} from "@/lib/instagram-providers/quota";
import { ApifyInstagramProvider } from "@/lib/instagram-providers/providers/apify";
import {
  fetchLimitForFeedMode,
  selectFeedAndReels,
  type InstagramFeedMode,
} from "@/lib/instagram/feedMode";
import {
  persistOrganicMediaBatch,
  type ExistingMediaUrls,
} from "@/lib/instagram/persistThumbnail";
import type { getSupabaseAdminClient } from "@/lib/supabase/admin";

type AdminDb = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

async function logNewOrganicItemsToAudit(
  db: AdminDb,
  params: {
    flavorId: string;
    username: string;
    existing: InstagramOrganicCacheRow | null;
    result: ApifyInstagramOrganicResult;
  },
): Promise<void> {
  const { flavorId, username, existing, result } = params;
  // Solo registrar novedades si ya existía un sync previo (evita spam en el primer seed).
  if (!existing?.last_synced_at) return;

  const prevPostIds = new Set((existing.posts ?? []).map((p) => p.id));
  const prevStoryIds = new Set((existing.stories ?? []).map((s) => s.id));
  const newPosts = result.posts.filter((p) => p.id && !prevPostIds.has(p.id));
  const newStories = result.stories.filter((s) => s.id && !prevStoryIds.has(s.id));

  const inserts: Record<string, string>[] = [];

  for (const post of newPosts.slice(0, 5)) {
    const captionSnippet = post.caption ? post.caption.trim().slice(0, 90) : "";
    const detail =
      [captionSnippet, post.permalink].filter(Boolean).join(" · ") ||
      post.media_type ||
      "Publicación";
    inserts.push({
      id: randomUUID(),
      flavor_id: flavorId,
      actor_name: "Instagram",
      section: "clients",
      action: "Nueva publicación",
      target: `@${username}`,
      detail,
    });
  }

  if (newStories.length > 0) {
    const detail =
      newStories.length === 1
        ? newStories[0]?.permalink || "1 historia nueva detectada"
        : `${newStories.length} historias nuevas detectadas`;
    inserts.push({
      id: randomUUID(),
      flavor_id: flavorId,
      actor_name: "Instagram",
      section: "clients",
      action: newStories.length === 1 ? "Nueva historia" : "Nuevas historias",
      target: `@${username}`,
      detail,
    });
  }

  if (inserts.length === 0) return;
  try {
    await db.from("audit_log").insert(inserts);
  } catch {
    /* audit log best-effort */
  }
}

export type SyncClientInstagramOrganicInput = {
  clientId: string;
  flavorId: string;
  username: string;
  profileUrl: string;
  postsLimit?: number;
  mode?: InstagramFeedMode;
  includeStories?: boolean;
  source: InstagramOrganicSyncSource;
  force?: boolean;
  /** Permite inyectar el resultado cuando viene de un batch `directUrls`. */
  prefetchedResult?: ApifyInstagramOrganicResult;
};

/** Devuelve caché o ejecuta Apify y persiste el resultado (manual / cron). */
export async function syncClientInstagramOrganic(
  db: AdminDb,
  input: SyncClientInstagramOrganicInput,
): Promise<InstagramOrganicCachePayload & { ok: boolean }> {
  const perBucketLimit = Math.min(12, Math.max(1, input.postsLimit ?? 5));
  const mode: InstagramFeedMode = input.mode ?? "feed";
  const fetchLimit = fetchLimitForFeedMode(mode, perBucketLimit);
  const postsLimit = mode === "both" ? perBucketLimit * 2 : perBucketLimit;
  const includeStories = input.includeStories !== false;

  const existing = await readInstagramOrganicCache(db, input.clientId);

  if (!input.force && isSyncInProgress(existing)) {
    const payload = cacheRowToPayload(existing, { username: input.username, syncing: true });
    return { ...payload, ok: payload.posts.length > 0 };
  }

  await markInstagramOrganicSyncing(db, {
    clientId: input.clientId,
    flavorId: input.flavorId,
    username: input.username,
    postsLimit,
    source: input.source,
  });

  try {
    const startedAt = Date.now();
    const isIndividualApifyCall = !input.prefetchedResult;
    const rawResult =
      input.prefetchedResult ??
      (await fetchInstagramOrganicViaApify(input.profileUrl, {
        postsLimit: fetchLimit,
        includeStories,
      }));
    const filteredPosts = selectFeedAndReels(rawResult.posts, mode, perBucketLimit);
    let result: ApifyInstagramOrganicResult = {
      ...rawResult,
      posts: filteredPosts,
    };
    const durationMs = Date.now() - startedAt;

    // Persistir miniaturas en Supabase Storage para evitar vencimiento de URLs del CDN de IG.
    try {
      const existingPostsMap = new Map<string, ExistingMediaUrls>();
      for (const p of existing?.posts ?? []) {
        if (!p.id) continue;
        existingPostsMap.set(p.id, {
          thumbnail: p.thumbnail_url,
          media: p.media_url,
          slides: p.media_urls,
        });
      }
      const existingStoriesMap = new Map<string, ExistingMediaUrls>();
      for (const s of existing?.stories ?? []) {
        if (!s.id) continue;
        existingStoriesMap.set(s.id, {
          thumbnail: s.thumbnail_url,
          media: s.media_url,
        });
      }
      const persisted = await persistOrganicMediaBatch(db, {
        flavorId: input.flavorId,
        clientId: input.clientId,
        posts: result.posts,
        stories: result.stories,
        existingPosts: existingPostsMap,
        existingStories: existingStoriesMap,
      });
      result = {
        ...result,
        posts: persisted.posts,
        stories: persisted.stories,
      };
    } catch (storageErr) {
      console.warn(
        "[syncClientInstagramOrganic] thumbnail persistence skipped:",
        storageErr instanceof Error ? storageErr.message : String(storageErr),
      );
    }

    if (isIndividualApifyCall) {
      try {
        const usageStore = createSupabaseUsageStore(db);
        const apifyProvider = new ApifyInstagramProvider();
        const estPostsUsd = Number(process.env.APIFY_EST_POSTS_CALL_USD ?? 0.02);
        const callCount = includeStories ? 2 : 1;
        const estMicros = Math.round(
          (Number.isFinite(estPostsUsd) && estPostsUsd >= 0 ? estPostsUsd : 0.02) *
            callCount *
            1_000_000,
        );
        const usageState = await usageStore.getUsage("apify", {
          unitType: apifyProvider.unitType,
          quotaLimit: apifyProvider.defaultMonthlyQuota,
          periodMonth: currentPeriodMonth(),
        });
        await usageStore.recordSuccess(usageState, estMicros);
        await usageStore.logRun({
          clientId: input.clientId,
          flavorId: input.flavorId,
          instagramUsername: input.username,
          provider: "apify",
          operation: "posts",
          status: "success",
          unitsConsumed: estMicros,
          itemsReturned: result.posts.length + result.stories.length,
          durationMs,
        });
      } catch (usageErr) {
        console.warn(
          "[syncClientInstagramOrganic] usage tracking failed:",
          usageErr instanceof Error ? usageErr.message : String(usageErr),
        );
      }
    }

    await logNewOrganicItemsToAudit(db, {
      flavorId: input.flavorId,
      username: input.username,
      existing,
      result,
    });

    const syncStatus = result.posts.length > 0 ? "idle" : "error";
    const lastError =
      result.posts.length > 0 ? null : result.hints[0] ?? "Sin publicaciones en la respuesta de Apify.";

    await writeInstagramOrganicCache(db, {
      clientId: input.clientId,
      flavorId: input.flavorId,
      username: input.username,
      postsLimit,
      source: input.source,
      posts: result.posts,
      stories: result.stories,
      storiesNote: result.storiesNote,
      hints: result.hints,
      syncStatus,
      lastError,
    });

    const after = await readInstagramOrganicCache(db, input.clientId);
    const payload = cacheRowToPayload(after, { username: input.username });
    return { ...payload, ok: result.posts.length > 0 };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Error al sincronizar con Apify.";
    await writeInstagramOrganicCache(db, {
      clientId: input.clientId,
      flavorId: input.flavorId,
      username: input.username,
      postsLimit,
      source: input.source,
      posts: existing?.posts ?? [],
      stories: existing?.stories ?? [],
      storiesNote: existing?.stories_note ?? undefined,
      hints: existing?.hints ?? [],
      syncStatus: "error",
      lastError: message,
    });
    const after = await readInstagramOrganicCache(db, input.clientId);
    const payload = cacheRowToPayload(after, { username: input.username });
    return { ...payload, ok: false };
  }
}

export function readCachedInstagramOrganicOnly(
  row: Awaited<ReturnType<typeof readInstagramOrganicCache>>,
  username: string,
): InstagramOrganicCachePayload & { ok: boolean } {
  const payload = cacheRowToPayload(row, {
    username,
    syncing: isSyncInProgress(row),
  });
  return { ...payload, ok: payload.posts.length > 0 };
}