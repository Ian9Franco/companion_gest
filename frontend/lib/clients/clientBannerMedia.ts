import type { OrganicMediaItem } from "@/lib/meta/organicMediaGraph";
import type { Client, ClientAd } from "@/lib/types";
import {
  isInstagramMediaUrlExpired,
  wrapInstagramMediaProxyUrl,
} from "@/lib/dashboard/showcaseData";

export type ClientBannerMediaSource = "feed" | "ad";

export interface ClientBannerMedia {
  src: string;
  source: ClientBannerMediaSource;
  /** Respaldo directo en caso de que el proxy de Meta falle. */
  fallbackSrc?: string;
}

function toTimestamp(value?: string): number {
  if (!value) return 0;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : 0;
}

function isLikelyVideoUrl(url: string): boolean {
  const clean = url.split("?")[0]?.toLowerCase() ?? "";
  return clean.endsWith(".mp4") || clean.endsWith(".mov") || clean.endsWith(".webm");
}

function isFeedReelItem(post: OrganicMediaItem): boolean {
  const type = (post.media_type ?? "").toUpperCase();
  if (type === "VIDEO" || type === "REEL" || type === "REELS") return true;
  const link = (post.permalink ?? "").toLowerCase();
  return link.includes("/reel/") || link.includes("/reels/");
}

/**
 * Prioridad 1: miniatura vigente del último Reel del feed de Instagram del cliente.
 */
export function pickLatestFeedReelThumbnail(
  posts: OrganicMediaItem[] | null | undefined,
  nowMs: number = Date.now(),
): string | null {
  if (!Array.isArray(posts) || posts.length === 0) return null;

  const reels = posts
    .filter(isFeedReelItem)
    .sort((a, b) => toTimestamp(b.timestamp) - toTimestamp(a.timestamp));

  for (const reel of reels) {
    const candidates = [reel.thumbnail_url, reel.media_url].filter(
      (u): u is string => Boolean(u && typeof u === "string" && !isLikelyVideoUrl(u)),
    );
    for (const raw of candidates) {
      if (isInstagramMediaUrlExpired(raw, nowMs)) continue;
      return wrapInstagramMediaProxyUrl(raw);
    }
  }
  return null;
}

function adHasReelMedia(ad: ClientAd): boolean {
  return (
    ad.format === "Video" &&
    Boolean(ad.metaCreativeId || ad.creativeImageUrl || ad.creativeThumbnailUrl)
  );
}

/**
 * Prioridad 2: miniatura del último anuncio de video/Reel en las campañas de Meta del cliente.
 */
export function pickLatestAdReelMedia(
  client: Pick<Client, "dossier">,
): ClientBannerMedia | null {
  const campaigns = client.dossier?.activeCampaigns ?? [];
  if (campaigns.length === 0) return null;

  const candidates: Array<{ ad: ClientAd; ts: number }> = [];
  for (const campaign of campaigns) {
    const campaignTs = toTimestamp(campaign.createdTime || campaign.startDate);
    for (const adSet of campaign.adSets ?? []) {
      const adSetTs = toTimestamp(adSet.createdTime) || campaignTs;
      for (const ad of adSet.ads ?? []) {
        if (!adHasReelMedia(ad)) continue;
        const adTs = toTimestamp(ad.createdTime) || adSetTs;
        candidates.push({ ad, ts: adTs });
      }
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.ts - a.ts);

  const chosen = candidates[0]!.ad;
  const directFallback = chosen.creativeImageUrl || chosen.creativeThumbnailUrl;

  if (chosen.metaCreativeId) {
    return {
      src: `/api/meta/creative-thumbnail?id=${encodeURIComponent(chosen.metaCreativeId)}`,
      fallbackSrc: directFallback,
      source: "ad",
    };
  }
  if (directFallback) {
    return { src: directFallback, source: "ad" };
  }
  return null;
}

/**
 * Resuelve la imagen de fondo del banner de un cliente:
 * 1) Último Reel del feed de Instagram (si hay caché vigente).
 * 2) Último anuncio de video/Reel en Meta Ads.
 * 3) `null` → el banner usa el fondo de agua ASCII por defecto (sin imagen del login).
 */
export function resolveClientBannerMedia(
  client: Pick<Client, "id" | "dossier">,
  feedReelMap?: Record<string, string>,
): ClientBannerMedia | null {
  const feedSrc = feedReelMap?.[client.id];
  if (feedSrc) {
    return { src: feedSrc, source: "feed" };
  }
  return pickLatestAdReelMedia(client);
}
