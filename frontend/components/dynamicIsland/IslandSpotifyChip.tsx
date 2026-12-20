"use client";

import { motion } from "framer-motion";
import { Music2, Pause } from "lucide-react";
import { SpotifyLogo } from "@/components/dashboard/SpotifyLogo";
import { ISLAND_LAYOUT } from "@/lib/dynamicIsland/islandLayoutIds";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import type { UseIslandStateReturn } from "@/lib/dynamicIsland/useIslandState";
import { IslandAudioWaveform } from "./IslandAudioWaveform";

type SpotifyApi = NonNullable<UseIslandStateReturn["spotify"]>;

function NowPlayingPill({
  spotify,
  onClick,
  focusRing,
  reducedMotion,
  artSize,
  className = "",
}: {
  spotify: SpotifyApi;
  onClick: () => void;
  focusRing: string;
  reducedMotion: boolean;
  artSize: "sm" | "md";
  className?: string;
}) {
  const playing = Boolean(spotify.media.playing);
  const hasArt = Boolean(spotify.media.albumArt);
  const artClass = artSize === "md" ? "size-8 rounded-lg" : "size-5 rounded-[4px]";

  return (
    <motion.button
      type="button"
      onClick={onClick}
      aria-label={
        spotify.media.title ? `Reproducción: ${spotify.media.title}` : "Abrir reproductor"
      }
      title={spotify.media.title || "En reproducción"}
      whileHover={reducedMotion ? undefined : { scale: 1.04 }}
      whileTap={reducedMotion ? undefined : { scale: 0.96 }}
      transition={MOTION_SPRINGS.gentle}
      className={`keep-light inline-flex shrink-0 cursor-pointer items-center justify-between gap-1.5 rounded-full bg-[#0a0a0a]/92 touch-manipulation ring-1 ring-inset ring-white/12 ${focusRing} ${
        artSize === "md"
          ? "h-10 min-w-[3.75rem] max-w-[4.75rem] px-1.5"
          : "h-7 min-w-[3.35rem] max-w-[4.25rem] px-1 py-0.5"
      } ${className}`}
    >
      {hasArt ? (
        <motion.img
          layoutId={ISLAND_LAYOUT.spotifyArt}
          transition={MOTION_SPRINGS.islandShell}
          src={spotify.media.albumArt}
          alt=""
          className={`${artClass} shrink-0 object-cover`}
        />
      ) : (
        <span
          className={`grid shrink-0 place-items-center rounded-[4px] bg-white/10 ${artClass}`}
        >
          <Music2 className="size-3 text-white/75" strokeWidth={2.4} />
        </span>
      )}
      {playing ? (
        <IslandAudioWaveform
          playing
          variant="compact"
          className="mr-0.5 text-white/55"
        />
      ) : (
        <Pause className="mr-0.5 size-3 shrink-0 text-white/45" strokeWidth={2.8} />
      )}
    </motion.button>
  );
}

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
  const sessionActive = spotify.engaged && Boolean(spotify.media.title || spotify.media.playing);

  if (sessionActive) {
    return (
      <NowPlayingPill
        spotify={spotify}
        onClick={onClick}
        focusRing={focusRing}
        reducedMotion={reducedMotion}
        artSize={prominent ? "md" : "sm"}
      />
    );
  }

  if (prominent) {
    return (
      <motion.button
        type="button"
        onClick={onClick}
        aria-label="Conectar o abrir Spotify"
        title="Spotify"
        whileHover={reducedMotion ? undefined : { scale: 1.05 }}
        whileTap={reducedMotion ? undefined : { scale: 0.94 }}
        transition={MOTION_SPRINGS.gentle}
        className={`inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full touch-manipulation ${focusRing} h-11 min-w-11 bg-[#1DB954]/18 px-3 ring-1 ring-inset ring-[#1DB954]/45`}
      >
        <SpotifyLogo size={24} className="shrink-0 text-[#1DB954]" />
      </motion.button>
    );
  }

  return (
    <motion.button
      type="button"
      onClick={onClick}
      aria-label="Spotify"
      title="Spotify"
      whileHover={reducedMotion ? undefined : { scale: 1.04 }}
      whileTap={reducedMotion ? undefined : { scale: 0.96 }}
      transition={MOTION_SPRINGS.gentle}
      className={`inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full touch-manipulation ${focusRing}`}
    >
      <SpotifyLogo size={18} className="shrink-0 text-[#1DB954]" />
    </motion.button>
  );
}