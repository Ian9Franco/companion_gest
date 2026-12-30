export type InstagramFeedMode = "feed" | "reels" | "both";

export function normalizeInstagramFeedMode(raw: unknown): InstagramFeedMode {
  if (raw === "reels" || raw === "both") return raw;
  return "feed";
}

export function isInstagramReel(item: {
  media_type?: string | null;
  mediaType?: string | null;
  permalink?: string | null;
  productType?: string | null;
}): boolean {
  const type = String(item.media_type ?? item.mediaType ?? "").trim().toUpperCase();
  const product = String(item.productType ?? "").trim().toUpperCase();
  const link = String(item.permalink ?? "");
  if (product === "CLIPS" || product === "REELS") return true;
  if (type === "REEL" || type === "REELS" || type === "VIDEO" || type === "CLIPS") return true;
  if (/\/reel\//i.test(link)) return true;
  return false;
}

/**
 * Selecciona los últimos `perBucketLimit` posts de feed, reels, o ambos (5 feed + 5 reels
 * sin duplicados, respetando el orden cronológico entrante más reciente primero).
 */
export function selectFeedAndReels<
  T extends {
    id?: string;
    platformPostId?: string;
    media_type?: string | null;
    mediaType?: string | null;
    permalink?: string | null;
    productType?: string | null;
  },
>(items: T[], mode: InstagramFeedMode, perBucketLimit = 5): T[] {
  const cap = Math.max(1, Math.min(12, perBucketLimit));
  if (mode === "feed") return items.slice(0, cap);
  if (mode === "reels") return items.filter(isInstagramReel).slice(0, cap);

  const latestFeed = items.slice(0, cap);
  const latestReels = items.filter(isInstagramReel).slice(0, cap);
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of [...latestFeed, ...latestReels]) {
    const key = String(item.id ?? item.platformPostId ?? item.permalink ?? "");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

/** Límite de scraping/consulta según modo: más profundo cuando hay que saltar flyers para encontrar reels. */
export function fetchLimitForFeedMode(mode: InstagramFeedMode, perBucketLimit = 5): number {
  const cap = Math.max(1, Math.min(12, perBucketLimit));
  if (mode === "feed") return cap;
  return Math.min(24, Math.max(18, cap * 3));
}
