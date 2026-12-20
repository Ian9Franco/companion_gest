import {
  normalizeHandle,
  profileUrlForHandle,
  type InstagramProvider,
  type NormalizedInstagramPost,
  type NormalizedInstagramProfile,
  type ProviderCallResult,
} from "@/lib/instagram-providers/types";

type RawRow = Record<string, unknown>;

const DEFAULT_BASE_URL = "https://api.instagapi.com/api";
const DEFAULT_POSTS_PATH = "/user/posts";
const DEFAULT_PROFILE_PATH = "/user/info";
const DEFAULT_POSTS_LIMIT = 12;

function apiKey(): string {
  return process.env.INSTAGAPI_API_KEY?.trim() || "";
}

function baseUrl(): string {
  return (process.env.INSTAGAPI_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, "");
}

function postsPath(): string {
  return process.env.INSTAGAPI_POSTS_PATH?.trim() || DEFAULT_POSTS_PATH;
}

function profilePath(): string {
  return process.env.INSTAGAPI_PROFILE_PATH?.trim() || DEFAULT_PROFILE_PATH;
}

function apiKeyHeader(): string {
  return process.env.INSTAGAPI_API_KEY_HEADER?.trim() || "x-api-key";
}

function monthlyQuota(): number {
  const raw = Number(process.env.INSTAGAPI_MONTHLY_QUOTA ?? 30);
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 30;
}

function asOptionalNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function asOptionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

function normalizeTimestamp(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim() !== "") return value;
  if (typeof value === "number" && Number.isFinite(value)) {
    const ms = value < 1e12 ? value * 1000 : value;
    return new Date(ms).toISOString();
  }
  return undefined;
}

function normalizeInstaGapiMediaType(
  mediaType: unknown,
  productType: unknown,
  videoUrl?: string,
): string {
  const product = String(productType ?? "").toLowerCase();
  if (product === "clips" || product === "reel") return "REEL";
  if (product === "carousel_container") return "CAROUSEL";
  if (typeof mediaType === "number") {
    if (mediaType === 2) return videoUrl ? "VIDEO" : "REEL";
    if (mediaType === 8) return "CAROUSEL";
    return "IMAGE";
  }
  const raw = String(mediaType ?? "").trim().toUpperCase();
  if (raw === "2") return videoUrl ? "VIDEO" : "REEL";
  if (raw === "8") return "CAROUSEL";
  if (raw === "1" || !raw) return "IMAGE";
  return raw;
}

export function mapInstaGapiPostRow(row: RawRow): NormalizedInstagramPost | null {
  const platformPostId = String(
    row.id ?? row.pk ?? row.code ?? row.shortcode ?? "",
  ).trim();
  if (!platformPostId) return null;

  const captionObj = row.caption && typeof row.caption === "object"
    ? (row.caption as RawRow)
    : undefined;
  const captionText =
    asOptionalString(row.caption_text) ??
    asOptionalString(captionObj?.text) ??
    asOptionalString(row.caption);

  const shortcode = asOptionalString(row.code ?? row.shortcode);
  const permalink =
    asOptionalString(row.url ?? row.permalink) ??
    (shortcode ? `https://www.instagram.com/p/${shortcode}/` : undefined);

  const thumbnailUrl = asOptionalString(
    row.thumbnail_url ?? row.display_url ?? row.image_url,
  );
  const videoUrl = asOptionalString(row.video_url);
  const mediaUrls: string[] = [];
  for (const key of ["resources", "carousel_media"]) {
    const arr = row[key];
    if (!Array.isArray(arr)) continue;
    for (const item of arr) {
      if (!item || typeof item !== "object") continue;
      const obj = item as RawRow;
      const url = asOptionalString(obj.video_url ?? obj.thumbnail_url ?? obj.display_url ?? obj.image_url);
      if (url && !mediaUrls.includes(url)) mediaUrls.push(url);
    }
  }

  return {
    platformPostId,
    mediaType: normalizeInstaGapiMediaType(row.media_type, row.product_type, videoUrl),
    permalink,
    thumbnailUrl,
    mediaUrl: videoUrl ?? thumbnailUrl,
    mediaUrls: mediaUrls.length > 1 ? mediaUrls : undefined,
    caption: captionText,
    publishedAt: normalizeTimestamp(row.taken_at ?? row.timestamp),
    likesCount: asOptionalNumber(row.like_count ?? row.likes_count ?? row.likes),
    commentsCount: asOptionalNumber(row.comment_count ?? row.comments_count ?? row.comments),
    viewsCount: asOptionalNumber(
      row.play_count ?? row.ig_play_count ?? row.view_count ?? row.views,
    ),
    sourceProvider: "instagapi",
    rawMetadata: {
      shortcode: shortcode ?? null,
      product_type: row.product_type ?? null,
    },
  };
}

export function mapInstaGapiProfileRow(
  row: RawRow,
  fallbackUsername: string,
): NormalizedInstagramProfile {
  const username = normalizeHandle(String(row.username ?? fallbackUsername));
  return {
    username,
    fullName: asOptionalString(row.full_name ?? row.fullName),
    biography: asOptionalString(row.biography ?? row.bio),
    followersCount: asOptionalNumber(row.follower_count ?? row.followers_count ?? row.followers),
    followingCount: asOptionalNumber(row.following_count ?? row.following),
    postsCount: asOptionalNumber(row.media_count ?? row.posts_count ?? row.posts),
    isPrivate: typeof row.is_private === "boolean" ? row.is_private : undefined,
    isVerified: typeof row.is_verified === "boolean" ? row.is_verified : undefined,
    avatarUrl: asOptionalString(row.profile_pic_url_hd ?? row.profile_pic_url),
    profileUrl: profileUrlForHandle(username),
    sourceProvider: "instagapi",
  };
}

function extractPostArray(payload: unknown): RawRow[] {
  if (Array.isArray(payload)) {
    return payload.filter((r): r is RawRow => Boolean(r && typeof r === "object"));
  }
  if (!payload || typeof payload !== "object") return [];
  const obj = payload as RawRow;
  const candidates = [obj.items, obj.posts, obj.data];
  for (const candidate of candidates) {
    if (Array.isArray(candidate)) {
      return candidate.filter((r): r is RawRow => Boolean(r && typeof r === "object"));
    }
    if (candidate && typeof candidate === "object") {
      const nested = candidate as RawRow;
      if (Array.isArray(nested.items)) {
        return nested.items.filter((r): r is RawRow => Boolean(r && typeof r === "object"));
      }
    }
  }
  return [];
}

async function instaGapiGet(path: string, params: Record<string, string>): Promise<unknown> {
  const key = apiKey();
  if (!key) throw new Error("Falta INSTAGAPI_API_KEY en el servidor.");

  const url = new URL(`${baseUrl()}${path.startsWith("/") ? path : `/${path}`}`);
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }

  const headerName = apiKeyHeader();
  const headers: Record<string, string> =
    headerName.toLowerCase() === "authorization"
      ? { Authorization: key.startsWith("Bearer ") ? key : `Bearer ${key}` }
      : { [headerName]: key };

  const res = await fetch(url, {
    method: "GET",
    headers,
    cache: "no-store",
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`InstaGapi respondió ${res.status}: ${text.slice(0, 300)}`);
  }
  return JSON.parse(text) as unknown;
}

export class InstaGapiInstagramProvider implements InstagramProvider {
  readonly name = "instagapi" as const;
  readonly unitType = "requests" as const;
  readonly defaultMonthlyQuota = monthlyQuota();

  isConfigured(): boolean {
    return Boolean(apiKey());
  }

  async getProfile(
    username: string,
  ): Promise<ProviderCallResult<NormalizedInstagramProfile>> {
    const handle = normalizeHandle(username);
    const payload = await instaGapiGet(profilePath(), { username_or_id: handle });
    const row =
      payload && typeof payload === "object"
        ? (((payload as RawRow).data ?? payload) as RawRow)
        : {};

    return {
      data: mapInstaGapiProfileRow(row, handle),
      unitsConsumed: 1,
      unitType: this.unitType,
      itemsReturned: 1,
    };
  }

  async getPosts(
    username: string,
    options: { limit?: number } = {},
  ): Promise<ProviderCallResult<NormalizedInstagramPost[]>> {
    const handle = normalizeHandle(username);
    const limit = Math.min(50, Math.max(1, options.limit ?? DEFAULT_POSTS_LIMIT));
    const payload = await instaGapiGet(postsPath(), {
      username_or_id: handle,
      amount: String(limit),
    });

    const posts = extractPostArray(payload)
      .map(mapInstaGapiPostRow)
      .filter((item): item is NormalizedInstagramPost => item !== null)
      .slice(0, limit);

    return {
      data: posts,
      unitsConsumed: 1,
      unitType: this.unitType,
      itemsReturned: posts.length,
    };
  }
}

export type InstaGapiStoryItem = {
  id: string;
  media_type: "STORY";
  permalink?: string;
  thumbnail_url?: string;
  media_url?: string;
  timestamp?: string;
  caption?: string;
};

/**
 * Consulta historias activas (24 h) mediante el endpoint puntual de InstaGapi:
 * `GET /api/v1/user/stories/by/username?username=<handle>`
 * Consume 1 request del cupo mensual (solo usar bajo demanda manual).
 */
export async function fetchStoriesViaInstaGapi(
  username: string,
): Promise<{ stories: InstaGapiStoryItem[]; unitsConsumed: number }> {
  const handle = normalizeHandle(username);
  const storiesPath =
    process.env.INSTAGAPI_STORIES_PATH?.trim() || "/v1/user/stories/by/username";
  const payload = await instaGapiGet(storiesPath, { username: handle });
  const rows = extractPostArray(payload);
  const nowMs = Date.now();
  const maxAgeMs = 24 * 60 * 60 * 1000;

  const stories: InstaGapiStoryItem[] = [];
  for (const row of rows) {
    const id = String(row.id ?? row.pk ?? row.code ?? "").trim();
    if (!id) continue;

    const timestamp = normalizeTimestamp(row.taken_at ?? row.timestamp);
    if (timestamp) {
      const t = new Date(timestamp).getTime();
      if (!Number.isNaN(t)) {
        const age = nowMs - t;
        if (age > maxAgeMs || age < -60 * 60 * 1000) continue;
      }
    }

    const thumbnailUrl = asOptionalString(
      row.thumbnail_url ?? row.display_url ?? row.image_url,
    );
    const videoUrl = asOptionalString(row.video_url);
    const code = asOptionalString(row.code);

    stories.push({
      id,
      media_type: "STORY",
      permalink:
        asOptionalString(row.url ?? row.permalink) ??
        `https://www.instagram.com/stories/${handle}/${code || id}/`,
      thumbnail_url: thumbnailUrl,
      media_url: videoUrl ?? thumbnailUrl,
      timestamp,
      caption: asOptionalString(row.caption_text ?? row.caption),
    });
  }

  return { stories, unitsConsumed: 1 };
}
