"use client";

import { motion } from "framer-motion";
import { CalendarDays, LogOut, Music2, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { IslandSpotifyJam } from "./IslandSpotifyJam";
import { SPOTIFY_PANEL_ID } from "@/lib/dynamicIsland/islandConstants";
import { islandDragHandle } from "@/lib/dynamicIsland/islandGlass";
import { ISLAND_LAYOUT } from "@/lib/dynamicIsland/islandLayoutIds";
import type { UseIslandStateReturn } from "@/lib/dynamicIsland/useIslandState";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import { formatPlaybackTime } from "@/lib/spotify/formatPlaybackTime";
import { useSpotifyPlaybackProgress } from "@/lib/spotify/useSpotifyPlaybackProgress";
import { IslandAudioWaveform } from "./IslandAudioWaveform";
import type { IslandUi } from "./islandUiClasses";

type Props = {
  ui: IslandUi;
  state: UseIslandStateReturn;
  contentVariants: ReturnType<typeof import("@/lib/dynamicIsland/islandContentVariants").islandContentVariants>;
};

export function IslandSpotifyPanel({ ui, state, contentVariants }: Props) {
  const { textPrimary, muted, ghost, playBtn, focusRing, tone, inset } = ui;
  const { spotify, collapseIsland, setMode, reducedMotion, currentUser, selectedFlavorId } = state;
  if (!spotify) return null;

  const { progressMs, durationMs, percent } = useSpotifyPlaybackProgress(spotify.media);
  const handle = islandDragHandle(tone);

  return (
    <motion.div
      id={SPOTIFY_PANEL_ID}
      key="expanded-spotify"
      role="dialog"
      aria-label="Reproductor"
      variants={contentVariants}
      initial="enter"
      animate="center"
      exit="exit"
      data-dynamic-island-panel
      className="flex w-full min-w-0 flex-col"
    >
      <motion.button
        type="button"
        onClick={collapseIsland}
        aria-label="Contraer isla"
        className="flex w-full cursor-pointer flex-col items-center gap-2 px-3.5 pb-2 pt-2 touch-manipulation"
        whileTap={reducedMotion ? undefined : { scale: 0.98 }}
        transition={MOTION_SPRINGS.islandPress}
      >
        <span className={`h-1 w-9 rounded-full ${handle}`} aria-hidden />
      </motion.button>

      {spotify.engaged ? (
        <div className="flex flex-col gap-3 px-4 pb-5 pt-0">
          <div className="flex items-center gap-3 min-w-0">
            {spotify.media.albumArt ? (
              <motion.img
                layoutId={ISLAND_LAYOUT.spotifyArt}
                transition={MOTION_SPRINGS.islandSquish}
                src={spotify.media.albumArt}
                alt=""
                className="size-11 shrink-0 rounded-lg object-cover shadow-md"
              />
            ) : (
              <div
                className={`grid size-11 shrink-0 place-items-center rounded-lg ${inset}`}
              >
                <Music2 className={`size-5 ${textPrimary}`} strokeWidth={1.8} />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className={`text-[15px] font-extrabold leading-snug truncate ${textPrimary}`}>
                {spotify.media.title ?? "En reproducción"}
              </p>
              <p className={`text-[12px] truncate ${muted}`}>
                {spotify.media.artist ?? "—"}
              </p>
            </div>
            {spotify.media.playing ? (
              <IslandAudioWaveform
                playing
                variant="prominent"
                className="shrink-0 text-[color-mix(in_srgb,var(--ui-accent,#e11d48)_72%,var(--text-sidebar))]"
              />
            ) : null}
          </div>

          {durationMs > 0 ? (
            <div>
              <div
                className={`h-1.5 w-full overflow-hidden rounded-full ${ui.progressTrack}`}
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={durationMs}
                aria-valuenow={progressMs}
                aria-label="Progreso de la pista"
              >
                <div
                  className="h-full rounded-full bg-[var(--text-sidebar)]"
                  style={{ width: `${percent}%` }}
                />
              </div>
              <div
                className={`mt-1.5 flex items-center justify-between text-[11px] font-semibold tabular-nums ${muted}`}
              >
                <span>{formatPlaybackTime(progressMs)}</span>
                <span>-{formatPlaybackTime(Math.max(0, durationMs - progressMs))}</span>
              </div>
            </div>
          ) : null}

          <div className="flex items-center justify-center gap-5 py-1">
            <button
              type="button"
              onClick={() => void spotify.sendAction("prev")}
              aria-label="Pista anterior"
              className={`grid size-10 place-items-center rounded-full ${ghost} cursor-pointer ${focusRing}`}
            >
              <SkipBack className={`size-[1.1rem] ${textPrimary}`} fill="currentColor" />
            </button>
            <button
              type="button"
              onClick={() => void spotify.sendAction("playpause")}
              aria-label={spotify.media.playing ? "Pausar" : "Reproducir"}
              className={`grid size-[3.15rem] place-items-center rounded-full ${playBtn} cursor-pointer shadow-md ${focusRing}`}
            >
              {spotify.media.playing ? (
                <Pause className="size-[1.35rem]" fill="currentColor" />
              ) : (
                <Play className="size-[1.35rem] translate-x-0.5" fill="currentColor" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void spotify.sendAction("next")}
              aria-label="Pista siguiente"
              className={`grid size-10 place-items-center rounded-full ${ghost} cursor-pointer ${focusRing}`}
            >
              <SkipForward className={`size-[1.1rem] ${textPrimary}`} fill="currentColor" />
            </button>
          </div>

          <div className={`rounded-2xl p-3 ${inset}`}>
            <IslandSpotifyJam
              ui={ui}
              flavorId={selectedFlavorId}
              currentUser={currentUser}
              media={spotify.media}
              engaged={spotify.engaged}
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setMode("agenda")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[10px] font-bold ${ghost} cursor-pointer ${focusRing}`}
            >
              <CalendarDays className="size-3.5" />
              Agenda
            </button>
            {spotify.media.connectedSpotify ? (
              <button
                type="button"
                onClick={() => {
                  spotify.disconnectSpotify();
                  collapseIsland();
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[10px] font-bold ${ghost} cursor-pointer ${focusRing}`}
              >
                <LogOut className="size-3.5" />
                Desconectar
              </button>
            ) : null}
          </div>

          {spotify.media.notice ? (
            <p
              className={`text-center text-[10px] ${tone === "night" ? "text-amber-900" : "text-amber-200"}`}
            >
              {spotify.media.notice}
            </p>
          ) : null}
        </div>
      ) : spotify.spotifyClientId ? (
        <div className="space-y-3 px-4 pb-5">
          <p className={`text-xs leading-relaxed ${muted}`}>
            Conectá tu cuenta para reproducir y controlar música desde el header.
          </p>
          <button
            type="button"
            onClick={spotify.connectSpotify}
            className={`w-full min-h-11 rounded-2xl bg-[#1DB954] text-black text-sm font-extrabold cursor-pointer ${focusRing}`}
          >
            Conectar Spotify
          </button>
        </div>
      ) : (
        <p className={`px-4 pb-5 text-xs leading-relaxed ${muted}`}>
          Configurá{" "}
          <code className="text-[10px]">NEXT_PUBLIC_SPOTIFY_CLIENT_ID</code> para habilitar la
          conexión.
        </p>
      )}
    </motion.div>
  );
}