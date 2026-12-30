"use client";

import { useEffect, useState } from "react";

const cacheByFlavor = new Map<string, Record<string, string>>();
const EMPTY_REELS: Record<string, string> = {};

/**
 * Obtiene en una sola request los últimos Reels cacheados del feed IG por cliente
 * para el flavor activo. Cachea en memoria para transiciones instantáneas.
 */
export function useClientBannerReels(flavorId: string | null | undefined): Record<string, string> {
  const key = flavorId ?? "default";
  const [state, setState] = useState<{ key: string; map: Record<string, string> }>(() => ({
    key,
    map: cacheByFlavor.get(key) ?? EMPTY_REELS,
  }));

  useEffect(() => {
    if (!flavorId) return;
    let cancelled = false;
    fetch("/api/clients/banner-media", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; feedReels?: Record<string, string> } | null) => {
        if (cancelled || !data?.ok || !data.feedReels) return;
        cacheByFlavor.set(key, data.feedReels);
        setState({ key, map: data.feedReels });
      })
      .catch(() => {
        /* keep fallback ASCII water banner */
      });
    return () => {
      cancelled = true;
    };
  }, [flavorId, key]);

  if (state.key === key) return state.map;
  return cacheByFlavor.get(key) ?? EMPTY_REELS;
}
