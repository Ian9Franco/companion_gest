"use client";

import { useCallback, useEffect, useState } from "react";
import { getArtDateString, type MetaStructureChangeRow } from "@/lib/meta/changeFormat";
import { META_SYNCED_EVENT, readMetaCache, writeMetaCache } from "@/lib/meta/metaCache";
import { fetchMetaHeaderQuickView } from "@/lib/meta/metaStructureChangesQuery";

const HEADER_META_LIMIT = 10;

export function useMetaAdsHeaderQuickView(enabled: boolean) {
  const [rows, setRows] = useState<MetaStructureChangeRow[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (forceRefresh = false) => {
    const todayStr = getArtDateString(0);
    const cacheKey = `header-meta-changes:${todayStr}`;
    if (!forceRefresh) {
      const cached = readMetaCache<MetaStructureChangeRow[]>(cacheKey);
      if (cached) {
        setRows(cached.slice(0, HEADER_META_LIMIT));
        return;
      }
    }
    setLoading(true);
    try {
      const next = await fetchMetaHeaderQuickView(HEADER_META_LIMIT);
      setRows(next);
      writeMetaCache(cacheKey, next);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void load();
    const onSynced = () => void load(true);
    window.addEventListener(META_SYNCED_EVENT, onSynced);
    return () => window.removeEventListener(META_SYNCED_EVENT, onSynced);
  }, [enabled, load]);

  return { rows, loading };
}