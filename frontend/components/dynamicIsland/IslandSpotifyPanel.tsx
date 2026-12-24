"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CalendarDays,
  ChevronUp,
  Disc3,
  LogOut,
  Music2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Users,
} from "lucide-react";
import { IslandSpotifyJam } from "./IslandSpotifyJam";
import { SPOTIFY_PANEL_ID } from "@/lib/dynamicIsland/islandConstants";
import { islandDragHandle } from "@/lib/dynamicIsland/islandGlass";
import { ISLAND_LAYOUT } from "@/lib/dynamicIsland/islandLayoutIds";
import type { UseIslandStateReturn } from "@/lib/dynamicIsland/useIslandState";
import { MOTION_EASING, MOTION_SPRINGS } from "@/lib/motion/presets";
import { formatPlaybackTime } from "@/lib/spotify/formatPlaybackTime";
import { useSpotifyPlaybackProgress } from "@/lib/spotify/useSpotifyPlaybackProgress";
import { IslandAudioWaveform } from "./IslandAudioWaveform";
import type { IslandUi } from "./islandUiClasses";

type Props = {
  ui: IslandUi;
  state: UseIslandStateReturn;
  contentVariants: ReturnType<
    typeof import("@/lib/dynamicIsland/islandContentVariants").islandContentVariants
  >;
};

type SpotifyDockTab = "player" | "jam";

export function IslandSpotifyPanel({ ui, state, contentVariants }: Props) {
  if (!state.spotify) return null;
  return (
    <IslandSpotifyPanelInner
      ui={ui}
      state={state}
      spotify={state.spotify}
      contentVariants={contentVariants}
    />
  );
}

function IslandSpotifyPanelInner({
  ui,
  state,
  spotify,
  contentVariants,
}: Props & { spotify: NonNullable<UseIslandStateReturn["spotify"]> }) {
  const { textPrimary, muted, ghost, playBtn, focusRing, tone, inset } = ui;
  const { collapseIsland, setMode, reducedMotion, currentUser, selectedFlavorId } = state;
  const [activeTab, setActiveTab] = useState<SpotifyDockTab>("player");

  const { progressMs, durationMs, percent } = useSpotifyPlaybackProgress(spotify.media);
  const handle = islandDragHandle(tone);

  const dockTabs: { id: SpotifyDockTab; label: string; Icon: typeof Disc3 }[] = [
    { id: "player", label: "Reproductor", Icon: Disc3 },
    { id: "jam", label: "Jam", Icon: Users },
  ];

  const activePillBg =
    tone === "night"
      ? "bg-[#141413]/12 text-[#141413]"
      : "bg-white/15 text-[var(--text-sidebar)]";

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
        title="Deslizá hacia abajo o tocá para contraer"
        className="group flex w-full cursor-pointer flex-col items-center gap-2 px-3.5 pb-2 pt-2 touch-manipulation"
        whileTap={reducedMotion ? undefined : { scale: 0.98 }}
        transition={MOTION_SPRINGS.islandPress}
      >
        <span
          className={`h-1 w-9 rounded-full transition-[width] duration-200 group-hover:w-11 ${handle}`}
          aria-hidden
        />
      </motion.button>

      {spotify.engaged ? (
        <div className="flex flex-col gap-2.5 px-3.5 pb-4 pt-0">
          {/* Panel inset que se adapta con spring al cambiar entre Reproductor y Jam */}
          <motion.div
            layout={!reducedMotion}
            transition={MOTION_SPRINGS.islandSquish}
            className={`overflow-hidden rounded-[20px] p-3.5 ${inset}`}
          >
            <AnimatePresence mode="wait" initial={false}>
              {activeTab === "player" ? (
                <motion.div
                  key="spotify-tab-player"
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.985 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.985 }}
                  transition={{ duration: reducedMotion ? 0 : 0.2, ease: MOTION_EASING.editorial }}
                  className="flex flex-col gap-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {spotify.media.albumArt ? (
                      <motion.img
                        layoutId={ISLAND_LAYOUT.spotifyArt}
                        transition={MOTION_SPRINGS.islandSquish}
                        src={spotify.media.albumArt}
                        alt=""
                        className="size-12 shrink-0 rounded-xl object-cover shadow-md"
                      />
                    ) : (
                      <div
                        className={`grid size-12 shrink-0 place-items-center rounded-xl ${
                          tone === "night" ? "bg-black/8" : "bg-white/10"
                        }`}
                      >
                        <Music2 className={`size-5 ${textPrimary}`} strokeWidth={1.8} />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className={`truncate text-[15px] font-extrabold leading-snug ${textPrimary}`}>
                        {spotify.media.title ?? "En reproducción"}
                      </p>
                      <p className={`truncate text-[12px] ${muted}`}>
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
                          className="h-full rounded-full bg-[var(--text-sidebar)] transition-[width] duration-300"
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

                  <div className="flex items-center justify-center gap-5 pt-0.5">
                    <motion.button
                      type="button"
                      onClick={() => void spotify.sendAction("prev")}
                      aria-label="Pista anterior"
                      title="Anterior"
                      whileHover={reducedMotion ? undefined : { scale: 1.08 }}
                      whileTap={reducedMotion ? undefined : { scale: 0.9 }}
                      transition={MOTION_SPRINGS.snappy}
                      className={`grid size-10 cursor-pointer place-items-center rounded-full ${ghost} ${focusRing}`}
                    >
                      <SkipBack className={`size-[1.1rem] ${textPrimary}`} fill="currentColor" />
                    </motion.button>
                    <motion.button
                      type="button"
                      onClick={() => void spotify.sendAction("playpause")}
                      aria-label={spotify.media.playing ? "Pausar" : "Reproducir"}
                      title={spotify.media.playing ? "Pausar" : "Reproducir"}
                      whileHover={reducedMotion ? undefined : { scale: 1.06 }}
                      whileTap={reducedMotion ? undefined : { scale: 0.92 }}
                      transition={MOTION_SPRINGS.snappy}
                      className={`grid size-[3.15rem] cursor-pointer place-items-center rounded-full shadow-md ${playBtn} ${focusRing}`}
                    >
                      {spotify.media.playing ? (
                        <Pause className="size-[1.35rem]" fill="currentColor" />
                      ) : (
                        <Play className="size-[1.35rem] translate-x-0.5" fill="currentColor" />
                      )}
                    </motion.button>
                    <motion.button
                      type="button"
                      onClick={() => void spotify.sendAction("next")}
                      aria-label="Pista siguiente"
                      title="Siguiente"
                      whileHover={reducedMotion ? undefined : { scale: 1.08 }}
                      whileTap={reducedMotion ? undefined : { scale: 0.9 }}
                      transition={MOTION_SPRINGS.snappy}
                      className={`grid size-10 cursor-pointer place-items-center rounded-full ${ghost} ${focusRing}`}
                    >
                      <SkipForward className={`size-[1.1rem] ${textPrimary}`} fill="currentColor" />
                    </motion.button>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="spotify-tab-jam"
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.985 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.985 }}
                  transition={{ duration: reducedMotion ? 0 : 0.2, ease: MOTION_EASING.editorial }}
                  className="space-y-2.5"
                >
                  <div className="flex items-center gap-2">
                    <span className={`grid size-7 place-items-center rounded-lg bg-[#1DB954]/18 text-[#1DB954]`}>
                      <Users className="size-3.5" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <p className={`text-[13px] font-extrabold leading-tight ${textPrimary}`}>
                        Jam con el equipo
                      </p>
                      <p className={`text-[10.5px] leading-tight ${muted}`}>
                        Compartí lo que estás escuchando en tiempo real
                      </p>
                    </div>
                  </div>
                  <IslandSpotifyJam
                    ui={ui}
                    flavorId={selectedFlavorId}
                    currentUser={currentUser}
                    media={spotify.media}
                    engaged={spotify.engaged}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>

          {/* Morphing Dock inferior: conmuta vistas y acciones rápidas */}
          <div className="flex items-center justify-between gap-2 px-0.5">
            <div
              role="tablist"
              aria-label="Vistas del reproductor"
              className="inline-flex items-center gap-1"
            >
              {dockTabs.map(({ id, label, Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(id)}
                    title={label}
                    className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[10.5px] font-bold transition-colors ${focusRing} ${
                      active ? textPrimary : muted
                    }`}
                  >
                    {active ? (
                      <motion.span
                        layoutId="spotify-dock-active"
                        transition={MOTION_SPRINGS.snappy}
                        className={`pointer-events-none absolute inset-0 rounded-full ${activePillBg}`}
                        aria-hidden
                      />
                    ) : null}
                    <Icon className="relative z-10 size-3.5" aria-hidden />
                    <span className="relative z-10">{label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1">
              <motion.button
                type="button"
                onClick={() => setMode("agenda")}
                title="Ir a Agenda"
                aria-label="Ir a Agenda"
                whileTap={reducedMotion ? undefined : { scale: 0.92 }}
                transition={MOTION_SPRINGS.snappy}
                className={`inline-flex size-8 cursor-pointer items-center justify-center rounded-full ${ghost} ${focusRing}`}
              >
                <CalendarDays className="size-3.5" aria-hidden />
              </motion.button>
              {spotify.media.connectedSpotify ? (
                <motion.button
                  type="button"
                  onClick={() => {
                    spotify.disconnectSpotify();
                    collapseIsland();
                  }}
                  title="Desconectar Spotify"
                  aria-label="Desconectar Spotify"
                  whileTap={reducedMotion ? undefined : { scale: 0.92 }}
                  transition={MOTION_SPRINGS.snappy}
                  className={`inline-flex size-8 cursor-pointer items-center justify-center rounded-full ${ghost} ${focusRing}`}
                >
                  <LogOut className="size-3.5" aria-hidden />
                </motion.button>
              ) : null}
              <motion.button
                type="button"
                onClick={collapseIsland}
                title="Contraer reproductor"
                aria-label="Contraer reproductor"
                whileTap={reducedMotion ? undefined : { scale: 0.92 }}
                transition={MOTION_SPRINGS.snappy}
                className={`inline-flex size-8 cursor-pointer items-center justify-center rounded-full ${ghost} ${focusRing}`}
              >
                <ChevronUp className="size-3.5" aria-hidden />
              </motion.button>
            </div>
          </div>

          {spotify.media.notice ? (
            <p
              className={`text-center text-[10px] ${
                tone === "night" ? "text-amber-900" : "text-amber-200"
              }`}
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
            className={`min-h-11 w-full cursor-pointer rounded-2xl bg-[#1DB954] text-sm font-extrabold text-black ${focusRing}`}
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
