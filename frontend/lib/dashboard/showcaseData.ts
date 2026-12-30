import type { OrganicMediaItem } from "@/lib/meta/organicMediaGraph";
import type { ApifyInstagramStoryItem } from "@/lib/apify/instagramOrganic";
import type { PaletteKey } from "@/lib/types";
import type { ShowcaseItem } from "@/lib/dashboard/showcaseMocks";

export const AR_TIMEZONE = "America/Argentina/Buenos_Aires";

const ALLOWED_PROXY_HOST_SUFFIXES = [
  ".cdninstagram.com",
  ".fbcdn.net",
  ".instagram.com",
];

const VALID_PALETTES = new Set<PaletteKey>([
  "amber",
  "rose",
  "sage",
  "lavender",
  "peach",
  "violet",
  "sky",
  "stone",
]);

function normalizePalette(value: string | null | undefined): PaletteKey {
  if (value && VALID_PALETTES.has(value as PaletteKey)) {
    return value as PaletteKey;
  }
  return "rose";
}

function initialsFromName(name: string): string {
  const clean = name.trim().replace(/^@+/, "");
  if (!clean) return "CL";
  return clean.slice(0, 2).toUpperCase();
}

/**
 * Devuelve `true` si la URL firmada de Meta/Instagram CDN (`oe=<hex Unix seconds>`)
 * ya venció al momento `nowMs`. Si no tiene `oe`, devuelve `false`.
 */
export function isInstagramMediaUrlExpired(
  rawUrl: string | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!rawUrl) return true;
  try {
    const parsed = new URL(rawUrl);
    const oe = parsed.searchParams.get("oe")?.trim();
    if (!oe) return false;
    if (!/^[0-9a-fA-F]+$/.test(oe)) return false;
    const expiresSeconds = Number.parseInt(oe, 16);
    if (!Number.isFinite(expiresSeconds) || expiresSeconds <= 0) return false;
    return expiresSeconds * 1000 <= nowMs;
  } catch {
    return true;
  }
}

/**
 * Envuelve URLs de Instagram/Meta CDN a través del proxy interno de solo lectura
 * (`/api/instagram-organic/media`) para evitar errores FNA DNS / Referer / CORP.
 */
export function wrapInstagramMediaProxyUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return rawUrl;
    const host = parsed.hostname.toLowerCase();
    const shouldProxy = ALLOWED_PROXY_HOST_SUFFIXES.some(
      (suffix) => host.endsWith(suffix) || host === suffix.slice(1),
    );
    if (!shouldProxy) return rawUrl;
    return `/api/instagram-organic/media?url=${encodeURIComponent(rawUrl)}`;
  } catch {
    return rawUrl;
  }
}

/**
 * Clave de día calendario (`YYYY-MM-DD`) en horario de Argentina.
 */
export function getArgentinaDateKey(input: Date | string): string {
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: AR_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/**
 * Formatea una fecha ISO en horario de Argentina (`Hoy · HH:mm` o `DD mmm · HH:mm`).
 */
export function formatArgentinaPublishedLabel(
  iso: string,
  now: Date = new Date(),
): { label: string; isToday: boolean } {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return { label: "Reciente", isToday: false };
  }

  const time = new Intl.DateTimeFormat("es-AR", {
    timeZone: AR_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);

  const isToday = getArgentinaDateKey(date) === getArgentinaDateKey(now);
  if (isToday) {
    return { label: `Hoy · ${time}`, isToday: true };
  }

  const dayMonth = new Intl.DateTimeFormat("es-AR", {
    timeZone: AR_TIMEZONE,
    day: "numeric",
    month: "short",
  })
    .format(date)
    .replace(".", "");

  return { label: `${dayMonth} · ${time}`, isToday: false };
}

function isProbablyVideoUrl(url: string): boolean {
  try {
    const path = new URL(url).pathname.toLowerCase();
    return path.endsWith(".mp4") || path.endsWith(".mov") || path.endsWith(".webm");
  } catch {
    return false;
  }
}

function pickValidMediaCandidate(
  candidates: Array<{ url?: string; mediaType: "image" | "video" }>,
  nowMs: number,
): { url: string; mediaType: "image" | "video"; hadAnyUrl: boolean } | null {
  let hadAnyUrl = false;
  for (const candidate of candidates) {
    const url = candidate.url?.trim();
    if (!url) continue;
    hadAnyUrl = true;
    if (isInstagramMediaUrlExpired(url, nowMs)) continue;
    return {
      url: wrapInstagramMediaProxyUrl(url),
      mediaType: candidate.mediaType,
      hadAnyUrl: true,
    };
  }
  return hadAnyUrl ? { url: "", mediaType: "image", hadAnyUrl: true } : null;
}

function readOptionalCount(obj: Record<string, unknown>, keys: string[]): number | undefined {
  for (const key of keys) {
    const raw = obj[key];
    if (typeof raw === "number" && Number.isFinite(raw) && raw >= 0) return raw;
    if (typeof raw === "string" && raw.trim() !== "") {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed >= 0) return parsed;
    }
  }
  return undefined;
}

export interface ShowcaseCacheRowInput {
  client_id: string;
  client_name: string;
  client_palette?: string | null;
  href_override?: string;
  posts: OrganicMediaItem[];
  stories: ApifyInstagramStoryItem[];
  last_synced_at?: string | null;
}

export interface BuildShowcaseResult {
  items: ShowcaseItem[];
  expiredSkipped: number;
}

/**
 * Convierte filas de `client_instagram_organic_cache` en `ShowcaseItem[]`
 * listos para `ShowcaseColumn`, calculando "hoy" en horario de Argentina
 * y descartando URLs de Meta/Instagram CDN cuyo parámetro `oe` ya venció.
 */
export function buildShowcaseItemsFromCacheRows(
  rows: ShowcaseCacheRowInput[],
  now: Date = new Date(),
): BuildShowcaseResult {
  const nowMs = now.getTime();
  const items: ShowcaseItem[] = [];
  let expiredSkipped = 0;

  for (const row of rows) {
    const palette = normalizePalette(row.client_palette);
    const clientInitials = initialsFromName(row.client_name);
    const href = row.href_override || `/clients/${encodeURIComponent(row.client_id)}`;

    // Stories
    for (const story of row.stories ?? []) {
      const publishedAt = story.timestamp || row.last_synced_at || "";
      if (!publishedAt) continue;

      const mediaUrl = story.media_url?.trim();
      const thumbUrl = story.thumbnail_url?.trim();
      const picked = pickValidMediaCandidate(
        [
          {
            url: mediaUrl,
            mediaType: mediaUrl && isProbablyVideoUrl(mediaUrl) ? "video" : "image",
          },
          { url: thumbUrl, mediaType: "image" },
        ],
        nowMs,
      );

      if (!picked || !picked.url) {
        if (picked?.hadAnyUrl) expiredSkipped += 1;
        continue;
      }

      const { label, isToday } = formatArgentinaPublishedLabel(publishedAt, now);
      const validThumb =
        thumbUrl && !isInstagramMediaUrlExpired(thumbUrl, nowMs)
          ? wrapInstagramMediaProxyUrl(thumbUrl)
          : undefined;
      items.push({
        id: `story-${row.client_id}-${story.id}`,
        clientId: row.client_id,
        clientName: row.client_name,
        clientInitials,
        palette,
        kind: "story",
        mediaType: picked.mediaType,
        mediaUrl: picked.url,
        ...(picked.mediaType === "video" && validThumb ? { posterUrl: validThumb } : {}),
        caption: story.caption,
        publishedAt,
        publishedLabel: label,
        isToday,
        href,
      });
    }

    // Posts y Reels (separados por tipo: VIDEO/REEL o permalink /reel/ => "reel", resto => "post")
    for (const post of row.posts ?? []) {
      const publishedAt = post.timestamp || row.last_synced_at || "";
      if (!publishedAt) continue;

      const rawType = String(post.media_type ?? "").toUpperCase();
      const permalinkLower = String(post.permalink ?? "").toLowerCase();
      const isReelPost =
        rawType === "VIDEO" ||
        rawType === "REEL" ||
        rawType === "REELS" ||
        permalinkLower.includes("/reel/");
      const mainUrl = post.media_url?.trim();
      const carouselFirst = post.media_urls?.[0]?.trim();
      const thumbUrl = post.thumbnail_url?.trim();

      const candidates: Array<{ url?: string; mediaType: "image" | "video" }> = isReelPost
        ? [
            { url: mainUrl, mediaType: mainUrl && isProbablyVideoUrl(mainUrl) ? "video" : "image" },
            { url: thumbUrl, mediaType: "image" },
          ]
        : [
            { url: carouselFirst, mediaType: carouselFirst && isProbablyVideoUrl(carouselFirst) ? "video" : "image" },
            { url: mainUrl, mediaType: mainUrl && isProbablyVideoUrl(mainUrl) ? "video" : "image" },
            { url: thumbUrl, mediaType: "image" },
          ];

      const picked = pickValidMediaCandidate(candidates, nowMs);
      if (!picked || !picked.url) {
        if (picked?.hadAnyUrl) expiredSkipped += 1;
        continue;
      }

      const rawPost = post as unknown as Record<string, unknown>;
      const likeCount = readOptionalCount(rawPost, ["like_count", "likesCount", "likes"]);
      const commentsCount = readOptionalCount(rawPost, ["comments_count", "commentsCount", "comments"]);
      const sharesCount = readOptionalCount(rawPost, ["shares_count", "sharesCount", "shares"]);
      const validThumb =
        thumbUrl && !isInstagramMediaUrlExpired(thumbUrl, nowMs)
          ? wrapInstagramMediaProxyUrl(thumbUrl)
          : undefined;

      const { label, isToday } = formatArgentinaPublishedLabel(publishedAt, now);
      const kind: ShowcaseItem["kind"] = isReelPost ? "reel" : "post";
      items.push({
        id: `${kind}-${row.client_id}-${post.id}`,
        clientId: row.client_id,
        clientName: row.client_name,
        clientInitials,
        palette,
        kind,
        mediaType: picked.mediaType,
        mediaUrl: picked.url,
        ...(picked.mediaType === "video" && validThumb ? { posterUrl: validThumb } : {}),
        caption: post.caption,
        publishedAt,
        publishedLabel: label,
        isToday,
        href,
        ...(likeCount !== undefined ? { likeCount } : {}),
        ...(commentsCount !== undefined ? { commentsCount } : {}),
        ...(sharesCount !== undefined ? { sharesCount } : {}),
      });
    }
  }

  items.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  return { items, expiredSkipped };
}
