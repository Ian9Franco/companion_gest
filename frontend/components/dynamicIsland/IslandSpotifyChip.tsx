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
  artSize: "sm" | "md" | "inline";
  className?: string;
}) {
  const playing = Boolean(spotify.media.playing);
  const hasArt = Boolean(spotify.media.albumArt);
  const artWidth =
    artSize === "inline" ? "w-9" : artSize === "md" ? "w-10" : "w-7";
  const sizeClasses =
    artSize === "inline"
      ? "h-9 min-w-[5.5rem] max-w-[7rem]"
      : artSize === "md"
        ? "h-10 min-w-[3.75rem] max-w-[4.75rem]"
        : "h-7 min-w-[3.35rem] max-w-[4.25rem]";
  const waveformVariant = artSize === "inline" ? "prominent" : "compact";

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
      className={`keep-light inline-flex shrink-0 cursor-pointer items-stretch overflow-hidden rounded-full bg-[#0a0a0a]/92 p-0 touch-manipulation ring-1 ring-inset ring-white/12 ${focusRing} ${sizeClasses} ${className}`}
    >
      {hasArt ? (
        <motion.img
          layoutId={ISLAND_LAYOUT.spotifyArt}
          transition={MOTION_SPRINGS.islandShell}
          src={spotify.media.albumArt}
          alt=""
          className={`h-full ${artWidth} shrink-0 object-cover`}
        />
      ) : (
        <span
          className={`grid h-full ${artWidth} shrink-0 place-items-center bg-white/10`}
        >
          <Music2 className="size-3 text-white/75" strokeWidth={2.4} />
        </span>
      )}
      <span
        className={`flex min-w-0 flex-1 items-center justify-center ${
          artSize === "inline" ? "px-2" : "justify-end pr-1"
        }`}
      >
        {playing ? (
          <IslandAudioWaveform
            playing
            variant={waveformVariant}
            className="text-white/55"
          />
        ) : (
          <Pause className="size-3 shrink-0 text-white/45" strokeWidth={2.8} />
        )}
      </span>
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
  variant?: "compact" | "prominent" | "inline";
  reducedMotion: boolean;
}) {
  const prominent = variant === "prominent";
  const inline = variant === "inline";
  const sessionActive = spotify.engaged && Boolean(spotify.media.title || spotify.media.playing);

  if (sessionActive) {
    return (
      <NowPlayingPill
        spotify={spotify}
        onClick={onClick}
        focusRing={focusRing}
        reducedMotion={reducedMotion}
        artSize={inline ? "inline" : prominent ? "md" : "sm"}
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