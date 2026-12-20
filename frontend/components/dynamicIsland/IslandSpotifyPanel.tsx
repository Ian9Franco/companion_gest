"use client";

import { motion } from "framer-motion";
import { CalendarDays, LogOut, Music2, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { SpotifyLogo } from "@/components/dashboard/SpotifyLogo";
import { IslandSpotifyJam } from "./IslandSpotifyJam";
import { SPOTIFY_PANEL_ID } from "@/lib/dynamicIsland/islandConstants";
import { ISLAND_LAYOUT } from "@/lib/dynamicIsland/islandLayoutIds";
import type { UseIslandStateReturn } from "@/lib/dynamicIsland/useIslandState";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import { formatPlaybackTime } from "@/lib/spotify/formatPlaybackTime";
import { useSpotifyPlaybackProgress } from "@/lib/spotify/useSpotifyPlaybackProgress";
import { IslandExpandedPanel } from "./IslandExpandedPanel";
import { IslandAudioWaveform } from "./IslandAudioWaveform";
import type { IslandUi } from "./islandUiClasses";

type Props = {
  ui: IslandUi;
  state: UseIslandStateReturn;
  contentVariants: ReturnType<typeof import("@/lib/dynamicIsland/islandContentVariants").islandContentVariants>;
};

export function IslandSpotifyPanel({ ui, state, contentVariants }: Props) {
  const { muted, ghost, focusRing, tone } = ui;
  const { spotify, collapseIsland, setMode, reducedMotion, currentUser, selectedFlavorId } = state;
  if (!spotify) return null;

  const { progressMs, durationMs, percent } = useSpotifyPlaybackProgress(spotify.media);
  const panelTitle = spotify.media.title?.trim() || "En reproducción";
  const panelSubtitle = spotify.media.artist?.trim() || "Reproducción";

  return (
    <IslandExpandedPanel
      id={SPOTIFY_PANEL_ID}
      panelKey="expanded-spotify"
      ariaLabel="Reproductor"
      ui={ui}
      title={panelTitle}
      subtitle={panelSubtitle}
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
        <div className="keep-light space-y-3">
          <div className="relative overflow-hidden rounded-[1.35rem] bg-[#121212] p-4 ring-1 ring-white/10 shadow-[0_20px_50px_rgba(0,0,0,0.35)]">
            {spotify.media.albumArt ? (
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 opacity-35"
                style={{
                  backgroundImage: `url(${spotify.media.albumArt})`,
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                  filter: "blur(28px) saturate(1.2)",
                  transform: "scale(1.15)",
                }}
              />
            ) : null}
            <div className="relative space-y-3.5">
              <div className="flex items-start gap-3">
                {spotify.media.albumArt ? (
                  <motion.img
                    layoutId={ISLAND_LAYOUT.spotifyArt}
                    transition={MOTION_SPRINGS.islandShell}
                    src={spotify.media.albumArt}
                    alt=""
                    className="size-[4.25rem] shrink-0 rounded-lg object-cover shadow-lg"
                  />
                ) : (
                  <div className="grid size-[4.25rem] shrink-0 place-items-center rounded-lg bg-white/10">
                    <Music2 className="size-9 text-white/80" strokeWidth={1.6} />
                  </div>
                )}
                <div className="min-w-0 flex-1 pt-0.5">
                  <p className="text-[15px] font-semibold leading-snug text-white truncate">
                    {spotify.media.title ?? "Spotify"}
                  </p>
                  <p className="text-[13px] text-white/55 truncate">
                    {spotify.media.artist ?? "—"}
                  </p>
                </div>
                {spotify.media.playing ? (
                  <IslandAudioWaveform
                    playing
                    variant="prominent"
                    className="shrink-0 text-[#FF2D55]/85"
                  />
                ) : null}
              </div>

              {durationMs > 0 ? (
                <div>
                  <div
                    className="h-1 w-full overflow-hidden rounded-full bg-white/18"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={durationMs}
                    aria-valuenow={progressMs}
                    aria-label="Progreso de la pista"
                  >
                    <div
                      className="h-full rounded-full bg-white transition-[width] duration-1000 ease-linear"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] font-medium tabular-nums text-white/45">
                    <span>{formatPlaybackTime(progressMs)}</span>
                    <span>-{formatPlaybackTime(Math.max(0, durationMs - progressMs))}</span>
                  </div>
                </div>
              ) : null}

              <div className="flex items-center justify-center gap-5 pt-0.5">
                <button
                  type="button"
                  onClick={() => void spotify.sendAction("prev")}
                  aria-label="Pista anterior"
                  className={`grid size-10 place-items-center rounded-full text-white/90 hover:bg-white/10 cursor-pointer ${focusRing}`}
                >
                  <SkipBack className="size-[1.15rem]" fill="currentColor" />
                </button>
                <button
                  type="button"
                  onClick={() => void spotify.sendAction("playpause")}
                  aria-label={spotify.media.playing ? "Pausar" : "Reproducir"}
                  className={`grid size-[3.25rem] place-items-center rounded-full bg-white text-black cursor-pointer shadow-md ${focusRing}`}
                >
                  {spotify.media.playing ? (
                    <Pause className="size-6" fill="currentColor" />
                  ) : (
                    <Play className="size-6 translate-x-0.5" fill="currentColor" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void spotify.sendAction("next")}
                  aria-label="Pista siguiente"
                  className={`grid size-10 place-items-center rounded-full text-white/90 hover:bg-white/10 cursor-pointer ${focusRing}`}
                >
                  <SkipForward className="size-[1.15rem]" fill="currentColor" />
                </button>
              </div>
            </div>
          </div>

          <IslandSpotifyJam
            ui={ui}
            flavorId={selectedFlavorId}
            currentUser={currentUser}
            media={spotify.media}
            engaged={spotify.engaged}
          />

          {spotify.media.notice && (
            <p
              className={`text-[10px] ${tone === "night" ? "text-amber-800" : "text-amber-200"}`}
            >
              {spotify.media.notice}
            </p>
          )}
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
              Desconectar Spotify
            </button>
          )}
        </div>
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