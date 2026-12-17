"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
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
import { MusicEqualizer } from "@/components/dashboard/MusicEqualizer";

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

const ISLAND_GLASS =
  "bg-[#141413]/88 backdrop-blur-xl border border-white/10 shadow-[0_8px_32px_rgba(0,0,0,0.35)] text-white";

/**
 * Apple-style Dynamic Island in the header: today agenda, Meta sync live activity, Spotify.
 */
export function TodayDynamicIsland() {
  const { tasks, clients, members, currentUser, updateTaskStatus } = useAppStore();
  const metaSync = useMetaSyncOptional();
  const spotify = useSpotifyMediaOptional();

  const [open, setOpen] = useState(false);
  const [spotifyExpanded, setSpotifyExpanded] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());
  const containerRef = useRef<HTMLDivElement>(null);

  const metaStatus = metaSync?.progress.status ?? "idle";
  const spotifyEngaged = Boolean(spotify?.engaged);
  const primaryMode = resolveIslandPrimaryMode({
    metaStatus,
    spotifyEngaged,
    hasTodayTasks: false,
  });

  useEffect(() => {
    const tick = window.setInterval(() => {
      if (document.visibilityState === "visible") setNow(new Date());
    }, 30_000);
    return () => window.clearInterval(tick);
  }, []);

  useEffect(() => {
    if (!open && !spotifyExpanded) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setSpotifyExpanded(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setSpotifyExpanded(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, spotifyExpanded]);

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

  if (!currentUser) return null;

  const hasTasks = myTodayTasks.length > 0;
  const effectivePrimary =
    primaryMode === "today"
      ? resolveIslandPrimaryMode({
          metaStatus,
          spotifyEngaged,
          hasTodayTasks: hasTasks,
        })
      : primaryMode;

  const doneCount = myTodayTasks.filter((t) => t.status === "completada").length;
  const nextTask =
    myTodayTasks.find((t) => t.status !== "completada") ?? myTodayTasks[0];
  const nextClient = nextTask
    ? clients.find((c) => c.id === nextTask.clientId)
    : undefined;
  const nextAssignees = nextTask
    ? members.filter((m) => nextTask.assigneeIds.includes(m.id))
    : [];

  const dateLabel = `${now.getDate()} ${MONTH_SHORT_ES[now.getMonth()]}`;
  const timeLabel = `${String(now.getHours()).padStart(2, "0")}:${String(
    now.getMinutes(),
  ).padStart(2, "0")}`;

  const metaRunning = effectivePrimary === "meta-sync" && metaSync;
  const metaDone = effectivePrimary === "meta-done" && metaSync;
  const spotifyPrimary = effectivePrimary === "spotify" && spotify;
  const eqPeek = shouldShowMetaEqPeek({
    metaStatus,
    spotifyEngaged,
    hasTodayTasks: hasTasks,
  });

  const islandWide =
    metaRunning ||
    metaDone ||
    spotifyPrimary ||
    (effectivePrimary === "today" && hasTasks) ||
    spotifyExpanded;

  const onIslandClick = () => {
    if (metaRunning || metaDone) return;
    if (spotifyPrimary) {
      setSpotifyExpanded((e) => !e);
      return;
    }
    setOpen((o) => !o);
  };

  const progress = metaSync?.progress;
  const metaIndex =
    progress && progress.total > 0
      ? Math.min(progress.completed + (metaRunning ? 1 : 0), progress.total)
      : 0;

  return (
    <motion.div
      ref={containerRef}
      layout
      transition={MOTION_SPRINGS.gentle}
      className={`relative z-40 min-w-0 hidden md:flex ${
        islandWide
          ? "flex-1 max-w-lg xl:max-w-xl justify-center"
          : "inline-flex shrink-0 justify-center"
      }`}
    >
      <motion.div
        layout
        transition={MOTION_SPRINGS.gentle}
        className={`${ISLAND_GLASS} relative flex min-h-10 items-center overflow-hidden rounded-[22px] ${
          islandWide ? "w-full max-w-md px-3 py-1.5" : "w-auto px-3.5 py-1.5"
        }`}
      >
        <button
          type="button"
          onClick={onIslandClick}
          onPointerMove={trackButtonEdge}
          className="flex flex-1 min-w-0 items-center gap-2 text-left cursor-pointer"
          aria-expanded={open || spotifyExpanded}
        >
          {metaRunning && progress ? (
            <motion.div
              key="meta-sync"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex w-full min-w-0 flex-col gap-1.5 py-0.5"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin text-[var(--ui-accent)]" />
                <span className="text-[11px] font-bold truncate">
                  Meta · {progress.currentClientName || "…"} ({metaIndex}/
                  {progress.total})
                </span>
                <span className="text-[10px] font-mono font-bold tabular-nums text-white/70 shrink-0">
                  {progress.percent}%
                </span>
                {eqPeek && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSpotifyExpanded((v) => !v);
                    }}
                    title="Vista previa de Spotify"
                    className="ml-auto text-[#1DB954] cursor-pointer"
                  >
                    <MusicEqualizer />
                  </button>
                )}
              </div>
              <motion.div
                className="h-1 w-full rounded-full bg-white/15 overflow-hidden"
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
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex items-center gap-2 text-[11px] font-bold text-[#4ADE80]"
            >
              <Check className="w-3.5 h-3.5" />
              Meta actualizado · {progress.succeededCount}/{progress.total}
            </motion.div>
          ) : spotifyPrimary ? (
            <motion.div
              key="spotify-compact"
              className="flex w-full min-w-0 items-center gap-2"
              layout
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
                  <p className="text-[10px] text-white/60 truncate">{spotify!.media.artist}</p>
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
                className="grid size-7 place-items-center rounded-full bg-white/15 hover:bg-white/25 shrink-0 cursor-pointer"
                title={spotify!.media.playing ? "Pausar" : "Reproducir"}
              >
                {spotify!.media.playing ? (
                  <Pause className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
              </button>
            </motion.div>
          ) : !hasTasks ? (
            <div className="flex items-center gap-2 text-xs">
              <span className="size-2 rounded-full bg-[var(--ui-accent)] shrink-0" />
              <span className="font-bold whitespace-nowrap">Hoy {dateLabel}</span>
              <span className="text-[11px] font-medium text-white/55 whitespace-nowrap">
                · Libre
              </span>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <span className="ui-accent inline-flex items-center gap-1 rounded-xl px-2 py-1 text-[10.5px] font-extrabold tabular-nums shrink-0">
                  <CalendarDays className="w-3 h-3" />
                  {doneCount}/{myTodayTasks.length}
                </span>
                <div className="flex items-center gap-2 min-w-0 flex-1 rounded-xl bg-white/8 border border-white/10 px-2 py-1">
                  {nextAssignees.length > 0 && (
                    <AvatarStack members={nextAssignees} max={2} size="xs" />
                  )}
                  <span
                    className={`text-xs font-extrabold truncate ${
                      nextTask?.status === "completada" ? "line-through opacity-60" : ""
                    }`}
                  >
                    {nextTask?.title}
                  </span>
                  {nextClient && (
                    <span className="hidden xl:inline text-[10.5px] font-semibold text-white/55 truncate max-w-[100px]">
                      · {nextClient.name}
                    </span>
                  )}
                </div>
              </div>
              <span className="hidden lg:inline-flex items-center gap-1 text-[10px] font-mono font-bold text-white/55 tabular-nums shrink-0">
                <Clock className="w-2.5 h-2.5" />
                {timeLabel}
              </span>
              <motion.span
                animate={{ rotate: open ? 180 : 0 }}
                transition={{ duration: 0.2 }}
                className="text-white/70"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </motion.span>
            </>
          )}
        </button>
      </motion.div>

      <AnimatePresence>
        {open && effectivePrimary === "today" && (
          <motion.div
            key="today-popover"
            variants={POPOVER_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="absolute left-1/2 -translate-x-1/2 top-[calc(100%+10px)] w-[min(92vw,24rem)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow-[var(--shadow-float)] z-50 space-y-2.5 text-[var(--text-primary)]"
          >
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[var(--border-subtle)]">
              <div>
                <p className="text-xs font-extrabold">Tu agenda de hoy · {dateLabel}</p>
                <p className="text-[10.5px] text-[var(--text-muted)]">
                  {hasTasks
                    ? `${doneCount} de ${myTodayTasks.length} tareas completadas`
                    : "No tenés entregas programadas hoy"}
                </p>
              </div>
              <Link
                href="/planner?assignee=mine"
                onClick={() => setOpen(false)}
                className="ui-accent-soft inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10.5px] font-bold"
              >
                Planificador
                <ArrowUpRight className="w-3 h-3" />
              </Link>
            </div>
            {!hasTasks ? (
              <div className="rounded-xl bg-[var(--bg-canvas-alt)]/60 px-3 py-3 text-xs text-[var(--text-secondary)]">
                Día despejado.
              </div>
            ) : (
              <ul className="space-y-1.5 max-h-64 overflow-y-auto">
                {myTodayTasks.map((task) => {
                  const client = clients.find((c) => c.id === task.clientId);
                  const palette = client
                    ? CLIENT_PALETTES[client.palette] ?? CLIENT_PALETTES.amber
                    : CLIENT_PALETTES.amber;
                  const isDone = task.status === "completada";
                  return (
                    <li
                      key={task.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas-alt)]/40 px-2.5 py-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            const next = isDone ? "en_progreso" : "completada";
                            updateTaskStatus(task.id, next);
                            sparkleOnCompletion(e.currentTarget, next);
                          }}
                          className={`grid size-5 shrink-0 place-items-center rounded-full border cursor-pointer ${
                            isDone ? "ui-accent border-transparent" : "bg-[var(--bg-surface)]"
                          }`}
                        >
                          {isDone && <Check className="w-3 h-3 stroke-[3]" />}
                        </button>
                        <div className="min-w-0">
                          <p className={`text-xs font-bold truncate ${isDone ? "line-through opacity-55" : ""}`}>
                            {task.title}
                          </p>
                          <p className="text-[10px] text-[var(--text-muted)] truncate flex items-center gap-1">
                            <span
                              className="size-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: palette.accent }}
                            />
                            {client?.name ?? "Interna"}
                          </p>
                        </div>
                      </div>
                      <Link
                        href={`/tasks?task=${encodeURIComponent(task.id)}`}
                        onClick={() => setOpen(false)}
                        className="grid size-6 place-items-center rounded-lg border border-[var(--border-subtle)]"
                      >
                        <ArrowUpRight className="w-3 h-3" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </motion.div>
        )}

        {spotifyExpanded && spotifyPrimary && spotify && (
          <motion.div
            key="spotify-expanded"
            variants={POPOVER_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            className={`absolute left-1/2 -translate-x-1/2 top-[calc(100%+10px)] w-[min(92vw,20rem)] rounded-[24px] p-4 z-50 space-y-3 ${ISLAND_GLASS}`}
          >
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
                <p className="text-xs text-white/65 truncate">{spotify.media.artist ?? "—"}</p>
                {spotify.media.deviceName && (
                  <p className="text-[10px] text-white/45 mt-1 truncate">{spotify.media.deviceName}</p>
                )}
              </div>
            </div>
            {spotify.media.notice && (
              <p className="text-[10px] text-amber-200/90">{spotify.media.notice}</p>
            )}
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => void spotify.sendAction("prev")}
                className="grid size-9 place-items-center rounded-full bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => void spotify.sendAction("playpause")}
                className="grid size-11 place-items-center rounded-full bg-white text-[#141413] cursor-pointer"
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
                className="grid size-9 place-items-center rounded-full bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                <SkipForward className="w-4 h-4" />
              </button>
            </div>
            {spotify.media.connectedSpotify ? (
              <button
                type="button"
                onClick={spotify.disconnectSpotify}
                className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-white/10 py-2 text-[11px] font-bold cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Desconectar Spotify
              </button>
            ) : (
              <button
                type="button"
                onClick={spotify.connectSpotify}
                className="w-full rounded-xl bg-[#1DB954] text-black py-2 text-[11px] font-bold cursor-pointer"
              >
                Conectar Spotify
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}