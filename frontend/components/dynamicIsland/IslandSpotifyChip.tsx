"use client";

import { motion } from "framer-motion";
import { SpotifyLogo } from "@/components/dashboard/SpotifyLogo";
import { ISLAND_LAYOUT } from "@/lib/dynamicIsland/islandLayoutIds";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import type { UseIslandStateReturn } from "@/lib/dynamicIsland/useIslandState";

type SpotifyApi = NonNullable<UseIslandStateReturn["spotify"]>;

export function IslandSpotifyChip({
  spotify,
  onClick,
  focusRing,
  variant = "compact",
  reducedMotion,
}: {
  spotify: SpotifyApi;
  onClick: () => void;
  focusRing: string;
  variant?: "compact" | "prominent";
  reducedMotion: boolean;
}) {
  const prominent = variant === "prominent";

  return (
    <motion.button
      type="button"
      onClick={onClick}
      aria-label={
        spotify.media.title ? `Abrir Spotify: ${spotify.media.title}` : "Abrir Spotify"
      }
      title={spotify.media.title || "Spotify"}
      whileHover={reducedMotion ? undefined : { scale: 1.05 }}
      whileTap={reducedMotion ? undefined : { scale: 0.94 }}
      transition={MOTION_SPRINGS.gentle}
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full touch-manipulation ${focusRing} ${
        prominent
          ? "h-11 min-w-11 bg-[#1DB954]/18 px-3.5 ring-1 ring-inset ring-[#1DB954]/45"
          : "max-lg:min-h-11 max-lg:min-w-11 px-2 lg:h-9 lg:px-2.5"
      }`}
    >
      <SpotifyLogo
        size={prominent ? 24 : 18}
        className="shrink-0 text-[#1DB954]"
      />
      {spotify.media.albumArt ? (
        <motion.img
          layoutId={ISLAND_LAYOUT.spotifyArt}
          transition={MOTION_SPRINGS.islandShell}
          src={spotify.media.albumArt}
          alt=""
          className={
            prominent
              ? "size-8 shrink-0 rounded-lg object-cover shadow-md"
              : "size-6 shrink-0 rounded-md object-cover"
          }
        />
      ) : null}
    </motion.button>
  );
}