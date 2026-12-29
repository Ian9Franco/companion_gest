"use client";

import { useEffect, useState } from "react";

export interface MetaAdPreviewMediaResult {
  loading: boolean;
  imageUrl: string | null;
  videoUrl: string | null;
  embedIframeSrc: string | null;
  permalinkUrl: string | null;
}

type CachedEntry = Omit<MetaAdPreviewMediaResult, "loading">;

const previewMemoryCache = new Map<string, CachedEntry>();

const EMPTY_RESULT: CachedEntry = {
  imageUrl: null,
  videoUrl: null,
  embedIframeSrc: null,
  permalinkUrl: null,
};

export function useMetaAdPreviewMedia(params: {
  adId?: string;
  creativeId?: string;
  format?: string;
}): MetaAdPreviewMediaResult {
  const { adId, creativeId, format } = params;
  const cacheKey = adId || creativeId ? `${adId ?? ""}:${creativeId ?? ""}` : null;

  const [fetched, setFetched] = useState<{
    key: string | null;
    data: CachedEntry;
  }>({ key: null, data: EMPTY_RESULT });

  useEffect(() => {
    if (!cacheKey) return;
    if (previewMemoryCache.has(cacheKey)) return;

    let cancelled = false;
    const qs = new URLSearchParams();
    if (adId) qs.set("adId", adId);
    if (creativeId) qs.set("creativeId", creativeId);
    if (format) qs.set("format", format);

    void fetch(`/api/meta/ad-preview?${qs.toString()}`, {
      cache: "no-store",
      credentials: "same-origin",
    })
      .then((res) => (res.ok ? res.json() : EMPTY_RESULT))
      .then((json: Partial<CachedEntry>) => {
        const entry: CachedEntry = {
          imageUrl: typeof json.imageUrl === "string" ? json.imageUrl : null,
          videoUrl: typeof json.videoUrl === "string" ? json.videoUrl : null,
          embedIframeSrc:
            typeof json.embedIframeSrc === "string" ? json.embedIframeSrc : null,
          permalinkUrl:
            typeof json.permalinkUrl === "string" ? json.permalinkUrl : null,
        };
        previewMemoryCache.set(cacheKey, entry);
        if (!cancelled) setFetched({ key: cacheKey, data: entry });
      })
      .catch(() => {
        if (!cancelled) setFetched({ key: cacheKey, data: EMPTY_RESULT });
      });

    return () => {
      cancelled = true;
    };
  }, [cacheKey, adId, creativeId, format]);

  if (!cacheKey) {
    return { loading: false, ...EMPTY_RESULT };
  }

  const cached = previewMemoryCache.get(cacheKey);
  if (cached) {
    return { loading: false, ...cached };
  }

  if (fetched.key === cacheKey) {
    return { loading: false, ...fetched.data };
  }

  return { loading: true, ...EMPTY_RESULT };
}
