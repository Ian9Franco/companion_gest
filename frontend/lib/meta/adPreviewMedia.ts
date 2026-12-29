type VideoCarrier = {
  video_id?: string;
};

export type AdPreviewCreativeShape = {
  object_type?: string;
  object_story_spec?: {
    video_data?: VideoCarrier;
    link_data?: {
      picture?: string;
      child_attachments?: Array<{ video_id?: string; video_data?: VideoCarrier }>;
    };
  };
  asset_feed_spec?: unknown;
};

function asRecord(v: unknown): Record<string, unknown> | null {
  if (!v) return null;
  if (typeof v === "string") {
    const trimmed = v.trim();
    if (!trimmed.startsWith("{")) return null;
    try {
      const parsed: unknown = JSON.parse(trimmed);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  if (typeof v === "object" && !Array.isArray(v)) {
    return v as Record<string, unknown>;
  }
  return null;
}

function normalizeVideoId(raw?: string): string | null {
  if (!raw || !/^\d+$/.test(raw)) return null;
  return raw;
}

/** Indica si el creative parece un anuncio de video según metadata ya sincronizada. */
export function isMetaVideoFormatHint(format?: string, mediaType?: string): boolean {
  if ((format ?? "").toLowerCase() === "video") return true;
  const mt = (mediaType ?? "").toUpperCase();
  return mt === "VIDEO" || mt === "REEL" || mt === "REELS";
}

/**
 * Resuelve `video_id` de Graph desde `object_story_spec` y `asset_feed_spec`
 * (incluye JSON stringificado en `asset_feed_spec`).
 */
export function extractMetaCreativeVideoId(
  creative: AdPreviewCreativeShape | null | undefined,
): string | null {
  if (!creative) return null;

  const direct = normalizeVideoId(creative.object_story_spec?.video_data?.video_id);
  if (direct) return direct;

  const children = creative.object_story_spec?.link_data?.child_attachments;
  if (Array.isArray(children)) {
    for (const child of children) {
      const fromChild = normalizeVideoId(child.video_id);
      if (fromChild) return fromChild;
      const fromNested = normalizeVideoId(child.video_data?.video_id);
      if (fromNested) return fromNested;
    }
  }

  const assetFeed = asRecord(creative.asset_feed_spec);
  if (assetFeed) {
    const videos = assetFeed.videos;
    if (Array.isArray(videos)) {
      for (const entry of videos) {
        const rec = asRecord(entry);
        const id = normalizeVideoId(rec?.video_id as string | undefined);
        if (id) return id;
      }
    }
  }

  const objectType = (creative.object_type ?? "").toUpperCase();
  if (objectType.includes("VIDEO")) {
    const nested = findNestedVideoId(creative as Record<string, unknown>);
    if (nested) return nested;
  }

  return null;
}

function findNestedVideoId(root: Record<string, unknown>, depth = 0): string | null {
  if (depth > 5) return null;
  for (const [key, val] of Object.entries(root)) {
    if (key === "video_id" && typeof val === "string") {
      const id = normalizeVideoId(val);
      if (id) return id;
    }
    const rec = asRecord(val);
    if (rec) {
      const found = findNestedVideoId(rec, depth + 1);
      if (found) return found;
    }
    if (Array.isArray(val)) {
      for (const item of val) {
        const itemRec = asRecord(item);
        if (!itemRec) continue;
        const found = findNestedVideoId(itemRec, depth + 1);
        if (found) return found;
      }
    }
  }
  return null;
}