"use client";

import { motion } from "framer-motion";
import { Music2, Pause } from "lucide-react";
import { ISLAND_LAYOUT } from "@/lib/dynamicIsland/islandLayoutIds";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import type { UseIslandStateReturn } from "@/lib/dynamicIsland/useIslandState";
import { IslandAudioWaveform } from "./IslandAudioWaveform";
import type { IslandUi } from "./islandUiClasses";

type SpotifyApi = NonNullable<UseIslandStateReturn["spotify"]>;

export function IslandSpotifySatellite({
  spotify,
  onClick,
  ui,
  reducedMotion,
}: {
  spotify: SpotifyApi;
  onClick: () => void;
  ui: IslandUi;
  reducedMotion: boolean;
}) {
  const playing = Boolean(spotify.media.playing);
  const hasArt = Boolean(spotify.media.albumArt);

  return (
    <motion.button
      type="button"
      layoutId={ISLAND_LAYOUT.spotifySatellite}
      layout
      onClick={onClick}
      aria-label={
        spotify.media.title ? `Expandir reproductor: ${spotify.media.title}` : "Reproductor"
      }
      title={spotify.media.title || "En reproducción"}
      whileTap={reducedMotion ? undefined : { scale: 0.94 }}
      transition={MOTION_SPRINGS.islandSquish}
      style={{ boxShadow: ui.pillShadow }}
      className={`dynamic-island-spotify-satellite relative z-20 flex h-11 w-14 shrink-0 cursor-pointer items-center justify-center gap-0.5 overflow-hidden rounded-[22px] touch-manipulation ${ui.focusRing}`}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-40"
        style={
          hasArt
            ? {
                backgroundImage: `url(${spotify.media.albumArt})`,
                backgroundSize: "cover",
                backgroundPosition: "center",
                filter: "blur(10px) saturate(1.15)",
              }
            : undefined
        }
      />
      <span className="relative flex items-center justify-center gap-0.5 px-1">
        {hasArt ? (
          <motion.img
            layoutId={ISLAND_LAYOUT.spotifyArt}
            transition={MOTION_SPRINGS.islandSquish}
            src={spotify.media.albumArt}
            alt=""
            className="size-6 shrink-0 rounded-[5px] object-cover shadow-sm"
          />
        ) : (
          <span className="grid size-6 shrink-0 place-items-center rounded-[5px] bg-[color-mix(in_srgb,var(--text-sidebar)_14%,transparent)]">
            <Music2 className="size-3.5 text-[var(--text-sidebar)]" strokeWidth={2.4} />
          </span>
        )}
        {playing ? (
          <IslandAudioWaveform
            playing
            variant="compact"
            className="text-[var(--text-sidebar)] opacity-70"
          />
        ) : (
          <Pause
            className="size-3 shrink-0 text-[var(--text-sidebar-muted)]"
            strokeWidth={2.8}
          />
        )}
      </span>
    </motion.button>
  );
}