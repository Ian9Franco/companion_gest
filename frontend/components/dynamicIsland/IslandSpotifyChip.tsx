"use client";

import { motion } from "framer-motion";
import { Pause } from "lucide-react";
import { SpotifyLogo } from "@/components/dashboard/SpotifyLogo";
import { ISLAND_LAYOUT } from "@/lib/dynamicIsland/islandLayoutIds";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import type { UseIslandStateReturn } from "@/lib/dynamicIsland/useIslandState";
import { IslandAudioWaveform } from "./IslandAudioWaveform";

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
  const playing = Boolean(spotify.media.playing);
  const hasArt = Boolean(spotify.media.albumArt);

  if (prominent) {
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
        className={`inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full touch-manipulation ${focusRing} h-11 min-w-11 bg-[#1DB954]/18 px-3.5 ring-1 ring-inset ring-[#1DB954]/45`}
      >
        <SpotifyLogo size={24} className="shrink-0 text-[#1DB954]" />
        {hasArt ? (
          <motion.img
            layoutId={ISLAND_LAYOUT.spotifyArt}
            transition={MOTION_SPRINGS.islandShell}
            src={spotify.media.albumArt}
            alt=""
            className="size-8 shrink-0 rounded-lg object-cover shadow-md"
          />
        ) : null}
      </motion.button>
    );
  }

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
      className={`keep-light inline-flex h-7 shrink-0 cursor-pointer items-center justify-between gap-1.5 rounded-full bg-[#0a0a0a]/92 px-1 py-0.5 touch-manipulation ring-1 ring-inset ring-white/12 ${focusRing} ${
        hasArt ? "min-w-[3.35rem] max-w-[4.25rem]" : "min-w-9 px-2"
      }`}
    >
      {hasArt ? (
        <motion.img
          layoutId={ISLAND_LAYOUT.spotifyArt}
          transition={MOTION_SPRINGS.islandShell}
          src={spotify.media.albumArt}
          alt=""
          className="size-5 shrink-0 rounded-[4px] object-cover"
        />
      ) : (
        <SpotifyLogo size={16} className="shrink-0 text-[#1DB954]" />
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