import type { OrganicMediaItem } from "@/lib/meta/organicMediaGraph";
import type { ApifyInstagramStoryItem } from "@/lib/apify/instagramOrganic";
import type { getSupabaseAdminClient } from "@/lib/supabase/admin";

export type InstagramOrganicSyncSource = "manual" | "cron";
export type InstagramOrganicSyncStatus = "idle" | "syncing" | "error";

export type InstagramOrganicCacheRow = {
  client_id: string;
  flavor_id: string;
  instagram_username: string;
  posts_limit: number;
  posts: OrganicMediaItem[];
  stories: ApifyInstagramStoryItem[];
  stories_note: string | null;
  hints: string[];
  sync_status: InstagramOrganicSyncStatus;
  last_sync_source: InstagramOrganicSyncSource | null;
  last_error: string | null;
  last_synced_at: string | null;
  updated_at: string;
};

export type InstagramOrganicCachePayload = {
  cached: boolean;
  syncing: boolean;
  staleUsername?: boolean;
  fetchedAt?: string;
  lastSyncSource?: InstagramOrganicSyncSource | null;
  posts: OrganicMediaItem[];
  stories: ApifyInstagramStoryItem[];
  storiesNote?: string;
  hints: string[];
  syncStatus: InstagramOrganicSyncStatus;
  lastError?: string | null;
};

type AdminDb = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

function parsePosts(value: unknown): OrganicMediaItem[] {
  return Array.isArray(value) ? (value as OrganicMediaItem[]) : [];
}

function parseStories(value: unknown): ApifyInstagramStoryItem[] {
  return Array.isArray(value) ? (value as ApifyInstagramStoryItem[]) : [];
}

function parseHints(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String) : [];
}

export function mapCacheRow(row: Record<string, unknown>): InstagramOrganicCacheRow {
  return {
    client_id: String(row.client_id),
    flavor_id: String(row.flavor_id),
    instagram_username: String(row.instagram_username ?? ""),
    posts_limit: Number(row.posts_limit ?? 4),
    posts: parsePosts(row.posts),
    stories: parseStories(row.stories),
    stories_note: row.stories_note != null ? String(row.stories_note) : null,
    hints: parseHints(row.hints),
    sync_status: (row.sync_status as InstagramOrganicSyncStatus) ?? "idle",
    last_sync_source: (row.last_sync_source as InstagramOrganicSyncSource) ?? null,
    last_error: row.last_error != null ? String(row.last_error) : null,
    last_synced_at: row.last_synced_at != null ? String(row.last_synced_at) : null,
    updated_at: String(row.updated_at ?? ""),
  };
}

export function cacheRowToPayload(
  row: InstagramOrganicCacheRow | null,
  options: { username?: string; syncing?: boolean } = {},
): InstagramOrganicCachePayload {
  const staleUsername = Boolean(
    row &&
      options.username &&
      row.instagram_username &&
      row.instagram_username !== options.username,
  );

  if (!row || staleUsername) {
    return {
      cached: false,
      syncing: Boolean(options.syncing),
      staleUsername,
      posts: [],
      stories: [],
      hints: staleUsername
        ? ["El @ de Instagram cambió en la ficha. Actualizá para refrescar el caché."]
        : [],
      syncStatus: row?.sync_status ?? "idle",
      lastError: row?.last_error ?? null,
    };
  }

  return {
    cached: row.posts.length > 0 || Boolean(row.last_synced_at),
    syncing: row.sync_status === "syncing" || Boolean(options.syncing),
    fetchedAt: row.last_synced_at ?? undefined,
    lastSyncSource: row.last_sync_source,
    posts: row.posts,
    stories: row.stories,
    storiesNote: row.stories_note ?? undefined,
    hints: row.hints,
    syncStatus: row.sync_status,
    lastError: row.last_error,
  };
}

export async function readInstagramOrganicCache(
  db: AdminDb,
  clientId: string,
): Promise<InstagramOrganicCacheRow | null> {
  const { data, error } = await db
    .from("client_instagram_organic_cache")
    .select("*")
    .eq("client_id", clientId)
    .maybeSingle();

  if (error || !data) return null;
  return mapCacheRow(data as Record<string, unknown>);
}

const SYNC_STALE_MS = 3 * 60 * 1000;

export function isSyncInProgress(row: InstagramOrganicCacheRow | null): boolean {
  if (!row || row.sync_status !== "syncing") return false;
  const updated = new Date(row.updated_at).getTime();
  if (Number.isNaN(updated)) return true;
  return Date.now() - updated < SYNC_STALE_MS;
}

export async function markInstagramOrganicSyncing(
  db: AdminDb,
  input: {
    clientId: string;
    flavorId: string;
    username: string;
    postsLimit: number;
    source: InstagramOrganicSyncSource;
  },
): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await db.from("client_instagram_organic_cache").upsert(
    {
      client_id: input.clientId,
      flavor_id: input.flavorId,
      instagram_username: input.username,
      posts_limit: input.postsLimit,
      sync_status: "syncing",
      last_sync_source: input.source,
      last_error: null,
      updated_at: now,
    },
    { onConflict: "client_id" },
  );
  if (error) throw new Error(error.message);
}

export async function writeInstagramOrganicCache(
  db: AdminDb,
  input: {
    clientId: string;
    flavorId: string;
    username: string;
    postsLimit: number;
    source: InstagramOrganicSyncSource;
    posts: OrganicMediaItem[];
    stories: Array<ApifyInstagramStoryItem | OrganicMediaItem>;
    storiesNote?: string;
    hints: string[];
    syncStatus: InstagramOrganicSyncStatus;
    lastError?: string | null;
  },
): Promise<void> {
  const now = new Date().toISOString();
  const row: Record<string, unknown> = {
    client_id: input.clientId,
    flavor_id: input.flavorId,
    instagram_username: input.username,
    posts_limit: input.postsLimit,
    posts: input.posts,
    stories: input.stories,
    stories_note: input.storiesNote ?? null,
    hints: input.hints,
    sync_status: input.syncStatus,
    last_sync_source: input.source,
    last_error: input.lastError ?? null,
    updated_at: now,
  };
  if (input.syncStatus === "idle") {
    row.last_synced_at = now;
  }

  const { error } = await db.from("client_instagram_organic_cache").upsert(row, {
    onConflict: "client_id",
  });
  if (error) throw new Error(error.message);
}