import type { OrganicMediaItem } from "@/lib/meta/organicMediaGraph";
import type { ApifyInstagramStoryItem } from "@/lib/apify/instagramOrganic";
import type { NormalizedInstagramPost } from "@/lib/instagram-providers/types";
import type { getSupabaseAdminClient } from "@/lib/supabase/admin";

type AdminDb = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

export const INSTAGRAM_MEDIA_BUCKET = "instagram-media-cache";
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 7000;
const DEFAULT_CONCURRENCY = 4;
const MAX_CAROUSEL_SLIDES = 10;
const MAX_STORIES = 15;
const PUBLIC_CACHE_CONTROL = "31536000";

const VIDEO_EXT_RE = /\.(mp4|mov|webm|m4v|avi|mkv)$/i;

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

const ALLOWED_MIME_LIST = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export function isAlreadyPersistedInstagramUrl(url: string): boolean {
  return url.includes(`/storage/v1/object/public/${INSTAGRAM_MEDIA_BUCKET}/`);
}

export function isLikelyVideoUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return VIDEO_EXT_RE.test(parsed.pathname);
  } catch {
    return VIDEO_EXT_RE.test(url.split("?")[0] ?? "");
  }
}

export function sanitizeStorageSegment(value: string): string {
  const cleaned = value
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned.slice(0, 80) || "item";
}

export function extensionForImageMime(contentType: string | null): string | null {
  if (!contentType) return null;
  const base = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  return MIME_TO_EXT[base] ?? null;
}

function isHttpUrl(url: string | undefined): url is string {
  if (!url) return false;
  return url.startsWith("https://") || url.startsWith("http://");
}

function buildPublicUrl(db: AdminDb, path: string): string {
  return db.storage.from(INSTAGRAM_MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;
}

let bucketReadyPromise: Promise<boolean> | null = null;

async function ensureInstagramMediaBucket(db: AdminDb): Promise<boolean> {
  if (!bucketReadyPromise) {
    bucketReadyPromise = (async () => {
      try {
        const { error } = await db.storage.createBucket(INSTAGRAM_MEDIA_BUCKET, {
          public: true,
          fileSizeLimit: MAX_IMAGE_BYTES,
          allowedMimeTypes: ALLOWED_MIME_LIST,
        });
        if (!error) return true;
        const msg = error.message.toLowerCase();
        return msg.includes("already exists") || msg.includes("duplicate");
      } catch {
        return false;
      }
    })();
  }
  const ok = await bucketReadyPromise;
  if (!ok) bucketReadyPromise = null;
  return ok;
}

export type PersistImageOptions = {
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
};

/**
 * Descarga una imagen pública de Instagram y la sube de forma idempotente al bucket
 * `instagram-media-cache`. Si falla, es un video o ya está persistida, devuelve la URL original.
 */
export async function persistInstagramImage(
  db: AdminDb,
  sourceUrl: string | undefined,
  storagePathBase: string,
  options: PersistImageOptions = {},
): Promise<string | undefined> {
  if (!isHttpUrl(sourceUrl)) return sourceUrl;
  if (isAlreadyPersistedInstagramUrl(sourceUrl)) return sourceUrl;
  if (isLikelyVideoUrl(sourceUrl)) return sourceUrl;

  const fetchFn = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  try {
    const res = await fetchFn(sourceUrl, {
      method: "GET",
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; CompanionGestMediaCache/1.0; +https://companion.local)",
        Accept: "image/avif,image/webp,image/png,image/jpeg,image/gif,*/*;q=0.8",
      },
    });

    if (!res.ok) return sourceUrl;

    const rawMime = res.headers.get("content-type");
    const ext = extensionForImageMime(rawMime);
    if (!ext) return sourceUrl;

    const declaredLen = Number(res.headers.get("content-length") ?? "0");
    if (Number.isFinite(declaredLen) && declaredLen > MAX_IMAGE_BYTES) return sourceUrl;

    const buffer = await res.arrayBuffer();
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_IMAGE_BYTES) return sourceUrl;

    const normalizedMime = (rawMime ?? "").split(";")[0]?.trim().toLowerCase() || `image/${ext}`;
    const fullPath = `${storagePathBase}.${ext}`;

    let { error } = await db.storage
      .from(INSTAGRAM_MEDIA_BUCKET)
      .upload(fullPath, buffer, {
        contentType: normalizedMime,
        upsert: true,
        cacheControl: PUBLIC_CACHE_CONTROL,
      });

    if (error && error.message.toLowerCase().includes("bucket")) {
      const created = await ensureInstagramMediaBucket(db);
      if (created) {
        ({ error } = await db.storage
          .from(INSTAGRAM_MEDIA_BUCKET)
          .upload(fullPath, buffer, {
            contentType: normalizedMime,
            upsert: true,
            cacheControl: PUBLIC_CACHE_CONTROL,
          }));
      }
    }

    if (error) return sourceUrl;
    return buildPublicUrl(db, fullPath);
  } catch {
    return sourceUrl;
  }
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (items.length === 0) return [];
  const results = new Array<R>(items.length);
  let cursor = 0;

  async function worker() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await fn(items[idx]!, idx);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

export type ExistingMediaUrls = {
  thumbnail?: string;
  media?: string;
  slides?: string[];
};

export async function persistOrganicMediaBatch(
  db: AdminDb,
  params: {
    flavorId: string;
    clientId: string;
    posts: OrganicMediaItem[];
    stories: ApifyInstagramStoryItem[];
    existingPosts?: Map<string, ExistingMediaUrls>;
    existingStories?: Map<string, ExistingMediaUrls>;
    options?: PersistImageOptions;
  },
): Promise<{ posts: OrganicMediaItem[]; stories: ApifyInstagramStoryItem[] }> {
  const flavorSeg = sanitizeStorageSegment(params.flavorId);
  const clientSeg = sanitizeStorageSegment(params.clientId);
  const basePrefix = `${flavorSeg}/clients/${clientSeg}`;

  const posts = await mapWithConcurrency(params.posts, DEFAULT_CONCURRENCY, async (post) => {
    const prev = params.existingPosts?.get(post.id);
    const postSeg = sanitizeStorageSegment(post.id);
    const postPrefix = `${basePrefix}/posts/${postSeg}`;

    const thumbUrl =
      prev?.thumbnail && isAlreadyPersistedInstagramUrl(prev.thumbnail)
        ? prev.thumbnail
        : await persistInstagramImage(db, post.thumbnail_url, `${postPrefix}-thumb`, params.options);

    let mediaUrl = post.media_url;
    if (isHttpUrl(post.media_url) && !isLikelyVideoUrl(post.media_url)) {
      if (post.media_url === post.thumbnail_url && thumbUrl) {
        mediaUrl = thumbUrl;
      } else if (prev?.media && isAlreadyPersistedInstagramUrl(prev.media)) {
        mediaUrl = prev.media;
      } else {
        mediaUrl = await persistInstagramImage(
          db,
          post.media_url,
          `${postPrefix}-media`,
          params.options,
        );
      }
    }

    let mediaUrls = post.media_urls;
    if (Array.isArray(post.media_urls) && post.media_urls.length > 0) {
      const nextSlides: string[] = [];
      for (let i = 0; i < post.media_urls.length; i++) {
        const slide = post.media_urls[i]!;
        if (i >= MAX_CAROUSEL_SLIDES || isLikelyVideoUrl(slide)) {
          nextSlides.push(slide);
          continue;
        }
        const prevSlide = prev?.slides?.[i];
        if (prevSlide && isAlreadyPersistedInstagramUrl(prevSlide)) {
          nextSlides.push(prevSlide);
          continue;
        }
        const saved = await persistInstagramImage(
          db,
          slide,
          `${postPrefix}-slide-${i}`,
          params.options,
        );
        nextSlides.push(saved ?? slide);
      }
      mediaUrls = nextSlides;
    }

    return {
      ...post,
      ...(thumbUrl ? { thumbnail_url: thumbUrl } : {}),
      ...(mediaUrl ? { media_url: mediaUrl } : {}),
      ...(mediaUrls ? { media_urls: mediaUrls } : {}),
    };
  });

  const stories = await mapWithConcurrency(
    params.stories.slice(0, MAX_STORIES),
    DEFAULT_CONCURRENCY,
    async (story) => {
      const prev = params.existingStories?.get(story.id);
      const storySeg = sanitizeStorageSegment(story.id);
      const storyPrefix = `${basePrefix}/stories/${storySeg}`;

      const thumbUrl =
        prev?.thumbnail && isAlreadyPersistedInstagramUrl(prev.thumbnail)
          ? prev.thumbnail
          : await persistInstagramImage(
              db,
              story.thumbnail_url,
              `${storyPrefix}-thumb`,
              params.options,
            );

      let mediaUrl = story.media_url;
      if (isHttpUrl(story.media_url) && !isLikelyVideoUrl(story.media_url)) {
        if (story.media_url === story.thumbnail_url && thumbUrl) {
          mediaUrl = thumbUrl;
        } else if (prev?.media && isAlreadyPersistedInstagramUrl(prev.media)) {
          mediaUrl = prev.media;
        } else {
          mediaUrl = await persistInstagramImage(
            db,
            story.media_url,
            `${storyPrefix}-media`,
            params.options,
          );
        }
      }

      return {
        ...story,
        ...(thumbUrl ? { thumbnail_url: thumbUrl } : {}),
        ...(mediaUrl ? { media_url: mediaUrl } : {}),
      };
    },
  );

  const trailingStories = params.stories.slice(MAX_STORIES);
  return { posts, stories: [...stories, ...trailingStories] };
}

export async function persistCompetitorMediaBatch(
  db: AdminDb,
  params: {
    flavorId: string;
    competitorId: string;
    posts: NormalizedInstagramPost[];
    existingPosts?: Map<string, ExistingMediaUrls>;
    options?: PersistImageOptions;
  },
): Promise<NormalizedInstagramPost[]> {
  const flavorSeg = sanitizeStorageSegment(params.flavorId);
  const compSeg = sanitizeStorageSegment(params.competitorId);
  const basePrefix = `${flavorSeg}/competitors/${compSeg}`;

  return mapWithConcurrency(params.posts, DEFAULT_CONCURRENCY, async (post) => {
    const prev = params.existingPosts?.get(post.platformPostId);
    const postSeg = sanitizeStorageSegment(post.platformPostId);
    const postPrefix = `${basePrefix}/${postSeg}`;

    const thumbnailUrl =
      prev?.thumbnail && isAlreadyPersistedInstagramUrl(prev.thumbnail)
        ? prev.thumbnail
        : await persistInstagramImage(
            db,
            post.thumbnailUrl,
            `${postPrefix}-thumb`,
            params.options,
          );

    let mediaUrl = post.mediaUrl;
    if (isHttpUrl(post.mediaUrl) && !isLikelyVideoUrl(post.mediaUrl)) {
      if (post.mediaUrl === post.thumbnailUrl && thumbnailUrl) {
        mediaUrl = thumbnailUrl;
      } else if (prev?.media && isAlreadyPersistedInstagramUrl(prev.media)) {
        mediaUrl = prev.media;
      } else {
        mediaUrl = await persistInstagramImage(
          db,
          post.mediaUrl,
          `${postPrefix}-media`,
          params.options,
        );
      }
    }

    let mediaUrls = post.mediaUrls;
    if (Array.isArray(post.mediaUrls) && post.mediaUrls.length > 0) {
      const nextSlides: string[] = [];
      for (let i = 0; i < post.mediaUrls.length; i++) {
        const slide = post.mediaUrls[i]!;
        if (i >= MAX_CAROUSEL_SLIDES || isLikelyVideoUrl(slide)) {
          nextSlides.push(slide);
          continue;
        }
        const prevSlide = prev?.slides?.[i];
        if (prevSlide && isAlreadyPersistedInstagramUrl(prevSlide)) {
          nextSlides.push(prevSlide);
          continue;
        }
        const saved = await persistInstagramImage(
          db,
          slide,
          `${postPrefix}-slide-${i}`,
          params.options,
        );
        nextSlides.push(saved ?? slide);
      }
      mediaUrls = nextSlides;
    }

    return {
      ...post,
      ...(thumbnailUrl ? { thumbnailUrl } : {}),
      ...(mediaUrl ? { mediaUrl } : {}),
      ...(mediaUrls ? { mediaUrls } : {}),
    };
  });
}
