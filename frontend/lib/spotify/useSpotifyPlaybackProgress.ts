"use client";

import { useEffect, useState } from "react";
import type { SpotifyMediaState } from "@/components/spotify/SpotifyMediaProvider";

/**
 * Calcula el progreso suavizado de reproducción sin leer `ref.current` ni `Date.now()` en render.
 */
export function useSpotifyPlaybackProgress(media: SpotifyMediaState) {
  const durationMs = media.durationMs ?? 0;
  const [progressMs, setProgressMs] = useState(() => media.progressMs ?? 0);

  useEffect(() => {
    const base = media.progressMs ?? 0;
    const anchorAt = Date.now();

    const compute = () => {
      const elapsed = media.playing ? Date.now() - anchorAt : 0;
      const next = Math.max(0, base + elapsed);
      return durationMs > 0 ? Math.min(next, durationMs) : next;
    };

    const initTimer = window.setTimeout(() => setProgressMs(compute()), 0);
    if (!media.playing) {
      return () => window.clearTimeout(initTimer);
    }

    const id = window.setInterval(() => setProgressMs(compute()), 1000);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(id);
    };
  }, [media.progressMs, media.title, media.playing, durationMs]);

  const clamped = durationMs > 0 ? Math.min(Math.max(0, progressMs), durationMs) : Math.max(0, progressMs);
  const percent = durationMs > 0 ? (clamped / durationMs) * 100 : 0;
  return { progressMs: clamped, durationMs, percent };
}
