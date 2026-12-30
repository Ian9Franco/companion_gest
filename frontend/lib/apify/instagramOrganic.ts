import type { OrganicMediaItem } from "@/lib/meta/organicMediaGraph";
import { isInstagramReel } from "@/lib/instagram/feedMode";

const ACTOR_SLUG = "apify~instagram-scraper";
const DEFAULT_WAIT_SECS = 90;

export type ApifyInstagramStoryItem = {
  id: string;
  media_type: "STORY";
  permalink?: string;
  thumbnail_url?: string;
  media_url?: string;
  timestamp?: string;
  caption?: string;
};

export type ApifyInstagramOrganicResult = {
  method: "apify";
  actor: string;
  posts: OrganicMediaItem[];
  stories: ApifyInstagramStoryItem[];
  storiesNote?: string;
  hints: string[];
};

type ApifyRow = Record<string, unknown>;

function apifyToken(): string {
  const token =
    process.env.APIFY_API_TOKEN?.trim() || process.env.APIFY_TOKEN?.trim() || "";
  return token;
}

function isApifyErrorRow(row: ApifyRow): boolean {
  return Boolean(row.error || row.errorDescription);
}

async function runActorSyncDatasetItems(input: Record<string, unknown>): Promise<ApifyRow[]> {
  const token = apifyToken();
  if (!token) {
    throw new Error("Falta APIFY_API_TOKEN en el servidor.");
  }

  const waitSecs = Math.min(
    120,
    Math.max(30, Number(process.env.APIFY_INSTAGRAM_WAIT_SECS ?? DEFAULT_WAIT_SECS) || DEFAULT_WAIT_SECS),
  );

  const url = new URL(`https://api.apify.com/v2/acts/${ACTOR_SLUG}/run-sync-get-dataset-items`);
  url.searchParams.set("token", token);
  url.searchParams.set("timeout", String(waitSecs));
  url.searchParams.set("memory", "1024");

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    cache: "no-store",
  });

  const bodyText = await res.text();
  if (!res.ok) {
    let detail = bodyText.slice(0, 400);
    try {
      const parsed = JSON.parse(bodyText) as { error?: { message?: string } };
      detail = parsed.error?.message ?? detail;
    } catch {
      /* keep slice */
    }
    throw new Error(`Apify respondió ${res.status}: ${detail}`);
  }

  const data = JSON.parse(bodyText) as unknown;
  if (!Array.isArray(data)) return [];
  return data as ApifyRow[];
}

export function mapApifyPostRow(row: ApifyRow): OrganicMediaItem | null {
  if (isApifyErrorRow(row)) return null;

  const id = String(row.id ?? row.shortCode ?? "");
  if (!id) return null;

  const rawType = String(row.type ?? row.productType ?? "POST");
  const permalink = typeof row.url === "string" ? row.url : undefined;
  const type = isInstagramReel({
    media_type: rawType,
    productType: typeof row.productType === "string" ? row.productType : undefined,
    permalink,
  })
    ? "REEL"
    : rawType;
  const displayUrl = typeof row.displayUrl === "string" ? row.displayUrl : undefined;
  const videoUrl = typeof row.videoUrl === "string" ? row.videoUrl : undefined;

  // Extrae todas las imágenes/videos si la publicación es un carrusel (Sidecar).
  const mediaUrls: string[] = [];
  if (Array.isArray(row.childPosts)) {
    for (const child of row.childPosts) {
      if (!child || typeof child !== "object") continue;
      const c = child as ApifyRow;
      const url =
        typeof c.videoUrl === "string"
          ? c.videoUrl
          : typeof c.displayUrl === "string"
            ? c.displayUrl
            : undefined;
      if (url && !mediaUrls.includes(url)) mediaUrls.push(url);
    }
  }
  if (mediaUrls.length === 0 && Array.isArray(row.images)) {
    for (const img of row.images) {
      if (typeof img === "string" && img && !mediaUrls.includes(img)) {
        mediaUrls.push(img);
      }
    }
  }

  const likeCount =
    typeof row.likesCount === "number" && Number.isFinite(row.likesCount) && row.likesCount >= 0
      ? row.likesCount
      : undefined;
  const commentsCount =
    typeof row.commentsCount === "number" && Number.isFinite(row.commentsCount) && row.commentsCount >= 0
      ? row.commentsCount
      : undefined;

  return {
    id,
    media_type: type,
    permalink,
    thumbnail_url: displayUrl,
    media_url: videoUrl ?? displayUrl,
    media_urls: mediaUrls.length > 1 ? mediaUrls : undefined,
    timestamp: typeof row.timestamp === "string" ? row.timestamp : undefined,
    caption: typeof row.caption === "string" ? row.caption : undefined,
    ...(likeCount !== undefined ? { like_count: likeCount } : {}),
    ...(commentsCount !== undefined ? { comments_count: commentsCount } : {}),
  };
}

const STORY_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** Solo mantiene historias publicadas dentro de las últimas 24 horas (descarta posts/destacados viejos). */
export function isActiveStoryWithin24h(timestamp?: string, nowMs: number = Date.now()): boolean {
  if (!timestamp) return false;
  const parsed = new Date(timestamp).getTime();
  if (Number.isNaN(parsed)) return false;
  const ageMs = nowMs - parsed;
  return ageMs >= -60 * 60 * 1000 && ageMs <= STORY_MAX_AGE_MS;
}

export function mapApifyStoryRow(row: ApifyRow): ApifyInstagramStoryItem | null {
  if (isApifyErrorRow(row)) return null;

  const id = String(row.id ?? row.shortCode ?? "");
  if (!id) return null;

  const displayUrl = typeof row.displayUrl === "string" ? row.displayUrl : undefined;
  const videoUrl = typeof row.videoUrl === "string" ? row.videoUrl : undefined;

  return {
    id,
    media_type: "STORY",
    permalink: typeof row.url === "string" ? row.url : undefined,
    thumbnail_url: displayUrl,
    media_url: videoUrl ?? displayUrl,
    timestamp: typeof row.timestamp === "string" ? row.timestamp : undefined,
    caption: typeof row.caption === "string" ? row.caption : undefined,
  };
}

function sortPostsNewestFirst<T extends { timestamp?: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const ta = a.timestamp ? new Date(a.timestamp).getTime() : 0;
    const tb = b.timestamp ? new Date(b.timestamp).getTime() : 0;
    const safeA = Number.isNaN(ta) ? 0 : ta;
    const safeB = Number.isNaN(tb) ? 0 : tb;
    return safeB - safeA;
  });
}

export async function fetchInstagramOrganicViaApify(
  profileUrl: string,
  options: { postsLimit?: number; includeStories?: boolean } = {},
): Promise<ApifyInstagramOrganicResult> {
  const postsLimit = Math.min(24, Math.max(1, options.postsLimit ?? 4));
  const includeStories = options.includeStories !== false;
  const hints: string[] = [];

  const postRows = await runActorSyncDatasetItems({
    directUrls: [profileUrl],
    resultsType: "posts",
    resultsLimit: postsLimit,
  });

  const posts = sortPostsNewestFirst(
    postRows
      .map(mapApifyPostRow)
      .filter((item): item is OrganicMediaItem => item !== null),
  );

  if (posts.length === 0) {
    const err = postRows.find(isApifyErrorRow);
    if (err?.errorDescription) hints.push(String(err.errorDescription));
    else if (err?.error) hints.push(String(err.error));
  }

  let stories: ApifyInstagramStoryItem[] = [];
  let storiesNote: string | undefined;

  if (includeStories) {
    try {
      const storyRows = await runActorSyncDatasetItems({
        directUrls: [profileUrl],
        resultsType: "stories",
        resultsLimit: 10,
      });
      stories = storyRows
        .map(mapApifyStoryRow)
        .filter((item): item is ApifyInstagramStoryItem => item !== null)
        .filter((item) => isActiveStoryWithin24h(item.timestamp));

      const storyErr = storyRows.find(isApifyErrorRow);
      if (stories.length === 0) {
        storiesNote =
          storyErr?.errorDescription === "Empty or private data for provided input"
            ? "No hay historias visibles ahora (caducan en 24 h o requieren sesión)."
            : storyErr?.errorDescription
              ? String(storyErr.errorDescription)
              : "Sin historias activas en las últimas 24 h.";
      }
    } catch (e) {
      storiesNote =
        e instanceof Error
          ? e.message
          : "No se pudieron consultar historias (Apify).";
    }
  }

  return {
    method: "apify",
    actor: "apify/instagram-scraper",
    posts,
    stories,
    storiesNote,
    hints,
  };
}

function extractUsernameFromUrl(url: string): string {
  const match = url.match(/instagram\.com\/([^/?#]+)/i);
  return (match?.[1] ?? "").trim().toLowerCase().replace(/^@/, "");
}

function rowUsername(row: ApifyRow): string {
  if (typeof row.ownerUsername === "string" && row.ownerUsername.trim()) {
    return row.ownerUsername.trim().toLowerCase().replace(/^@/, "");
  }
  if (typeof row.inputUrl === "string" && row.inputUrl.trim()) {
    return extractUsernameFromUrl(row.inputUrl);
  }
  return "";
}

/**
 * Sincroniza múltiples perfiles de Instagram en solo 2 ejecuciones de Apify
 * (1 run para posts + 1 run para historias) en lugar de 2×N runs individuales.
 */
export async function fetchInstagramOrganicBatchViaApify(
  profiles: { username: string; profileUrl: string }[],
  options: { postsLimit?: number; includeStories?: boolean } = {},
): Promise<Map<string, ApifyInstagramOrganicResult>> {
  const map = new Map<string, ApifyInstagramOrganicResult>();
  if (profiles.length === 0) return map;

  const postsLimit = Math.min(24, Math.max(1, options.postsLimit ?? 4));
  const includeStories = options.includeStories !== false;
  const directUrls = profiles.map((p) => p.profileUrl);

  const postsByUser = new Map<string, OrganicMediaItem[]>();
  const storiesByUser = new Map<string, ApifyInstagramStoryItem[]>();
  const errorsByUser = new Map<string, string[]>();

  const postRows = await runActorSyncDatasetItems({
    directUrls,
    resultsType: "posts",
    resultsLimit: postsLimit,
  });

  for (const row of postRows) {
    const key = rowUsername(row);
    if (!key) continue;
    if (isApifyErrorRow(row)) {
      const msg = String(row.errorDescription ?? row.error ?? "");
      if (msg) errorsByUser.set(key, [...(errorsByUser.get(key) ?? []), msg]);
      continue;
    }
    const mapped = mapApifyPostRow(row);
    if (mapped) postsByUser.set(key, [...(postsByUser.get(key) ?? []), mapped]);
  }

  let storyErrorFallback: string | undefined;
  if (includeStories) {
    try {
      const storyRows = await runActorSyncDatasetItems({
        directUrls,
        resultsType: "stories",
        resultsLimit: 10,
      });
      for (const row of storyRows) {
        const key = rowUsername(row);
        if (!key) continue;
        const mapped = mapApifyStoryRow(row);
        if (mapped && isActiveStoryWithin24h(mapped.timestamp)) {
          storiesByUser.set(key, [...(storiesByUser.get(key) ?? []), mapped]);
        }
      }
    } catch (e) {
      storyErrorFallback =
        e instanceof Error ? e.message : "No se pudieron consultar historias (Apify).";
    }
  }

  for (const p of profiles) {
    const key = p.username.trim().toLowerCase().replace(/^@/, "");
    const posts = sortPostsNewestFirst(postsByUser.get(key) ?? []).slice(0, postsLimit);
    const stories = storiesByUser.get(key) ?? [];
    const hints = errorsByUser.get(key) ?? [];
    map.set(key, {
      method: "apify",
      actor: "apify/instagram-scraper",
      posts,
      stories,
      storiesNote:
        stories.length === 0
          ? storyErrorFallback ?? "Sin historias activas en este momento."
          : undefined,
      hints,
    });
  }

  return map;
}

export function apifyInstagramConfigured(): boolean {
  return Boolean(apifyToken());
}