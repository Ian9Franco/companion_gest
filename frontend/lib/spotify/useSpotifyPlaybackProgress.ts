"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { SpotifyMediaState } from "@/components/spotify/SpotifyMediaProvider";

export function useSpotifyPlaybackProgress(media: SpotifyMediaState) {
  const anchorRef = useRef({ progressMs: 0, at: Date.now() });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    anchorRef.current = {
      progressMs: media.progressMs ?? 0,
      at: Date.now(),
    };
  }, [media.progressMs, media.title, media.playing]);

  useEffect(() => {
    if (!media.playing) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [media.playing]);

  return useMemo(() => {
    const durationMs = media.durationMs ?? 0;
    let progressMs = anchorRef.current.progressMs;
    if (media.playing) {
      progressMs += Date.now() - anchorRef.current.at;
    }
    if (durationMs > 0) {
      progressMs = Math.min(Math.max(0, progressMs), durationMs);
    } else {
      progressMs = Math.max(0, progressMs);
    }
    const percent = durationMs > 0 ? (progressMs / durationMs) * 100 : 0;
    void tick;
    return { progressMs, durationMs, percent };
  }, [media.durationMs, media.playing, media.progressMs, tick]);
}