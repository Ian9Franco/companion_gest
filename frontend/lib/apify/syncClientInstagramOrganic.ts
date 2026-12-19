import { fetchInstagramOrganicViaApify } from "@/lib/apify/instagramOrganic";
import {
  isSyncInProgress,
  markInstagramOrganicSyncing,
  readInstagramOrganicCache,
  writeInstagramOrganicCache,
  type InstagramOrganicCachePayload,
  type InstagramOrganicSyncSource,
  cacheRowToPayload,
} from "@/lib/apify/instagramOrganicCache";
import type { getSupabaseAdminClient } from "@/lib/supabase/admin";

type AdminDb = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

export type SyncClientInstagramOrganicInput = {
  clientId: string;
  flavorId: string;
  username: string;
  profileUrl: string;
  postsLimit?: number;
  includeStories?: boolean;
  source: InstagramOrganicSyncSource;
  force?: boolean;
};

/** Devuelve caché o ejecuta Apify y persiste el resultado (manual / cron). */
export async function syncClientInstagramOrganic(
  db: AdminDb,
  input: SyncClientInstagramOrganicInput,
): Promise<InstagramOrganicCachePayload & { ok: boolean }> {
  const postsLimit = Math.min(12, Math.max(1, input.postsLimit ?? 4));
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
    const result = await fetchInstagramOrganicViaApify(input.profileUrl, {
      postsLimit,
      includeStories,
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