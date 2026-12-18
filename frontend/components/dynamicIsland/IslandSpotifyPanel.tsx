"use client";

import { motion } from "framer-motion";
import { CalendarDays, LogOut, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { MusicEqualizer } from "@/components/dashboard/MusicEqualizer";
import { SpotifyLogo } from "@/components/dashboard/SpotifyLogo";
import { SPOTIFY_PANEL_ID } from "@/lib/dynamicIsland/islandConstants";
import { ISLAND_LAYOUT } from "@/lib/dynamicIsland/islandLayoutIds";
import type { UseIslandStateReturn } from "@/lib/dynamicIsland/useIslandState";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import { IslandExpandedPanel } from "./IslandExpandedPanel";
import type { IslandUi } from "./islandUiClasses";

type Props = {
  ui: IslandUi;
  state: UseIslandStateReturn;
  contentVariants: ReturnType<typeof import("@/lib/dynamicIsland/islandContentVariants").islandContentVariants>;
};

export function IslandSpotifyPanel({ ui, state, contentVariants }: Props) {
  const { textPrimary, muted, ghost, playBtn, focusRing, tone } = ui;
  const { spotify, collapseIsland, setMode, reducedMotion } = state;
  if (!spotify) return null;

  return (
    <IslandExpandedPanel
      id={SPOTIFY_PANEL_ID}
      panelKey="expanded-spotify"
      ariaLabel="Spotify"
      ui={ui}
      title="Spotify"
      subtitle={spotify.media.artist ?? "Conectá tu cuenta"}
      onCollapse={collapseIsland}
      reducedMotion={Boolean(reducedMotion)}
      contentVariants={contentVariants}
      trailing={
        <button
          type="button"
          onClick={() => setMode("agenda")}
          aria-label="Cambiar a agenda"
          title="Agenda"
          className={`inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2.5 text-[10px] font-bold touch-manipulation ${ghost} ${focusRing}`}
        >
          <CalendarDays className="size-3.5" />
          <span className="hidden sm:inline">Agenda</span>
        </button>
      }
    >
      {spotify.engaged ? (
        <>
          <div className="flex gap-3.5 items-center">
            {spotify.media.albumArt ? (
              <motion.img
                layoutId={ISLAND_LAYOUT.spotifyArt}
                transition={MOTION_SPRINGS.islandShell}
                src={spotify.media.albumArt}
                alt=""
                className="size-[4.75rem] rounded-2xl object-cover shrink-0 shadow-lg"
              />
            ) : (
              <SpotifyLogo size={48} className="text-[#1DB954] shrink-0" />
            )}
            <div className="min-w-0 flex-1">
              <p className={`text-sm font-extrabold truncate ${textPrimary}`}>
                {spotify.media.title ?? "Spotify"}
              </p>
              <p className={`text-xs truncate ${muted}`}>{spotify.media.artist ?? "—"}</p>
              {spotify.media.playing && (
                <MusicEqualizer className="text-[#1DB954] mt-2" />
              )}
            </div>
          </div>
          {spotify.media.notice && (
            <p
              className={`text-[10px] ${tone === "night" ? "text-amber-800" : "text-amber-200"}`}
            >
              {spotify.media.notice}
            </p>
          )}
          <div className="flex items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => void spotify.sendAction("prev")}
              aria-label="Pista anterior"
              className={`grid size-10 place-items-center rounded-full ${ghost} cursor-pointer ${focusRing}`}
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => void spotify.sendAction("playpause")}
              aria-label={spotify.media.playing ? "Pausar" : "Reproducir"}
              className={`grid size-12 place-items-center rounded-full ${playBtn} cursor-pointer ${focusRing}`}
            >
              {spotify.media.playing ? (
                <Pause className="w-5 h-5" />
              ) : (
                <Play className="w-5 h-5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void spotify.sendAction("next")}
              aria-label="Pista siguiente"
              className={`grid size-10 place-items-center rounded-full ${ghost} cursor-pointer ${focusRing}`}
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>
          {spotify.media.connectedSpotify && (
            <button
              type="button"
              onClick={() => {
                spotify.disconnectSpotify();
                collapseIsland();
              }}
              className={`w-full flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-[11px] font-bold ${ghost} cursor-pointer ${focusRing}`}
            >
              <LogOut className="w-3.5 h-3.5" />
              Desconectar
            </button>
          )}
        </>
      ) : spotify.spotifyClientId ? (
        <>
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
        </>
      ) : (
        <p className={`text-xs leading-relaxed ${muted}`}>
          Configurá{" "}
          <code className="text-[10px]">NEXT_PUBLIC_SPOTIFY_CLIENT_ID</code> para habilitar la
          conexión.
        </p>
      )}
    </IslandExpandedPanel>
  );
}