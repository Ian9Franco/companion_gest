"use client";

import { useCallback, useEffect, useState } from "react";
import { getArtDateString, type MetaStructureChangeRow } from "@/lib/meta/changeFormat";
import { META_SYNCED_EVENT, readMetaCache, writeMetaCache } from "@/lib/meta/metaCache";
import { fetchMetaHeaderQuickView } from "@/lib/meta/metaStructureChangesQuery";
import { useAppStore } from "@/lib/store";

const HEADER_META_LIMIT = 10;

export function useMetaAdsHeaderQuickView(enabled: boolean) {
  const { activeFlavor } = useAppStore();
  const flavorId = activeFlavor?.id;
  const [rows, setRows] = useState<MetaStructureChangeRow[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (forceRefresh = false) => {
    const todayStr = getArtDateString(0);
    const cacheKey = `header-meta-changes:${flavorId || "default"}:${todayStr}`;
    if (!forceRefresh) {
      const cached = readMetaCache<MetaStructureChangeRow[]>(cacheKey);
      if (cached) {
        setRows(cached.slice(0, HEADER_META_LIMIT));
        return;
      }
    }
    setLoading(true);
    try {
      const next = await fetchMetaHeaderQuickView(HEADER_META_LIMIT, flavorId);
      setRows(next);
      writeMetaCache(cacheKey, next);
    } finally {
      setLoading(false);
    }
  }, [flavorId]);

  useEffect(() => {
    if (!enabled) return;
    const init = window.setTimeout(() => void load(), 0);
    const onSynced = () => void load(true);
    window.addEventListener(META_SYNCED_EVENT, onSynced);
    return () => {
      window.clearTimeout(init);
      window.removeEventListener(META_SYNCED_EVENT, onSynced);
    };
  }, [enabled, load]);

  return { rows, loading };
}