"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  Clock,
  Disc3,
  Loader2,
  LogOut,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from "lucide-react";
import { useAppStore } from "@/lib/store";
import {
  CLIENT_PALETTES,
  TASK_STATUS_META,
  type TaskItem,
} from "@/lib/types";
import { AvatarStack } from "@/components/ui/AvatarStack";
import { MOTION_SPRINGS, POPOVER_VARIANTS } from "@/lib/motion/presets";
import { sparkleOnCompletion } from "@/lib/seasonalEvents";
import { trackButtonEdge } from "@/lib/trackButtonEdge";
import { useMetaSyncOptional } from "@/components/meta/MetaSyncProvider";
import { useSpotifyMediaOptional } from "@/components/spotify/SpotifyMediaProvider";
import {
  resolveIslandPrimaryMode,
  shouldShowMetaEqPeek,
} from "@/lib/dynamicIsland/islandPriority";
import {
  islandDivider,
  islandGhostButton,
  islandGlassTone,
  islandInsetSurface,
  islandPillSurface,
  islandPlayButton,
  islandPopoverSurface,
  islandLinkText,
  islandProgressTrack,
  islandSoftAction,
  islandTaskCountBadge,
  islandTextFaint,
  islandTextMuted,
  islandTimeText,
} from "@/lib/dynamicIsland/islandGlass";
import { useIslandPopoverLayout } from "@/lib/dynamicIsland/useIslandPopoverLayout";
import { MusicEqualizer } from "@/components/dashboard/MusicEqualizer";
import { SpotifyLogo } from "@/components/dashboard/SpotifyLogo";

const MONTH_SHORT_ES = [
  "ene", "feb", "mar", "abr", "may", "jun",
  "jul", "ago", "sep", "oct", "nov", "dic",
];

function isTaskForToday(task: TaskItem, now: Date): boolean {
  const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate(),
  ).padStart(2, "0")}`;
  if (task.dueDate?.slice(0, 10) === iso) return true;
  const daysFromStart = Math.round(
    (Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) -
      Date.UTC(task.planYear, task.planMonth, task.planDay)) /
      86_400_000,
  );
  return (
    task.planDay > 0 &&
    daysFromStart >= 0 &&
    daysFromStart < Math.max(1, task.durationDays || 1)
  );
}

function SpotifyConnectPanel({
  tone,
  onClose,
}: {
  tone: ReturnType<typeof islandGlassTone>;
  onClose: () => void;
}) {
  const spotify = useSpotifyMediaOptional();
  if (!spotify) return null;

  const muted = islandTextMuted(tone);
  const faint = islandTextFaint(tone);
  const ghost = islandGhostButton(tone);
  const playBtn = islandPlayButton(tone);
  const divider = islandDivider(tone);

  return (
    <motion.div
      key="spotify-panel"
      variants={POPOVER_VARIANTS}
      initial="hidden"
      animate="visible"
      exit="exit"
      className={`rounded-[24px] p-4 space-y-3 max-h-[min(70vh,28rem)] overflow-y-auto ${islandPopoverSurface(tone)}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="grid size-10 min-h-10 min-w-10 shrink-0 place-items-center rounded-full bg-[#1DB954]/15 border border-[#1DB954]/35">
            <SpotifyLogo size={22} className="text-[#1DB954]" title="Spotify" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-extrabold">Spotify</p>
            <p className={`text-[11px] ${muted}`}>Música en el header</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className={`grid size-9 min-h-9 min-w-9 place-items-center rounded-xl ${ghost} cursor-pointer`}
          aria-label="Cerrar"
        >
          ✕
        </button>
      </div>

      {spotify.media.connectedSpotify ? (
        <>
          <div className="flex gap-3">
            {spotify.media.albumArt ? (
              <img
                src={spotify.media.albumArt}
                alt=""
                className="size-16 rounded-xl object-cover shrink-0"
              />
            ) : (
              <span className="size-16 rounded-xl bg-[#1DB954]/20 grid place-items-center text-[#1DB954]">
                <Disc3 className="w-8 h-8" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-extrabold truncate">{spotify.media.title ?? "Spotify"}</p>
              <p className={`text-xs truncate ${muted}`}>{spotify.media.artist ?? "—"}</p>
              {spotify.media.deviceName && (
                <p className={`text-[10px] mt-1 truncate ${faint}`}>{spotify.media.deviceName}</p>
              )}
            </div>
          </div>
          {spotify.media.notice && (
            <p className="text-[10px] text-amber-600">{spotify.media.notice}</p>
          )}
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => void spotify.sendAction("prev")}
              className={`grid size-9 min-h-9 min-w-9 place-items-center rounded-full ${ghost} cursor-pointer`}
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => void spotify.sendAction("playpause")}
              className={`grid size-11 min-h-11 min-w-11 place-items-center rounded-full ${playBtn} cursor-pointer`}
            >
              {spotify.media.playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={() => void spotify.sendAction("next")}
              className={`grid size-9 min-h-9 min-w-9 place-items-center rounded-full ${ghost} cursor-pointer`}
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={spotify.disconnectSpotify}
            className={`w-full flex items-center justify-center gap-1.5 rounded-xl py-2.5 min-h-9 text-[11px] font-bold ${ghost} cursor-pointer`}
          >
            <LogOut className="w-3.5 h-3.5" />
            Desconectar Spotify
          </button>
        </>
      ) : (
        <>
          {spotify.spotifyClientId ? (
            <>
              <p className={`text-xs ${muted}`}>
                Conectá tu cuenta para ver la reproducción en vivo y controlar play/pausa desde el
                header.
              </p>
              <button
                type="button"
                onClick={spotify.connectSpotify}
                className="w-full min-h-10 rounded-xl bg-[#1DB954] text-black py-2.5 text-xs font-extrabold cursor-pointer"
              >
                Conectar Spotify
              </button>
            </>
          ) : (
            <p className={`text-xs leading-relaxed ${muted}`}>
              Configurá{" "}
              <code className="text-[10px] opacity-90">NEXT_PUBLIC_SPOTIFY_CLIENT_ID</code> en el
              entorno, o guardá un Client ID desde la barra lateral, para habilitar la conexión.
            </p>
          )}
          {spotify.askClientId && (
            <div className={`rounded-xl p-2.5 space-y-2 ${islandInsetSurface(tone)}`}>
              <input
                value={spotify.clientIdDraft}
                onChange={(e) => spotify.setClientIdDraft(e.target.value)}
                placeholder="Client ID de Spotify App..."
                className={`w-full rounded-lg px-2 py-1.5 text-xs bg-transparent border ${divider} focus:outline-none`}
              />
              <button
                type="button"
                onClick={spotify.saveCustomClientIdAndLogin}
                className="w-full min-h-9 rounded-lg bg-[#1DB954] text-black text-[11px] font-bold cursor-pointer"
              >
                Guardar y conectar
              </button>
            </div>
          )}
        </>
      )}
    </motion.div>
  );
}

/**
 * Dynamic Island in the header: live Meta sync, Spotify, and today's agenda on every tab.
 */
export function TodayDynamicIsland() {
  const { tasks, clients, members, currentUser, updateTaskStatus, resolvedTheme } = useAppStore();
  const metaSync = useMetaSyncOptional();
  const spotify = useSpotifyMediaOptional();

  const [open, setOpen] = useState(false);
  const [spotifyExpanded, setSpotifyExpanded] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());
  const [portalReady, setPortalReady] = useState(false);
  const anchorRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const tone = islandGlassTone(resolvedTheme);
  const muted = islandTextMuted(tone);
  const faint = islandTextFaint(tone);
  const ghost = islandGhostButton(tone);
  const inset = islandInsetSurface(tone);
  const progressTrack = islandProgressTrack(tone);
  const divider = islandDivider(tone);
  const pillSurface = islandPillSurface(tone);
  const timeText = islandTimeText(tone);
  const linkText = islandLinkText(tone);
  const countBadge = islandTaskCountBadge(tone);
  const softAction = islandSoftAction(tone);

  const metaStatus = metaSync?.progress.status ?? "idle";
  const spotifyEngaged = Boolean(spotify?.engaged);

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useEffect(() => {
    const tick = window.setInterval(() => {
      if (document.visibilityState === "visible") setNow(new Date());
    }, 30_000);
    return () => window.clearInterval(tick);
  }, []);

  const archivedIds = useMemo(
    () => new Set(clients.filter((c) => c.archivedAt).map((c) => c.id)),
    [clients],
  );

  const myTodayTasks = useMemo(() => {
    if (!currentUser) return [] as TaskItem[];
    return tasks
      .filter(
        (t) =>
          t.status !== "finalizada" &&
          t.status !== "descartada" &&
          (!t.clientId || !archivedIds.has(t.clientId)) &&
          t.assigneeIds.includes(currentUser.id) &&
          isTaskForToday(t, now),
      )
      .sort((a, b) => (a.startTime || "23:59").localeCompare(b.startTime || "23:59"));
  }, [tasks, archivedIds, currentUser, now]);

  const hasTasks = myTodayTasks.length > 0;

  const primaryMode = resolveIslandPrimaryMode({
    metaStatus,
    spotifyEngaged,
    hasTodayTasks: hasTasks,
  });

  const doneCount = myTodayTasks.filter((t) => t.status === "completada").length;
  const nextTask =
    myTodayTasks.find((t) => t.status !== "completada") ?? myTodayTasks[0];
  const nextAssignees = nextTask
    ? members.filter((m) => nextTask.assigneeIds.includes(m.id))
    : [];

  const dateLabel = `${now.getDate()} ${MONTH_SHORT_ES[now.getMonth()]}`;
  const timeLabel = `${String(now.getHours()).padStart(2, "0")}:${String(
    now.getMinutes(),
  ).padStart(2, "0")}`;

  const metaRunning = primaryMode === "meta-sync" && metaSync;
  const metaDone = primaryMode === "meta-done" && metaSync;
  const spotifyPrimary = primaryMode === "spotify" && spotify;
  const eqPeek = shouldShowMetaEqPeek({
    metaStatus,
    spotifyEngaged,
    hasTodayTasks: hasTasks,
  });

  const showAgendaPopover =
    Boolean(currentUser) && open && !metaRunning && !metaDone && !spotifyPrimary;
  const showSpotifyPopover = Boolean(currentUser && spotifyExpanded && spotify);
  const popoverOpen = showAgendaPopover || showSpotifyPopover;
  const popoverLayout = useIslandPopoverLayout(anchorRef, popoverOpen);

  useEffect(() => {
    if (!popoverOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (anchorRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setOpen(false);
      setSpotifyExpanded(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setSpotifyExpanded(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [popoverOpen]);

  const islandWide =
    metaRunning || metaDone || spotifyPrimary || hasTasks || spotifyExpanded;

  const showSpotifyConnectChip =
    Boolean(spotify) && !spotify!.media.connectedSpotify && !spotifyPrimary;

  const onIslandClick = () => {
    if (metaRunning || metaDone) return;
    if (spotifyPrimary) {
      setSpotifyExpanded((e) => !e);
      setOpen(false);
      return;
    }
    setSpotifyExpanded(false);
    setOpen((o) => !o);
  };

  const progress = metaSync?.progress;
  const metaIndex =
    progress && progress.total > 0
      ? Math.min(progress.completed + (metaRunning ? 1 : 0), progress.total)
      : 0;

  const pillMotionKey = metaRunning
    ? "meta-sync"
    : metaDone
      ? "meta-done"
      : spotifyPrimary
        ? "spotify"
        : hasTasks
          ? "today-tasks"
          : "today-rest";

  if (!currentUser) return null;

  return (
    <>
      <motion.div
        ref={anchorRef}
        layout
        transition={MOTION_SPRINGS.gentle}
        className={`relative z-40 flex min-w-0 w-full max-w-full justify-center ${
          islandWide
            ? "md:flex-1 md:max-w-lg xl:max-w-xl"
            : "shrink md:shrink-0 md:max-w-md"
        }`}
      >
        <motion.div
          layout
          transition={MOTION_SPRINGS.gentle}
          className={`${pillSurface} relative flex min-h-10 max-w-full items-center rounded-[22px] ${
            islandWide ? "w-full px-2.5 sm:px-3 py-1.5" : "w-full sm:w-auto px-3 py-1.5"
          }`}
        >
          <button
            type="button"
            onClick={onIslandClick}
            onPointerMove={trackButtonEdge}
            className="flex flex-1 min-w-0 items-center gap-2 text-left cursor-pointer min-h-9"
            aria-expanded={popoverOpen}
          >
            <AnimatePresence mode="popLayout" initial={false}>
              {metaRunning && progress ? (
                <motion.div
                  key="meta-sync"
                  layout
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={MOTION_SPRINGS.gentle}
                  className="flex w-full min-w-0 flex-col gap-1.5 py-0.5"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin text-[var(--ui-accent)]" />
                    <span className="text-[11px] font-bold truncate">
                      Meta · {progress.currentClientName || "…"} ({metaIndex}/{progress.total})
                    </span>
                    <span className={`text-[10px] font-mono font-bold tabular-nums shrink-0 ${muted}`}>
                      {progress.percent}%
                    </span>
                    {eqPeek && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSpotifyExpanded((v) => !v);
                          setOpen(false);
                        }}
                        title="Vista previa de Spotify"
                        className="ml-auto text-[#1DB954] cursor-pointer min-h-9 min-w-9 grid place-items-center"
                      >
                        <MusicEqualizer />
                      </button>
                    )}
                  </div>
                  <motion.div
                    className={`h-1 w-full rounded-full overflow-hidden ${progressTrack}`}
                    layout
                  >
                    <motion.div
                      className="h-full rounded-full bg-[var(--ui-accent)]"
                      initial={false}
                      animate={{ width: `${progress.percent}%` }}
                      transition={MOTION_SPRINGS.gentle}
                    />
                  </motion.div>
                </motion.div>
              ) : metaDone && progress ? (
                <motion.div
                  key="meta-done"
                  layout
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex items-center gap-2 text-[11px] font-bold text-[#4ADE80]"
                >
                  <Check className="w-3.5 h-3.5" />
                  Meta actualizado · {progress.succeededCount}/{progress.total}
                </motion.div>
              ) : spotifyPrimary ? (
                <motion.div
                  key="spotify-compact"
                  layout
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex w-full min-w-0 items-center gap-2"
                >
                  {spotify!.media.albumArt ? (
                    <img
                      src={spotify!.media.albumArt}
                      alt=""
                      className="size-7 rounded-lg object-cover shrink-0"
                    />
                  ) : (
                    <span className="size-7 rounded-lg bg-[#1DB954]/25 text-[#1DB954] grid place-items-center shrink-0">
                      <Disc3 className="w-4 h-4" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold truncate">
                      {spotify!.media.title ?? "Spotify"}
                    </p>
                    {spotify!.media.artist && (
                      <p className={`text-[10px] truncate ${muted}`}>{spotify!.media.artist}</p>
                    )}
                  </div>
                  {spotify!.media.playing ? (
                    <MusicEqualizer className="text-[#1DB954] shrink-0" />
                  ) : null}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void spotify!.sendAction("playpause");
                    }}
                    className={`grid size-9 min-h-9 min-w-9 place-items-center rounded-full shrink-0 cursor-pointer ${ghost}`}
                    title={spotify!.media.playing ? "Pausar" : "Reproducir"}
                  >
                    {spotify!.media.playing ? (
                      <Pause className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                  </button>
                </motion.div>
              ) : hasTasks ? (
                <motion.div
                  key={pillMotionKey}
                  layout
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={MOTION_SPRINGS.gentle}
                  className="flex w-full min-w-0 items-center gap-1.5 sm:gap-2"
                >
                  <span
                    className={`inline-flex items-center gap-1 rounded-xl px-1.5 sm:px-2 py-1 text-[10px] sm:text-[10.5px] font-extrabold tabular-nums shrink-0 ${countBadge}`}
                  >
                    <CalendarDays className="w-3 h-3" />
                    {doneCount}/{myTodayTasks.length}
                  </span>
                  <div className={`flex items-center gap-2 min-w-0 flex-1 rounded-xl px-2 py-1 ${inset}`}>
                    {nextAssignees.length > 0 && (
                      <AvatarStack members={nextAssignees} max={2} size="xs" />
                    )}
                    {nextTask?.startTime && (
                      <span
                        className={`hidden sm:inline text-[10px] font-mono font-bold shrink-0 ${timeText}`}
                      >
                        {nextTask.startTime}
                      </span>
                    )}
                    <span
                      className={`text-[11px] sm:text-xs font-extrabold truncate min-w-0 ${
                        nextTask?.status === "completada" ? "line-through opacity-60" : ""
                      }`}
                    >
                      {nextTask?.title}
                    </span>
                  </div>
                  <span
                    className={`hidden sm:inline-flex items-center gap-1 text-[10px] font-mono font-bold tabular-nums shrink-0 ${faint}`}
                  >
                    <Clock className="w-2.5 h-2.5" />
                    {timeLabel}
                  </span>
                  <motion.span
                    animate={{ rotate: open ? 180 : 0 }}
                    transition={{ duration: 0.2 }}
                    className={muted}
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </motion.span>
                </motion.div>
              ) : (
                <motion.div
                  key={pillMotionKey}
                  layout
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={MOTION_SPRINGS.gentle}
                  className="flex w-full min-w-0 items-center gap-2 text-xs"
                >
                  <span className="size-2 rounded-full bg-[var(--ui-accent)] shrink-0" />
                  <span className="font-bold whitespace-nowrap shrink-0">Hoy {dateLabel}</span>
                  <span className={`text-[11px] font-medium whitespace-nowrap shrink-0 ${muted}`}>
                    · Libre
                  </span>
                  <span
                    className={`hidden sm:inline-flex items-center gap-1 text-[10px] font-mono font-bold tabular-nums shrink-0 ml-1 ${faint}`}
                  >
                    <Clock className="w-2.5 h-2.5" />
                    {timeLabel}
                  </span>
                  <motion.span
                    animate={{ rotate: open ? 180 : 0 }}
                    transition={{ duration: 0.2 }}
                    className={`ml-auto shrink-0 ${muted}`}
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </motion.span>
                </motion.div>
              )}
            </AnimatePresence>
          </button>

          {showSpotifyConnectChip && (
            <button
              type="button"
              title="Conectar Spotify"
              aria-label="Conectar Spotify"
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                setSpotifyExpanded(true);
              }}
              className="ml-1.5 grid size-9 min-h-9 min-w-9 shrink-0 place-items-center rounded-full border border-[#1DB954]/40 bg-[#1DB954]/20 shadow-[0_0_0_1px_rgba(29,185,84,0.12)] hover:bg-[#1DB954]/30 active:scale-[0.97] cursor-pointer"
            >
              <SpotifyLogo size={18} className="text-[#1DB954]" />
            </button>
          )}
        </motion.div>
      </motion.div>

      {portalReady &&
        popoverLayout &&
        createPortal(
          <div
            ref={popoverRef}
            className="z-[9999] pointer-events-auto"
            style={{
              position: "fixed",
              top: popoverLayout.top,
              left: popoverLayout.left,
              width: popoverLayout.width,
            }}
          >
            <AnimatePresence mode="popLayout">
              {showAgendaPopover && (
                <motion.div
                  key="agenda-popover"
                  variants={POPOVER_VARIANTS}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className={`max-h-[min(70vh,28rem)] overflow-y-auto rounded-2xl p-3 shadow-[var(--shadow-float)] space-y-3 ${islandPopoverSurface(tone)}`}
                >
                  <div className={`flex items-center justify-between gap-2 pb-1.5 border-b ${divider}`}>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold truncate">
                        Tu agenda de hoy · {dateLabel}
                      </p>
                      <p className={`text-[10.5px] truncate ${muted}`}>
                        {hasTasks
                          ? `${doneCount} de ${myTodayTasks.length} tareas completadas`
                          : "Sin entregas programadas hoy"}
                      </p>
                    </div>
                    <Link
                      href="/planner?assignee=mine"
                      onClick={() => setOpen(false)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10.5px] font-bold shrink-0 ${softAction}`}
                    >
                      Planificador
                      <ArrowUpRight className="w-3 h-3" />
                    </Link>
                  </div>

                  {hasTasks ? (
                    <ul className="space-y-1.5">
                      {myTodayTasks.map((task) => {
                        const client = clients.find((c) => c.id === task.clientId);
                        const palette = client
                          ? CLIENT_PALETTES[client.palette] ?? CLIENT_PALETTES.amber
                          : CLIENT_PALETTES.amber;
                        const isDone = task.status === "completada";
                        return (
                          <li
                            key={task.id}
                            className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 ${inset}`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  const next = isDone ? "en_progreso" : "completada";
                                  updateTaskStatus(task.id, next);
                                  sparkleOnCompletion(e.currentTarget, next);
                                }}
                                className={`grid size-9 min-h-9 min-w-9 shrink-0 place-items-center rounded-full border cursor-pointer ${
                                  isDone ? "ui-accent border-transparent" : `bg-transparent ${divider}`
                                }`}
                              >
                                {isDone && <Check className="w-3 h-3 stroke-[3]" />}
                              </button>
                              <div className="min-w-0">
                                <p
                                  className={`text-xs font-bold truncate ${
                                    isDone ? "line-through opacity-55" : ""
                                  }`}
                                >
                                  {task.title}
                                </p>
                                <p className={`text-[10px] truncate flex items-center gap-1 ${muted}`}>
                                  <span
                                    className="size-1.5 rounded-full shrink-0"
                                    style={{ backgroundColor: palette.accent }}
                                  />
                                  {client?.name ?? "Interna"}
                                  <span>· {TASK_STATUS_META[task.status].label}</span>
                                </p>
                              </div>
                            </div>
                            <Link
                              href={`/tasks?task=${encodeURIComponent(task.id)}`}
                              onClick={() => setOpen(false)}
                              className={`grid size-9 min-h-9 min-w-9 place-items-center rounded-lg ${ghost}`}
                            >
                              <ArrowUpRight className="w-3 h-3" />
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <div className={`rounded-xl px-3 py-3 text-xs ${inset} ${muted}`}>
                      Día despejado por ahora.{" "}
                      <Link
                        href="/tasks?assignee=mine"
                        onClick={() => setOpen(false)}
                        className={linkText}
                      >
                        Ver backlog →
                      </Link>
                    </div>
                  )}

                  {metaSync && (metaSync.linkedCount ?? 0) > 0 && (
                    <div className={`rounded-xl px-3 py-2.5 text-[11px] ${inset}`}>
                      <p className="font-bold">Meta Ads</p>
                      <p className={muted}>
                        {metaSync.progress.status === "running"
                          ? `Sincronizando… ${metaSync.progress.percent}%`
                          : metaSync.progress.status === "done"
                            ? `Última sync: ${metaSync.progress.succeededCount}/${metaSync.progress.total} ok`
                            : `${metaSync.linkedCount} cuenta(s) vinculada(s)`}
                      </p>
                    </div>
                  )}

                  {spotify && (
                    <div className={`rounded-xl p-3 space-y-2 ${inset}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          <SpotifyLogo size={14} className="text-[#1DB954]" />
                          <p className="text-xs font-extrabold">Spotify</p>
                        </span>
                        {spotify.media.playing && (
                          <MusicEqualizer className="text-[#1DB954]" />
                        )}
                      </div>
                      {spotify.media.connectedSpotify ? (
                        <p className={`text-[11px] truncate ${muted}`}>
                          {spotify.media.title ?? "En pausa"} · {spotify.media.artist ?? "—"}
                        </p>
                      ) : spotify.spotifyClientId ? (
                        <button
                          type="button"
                          onClick={() => {
                            setOpen(false);
                            setSpotifyExpanded(true);
                          }}
                          className="w-full min-h-10 rounded-xl bg-[#1DB954] text-black text-[11px] font-extrabold cursor-pointer"
                        >
                          Conectar Spotify
                        </button>
                      ) : (
                        <p className={`text-[10px] ${muted}`}>
                          Falta NEXT_PUBLIC_SPOTIFY_CLIENT_ID en el entorno.
                        </p>
                      )}
                    </div>
                  )}
                </motion.div>
              )}

              {showSpotifyPopover && (
                <SpotifyConnectPanel tone={tone} onClose={() => setSpotifyExpanded(false)} />
              )}
            </AnimatePresence>
          </div>,
          document.body,
        )}
    </>
  );
}