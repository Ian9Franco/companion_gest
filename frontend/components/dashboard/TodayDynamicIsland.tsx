"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  X,
} from "lucide-react";
import { useAppStore } from "@/lib/store";
import {
  CLIENT_PALETTES,
  TASK_STATUS_META,
  type TaskItem,
} from "@/lib/types";
import { AvatarStack } from "@/components/ui/AvatarStack";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import { sparkleOnCompletion } from "@/lib/seasonalEvents";
import { trackButtonEdge } from "@/lib/trackButtonEdge";
import { useMetaSyncOptional } from "@/components/meta/MetaSyncProvider";
import { useSpotifyMediaOptional } from "@/components/spotify/SpotifyMediaProvider";
import {
  resolveIslandPrimaryMode,
  shouldShowMetaEqPeek,
} from "@/lib/dynamicIsland/islandPriority";
import type { MetaSyncProgress } from "@/lib/meta/metaSyncState";
import type { SpotifyMediaState } from "@/components/spotify/SpotifyMediaProvider";
import {
  islandDivider,
  islandGhostButton,
  islandGlassTone,
  islandInsetSurface,
  islandLinkText,
  islandPillSurface,
  islandPlayButton,
  islandProgressTrack,
  islandShellShape,
  islandSoftAction,
  islandTaskCountBadge,
  islandTextFaint,
  islandTextMuted,
  islandTimeText,
} from "@/lib/dynamicIsland/islandGlass";
import { MusicEqualizer } from "@/components/dashboard/MusicEqualizer";
import { SpotifyLogo } from "@/components/dashboard/SpotifyLogo";

const MONTH_SHORT_ES = [
  "ene", "feb", "mar", "abr", "may", "jun",
  "jul", "ago", "sep", "oct", "nov", "dic",
];

const AGENDA_SEEN_KEY = "companion_island_agenda_seen_v1";
const ISLAND_MORPH = { type: "spring" as const, stiffness: 380, damping: 34, mass: 0.95 };

type ExpandedMode = "agenda" | "spotify" | null;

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

function readSeenAgendaSig(): string {
  if (typeof window === "undefined") return "";
  return localStorage.getItem(AGENDA_SEEN_KEY) ?? "";
}

/**
 * Dynamic Island: morphs between compact pill and expanded squircle (iOS-style), inline in the header.
 */
export function TodayDynamicIsland() {
  const { tasks, clients, members, currentUser, updateTaskStatus, resolvedTheme } = useAppStore();
  const metaSync = useMetaSyncOptional();
  const spotify = useSpotifyMediaOptional();

  const [expandedMode, setExpandedMode] = useState<ExpandedMode>(null);
  const [seenAgendaSig, setSeenAgendaSig] = useState(readSeenAgendaSig);
  const [now, setNow] = useState<Date>(() => new Date());
  const islandRef = useRef<HTMLDivElement>(null);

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
  const playBtn = islandPlayButton(tone);

  const isExpanded = expandedMode !== null;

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
  const incompleteTasks = myTodayTasks.filter((t) => t.status !== "completada");
  const incompleteCount = incompleteTasks.length;
  const allCompleteToday = hasTasks && incompleteCount === 0;

  const agendaSig = useMemo(
    () => myTodayTasks.map((t) => `${t.id}:${t.status}`).join("|"),
    [myTodayTasks],
  );

  const agendaIsFresh = incompleteCount > 0 && agendaSig !== seenAgendaSig;

  const metaStatus = metaSync?.progress.status ?? "idle";
  const spotifyEngaged = Boolean(spotify?.engaged);

  const primaryMode = resolveIslandPrimaryMode({
    metaStatus,
    spotifyEngaged,
    hasTodayTasks: hasTasks && (agendaIsFresh || isExpanded),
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

  const markAgendaSeen = useCallback(() => {
    localStorage.setItem(AGENDA_SEEN_KEY, agendaSig);
    setSeenAgendaSig(agendaSig);
  }, [agendaSig]);

  const collapseIsland = useCallback(() => {
    if (expandedMode === "agenda") markAgendaSeen();
    setExpandedMode(null);
  }, [expandedMode, markAgendaSeen]);

  useEffect(() => {
    if (!isExpanded) return;
    const onPointerDown = (e: PointerEvent) => {
      if (islandRef.current?.contains(e.target as Node)) return;
      collapseIsland();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") collapseIsland();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isExpanded, collapseIsland]);

  const showSpotifyConnectChip =
    Boolean(spotify) &&
    !spotify!.media.connectedSpotify &&
    !spotifyPrimary &&
    !isExpanded;

  const leadingWide =
    metaRunning ||
    metaDone ||
    spotifyPrimary ||
    isExpanded ||
    (incompleteCount > 0 && agendaIsFresh);

  const shellMaxW = isExpanded
    ? "w-full max-w-[min(100%,22rem)]"
    : leadingWide
      ? "w-full max-w-lg xl:max-w-xl"
      : "w-full sm:w-auto max-w-[15rem]";

  const onLeadingClick = () => {
    if (metaRunning || metaDone) return;
    if (spotifyPrimary) {
      setExpandedMode((m) => (m === "spotify" ? null : "spotify"));
      return;
    }
    setExpandedMode((m) => (m === "agenda" ? null : "agenda"));
  };

  const progress = metaSync?.progress;
  const metaIndex =
    progress && progress.total > 0
      ? Math.min(progress.completed + (metaRunning ? 1 : 0), progress.total)
      : 0;

  if (!currentUser) return null;

  return (
    <motion.div
      layout
      className={`relative flex min-w-0 justify-center ${isExpanded ? "z-[80]" : "z-40"} ${shellMaxW}`}
    >
      <motion.div
        ref={islandRef}
        layout
        transition={ISLAND_MORPH}
        className={`${pillSurface} ${islandShellShape(isExpanded)} relative flex w-full flex-col overflow-hidden transition-shadow ${shellMaxW} ${
          isExpanded ? "p-3.5 gap-3 shadow-[0_20px_50px_rgba(0,0,0,0.35)]" : "px-2.5 sm:px-3 py-1.5 min-h-10"
        }`}
      >
        <AnimatePresence mode="wait" initial={false}>
          {isExpanded && expandedMode === "agenda" ? (
            <motion.div
              key="expanded-agenda"
              initial={{ opacity: 0, scale: 0.96, y: -4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: -6 }}
              transition={ISLAND_MORPH}
              className="flex flex-col gap-2.5 min-w-0"
            >
              <div className={`flex items-start justify-between gap-2 pb-1 border-b ${divider}`}>
                <div className="min-w-0">
                  <p className="text-sm font-extrabold">Tu agenda · {dateLabel}</p>
                  <p className={`text-[11px] ${muted}`}>
                    {hasTasks
                      ? `${doneCount}/${myTodayTasks.length} completadas`
                      : "Sin entregas hoy"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={collapseIsland}
                  className={`grid size-9 place-items-center rounded-full shrink-0 ${ghost} cursor-pointer`}
                  aria-label="Cerrar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {hasTasks ? (
                <ul className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
                  {myTodayTasks.map((task) => {
                    const client = clients.find((c) => c.id === task.clientId);
                    const palette = client
                      ? CLIENT_PALETTES[client.palette] ?? CLIENT_PALETTES.amber
                      : CLIENT_PALETTES.amber;
                    const isDone = task.status === "completada";
                    return (
                      <li
                        key={task.id}
                        className={`flex items-center justify-between gap-2 rounded-2xl px-2.5 py-2 ${inset}`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              const next = isDone ? "en_progreso" : "completada";
                              updateTaskStatus(task.id, next);
                              sparkleOnCompletion(e.currentTarget, next);
                            }}
                            className={`grid size-9 shrink-0 place-items-center rounded-full border cursor-pointer ${
                              isDone ? "ui-accent border-transparent" : `bg-transparent ${divider}`
                            }`}
                          >
                            {isDone && <Check className="w-3 h-3 stroke-[3]" />}
                          </button>
                          <div className="min-w-0">
                            <p
                              className={`text-xs font-bold truncate ${isDone ? "line-through opacity-55" : ""}`}
                            >
                              {task.title}
                            </p>
                            <p className={`text-[10px] truncate flex items-center gap-1 ${muted}`}>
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
                          onClick={collapseIsland}
                          className={`grid size-9 place-items-center rounded-xl ${ghost}`}
                        >
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className={`rounded-2xl px-3 py-3 text-xs ${inset} ${muted}`}>
                  Día despejado.{" "}
                  <Link href="/tasks?assignee=mine" onClick={collapseIsland} className={linkText}>
                    Ver backlog →
                  </Link>
                </div>
              )}

              <div className="flex gap-2">
                <Link
                  href="/planner?assignee=mine"
                  onClick={collapseIsland}
                  className={`flex-1 inline-flex items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-bold ${softAction}`}
                >
                  Planificador
                  <ArrowUpRight className="w-3 h-3" />
                </Link>
              </div>

              {metaSync && (metaSync.linkedCount ?? 0) > 0 && (
                <div className={`rounded-2xl px-3 py-2 text-[11px] ${inset}`}>
                  <p className="font-bold">Meta Ads</p>
                  <p className={muted}>
                    {metaSync.progress.status === "running"
                      ? `Sincronizando… ${metaSync.progress.percent}%`
                      : `${metaSync.linkedCount} cuenta(s) vinculada(s)`}
                  </p>
                </div>
              )}
            </motion.div>
          ) : isExpanded && expandedMode === "spotify" && spotify ? (
            <motion.div
              key="expanded-spotify"
              initial={{ opacity: 0, scale: 0.96, y: -4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: -6 }}
              transition={ISLAND_MORPH}
              className="flex flex-col gap-3 min-w-0"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <SpotifyLogo size={24} className="text-[#1DB954]" title="Spotify" />
                  <div>
                    <p className="text-sm font-extrabold">Spotify</p>
                    <p className={`text-[11px] ${muted}`}>Música en el header</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={collapseIsland}
                  className={`grid size-9 place-items-center rounded-full ${ghost} cursor-pointer`}
                  aria-label="Cerrar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {spotify.media.connectedSpotify ? (
                <>
                  <div className="flex gap-3 items-center">
                    {spotify.media.albumArt ? (
                      <img
                        src={spotify.media.albumArt}
                        alt=""
                        className="size-[4.5rem] rounded-2xl object-cover shrink-0 shadow-lg"
                      />
                    ) : (
                      <span className="size-[4.5rem] rounded-2xl bg-[#1DB954]/20 grid place-items-center text-[#1DB954]">
                        <Disc3 className="w-10 h-10" />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-extrabold truncate">
                        {spotify.media.title ?? "Spotify"}
                      </p>
                      <p className={`text-xs truncate ${muted}`}>{spotify.media.artist ?? "—"}</p>
                      {spotify.media.playing && (
                        <MusicEqualizer className="text-[#1DB954] mt-2" />
                      )}
                    </div>
                  </div>
                  {spotify.media.notice && (
                    <p className="text-[10px] text-amber-600">{spotify.media.notice}</p>
                  )}
                  <div className="flex items-center justify-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => void spotify.sendAction("prev")}
                      className={`grid size-10 place-items-center rounded-full ${ghost} cursor-pointer`}
                    >
                      <SkipBack className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void spotify.sendAction("playpause")}
                      className={`grid size-12 place-items-center rounded-full ${playBtn} cursor-pointer`}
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
                      className={`grid size-10 place-items-center rounded-full ${ghost} cursor-pointer`}
                    >
                      <SkipForward className="w-4 h-4" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      spotify.disconnectSpotify();
                      collapseIsland();
                    }}
                    className={`w-full flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-[11px] font-bold ${ghost} cursor-pointer`}
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Desconectar
                  </button>
                </>
              ) : spotify.spotifyClientId ? (
                <>
                  <p className={`text-xs leading-relaxed ${muted}`}>
                    Conectá tu cuenta para reproducir y controlar música desde el header.
                  </p>
                  <button
                    type="button"
                    onClick={spotify.connectSpotify}
                    className="w-full min-h-11 rounded-2xl bg-[#1DB954] text-black text-sm font-extrabold cursor-pointer"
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
            </motion.div>
          ) : (
            <motion.div
              key="compact-leading"
              layout
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={ISLAND_MORPH}
              className="flex w-full min-w-0 items-center gap-1.5"
            >
              <button
                type="button"
                onClick={onLeadingClick}
                onPointerMove={trackButtonEdge}
                disabled={Boolean(metaRunning || metaDone)}
                className={`flex flex-1 min-w-0 items-center gap-2 text-left cursor-pointer min-h-9 ${
                  metaRunning || metaDone ? "cursor-default" : ""
                }`}
                aria-expanded={isExpanded}
              >
                {metaRunning && progress ? (
                  <PreviewMetaSync
                    progress={progress}
                    metaIndex={metaIndex}
                    muted={muted}
                    progressTrack={progressTrack}
                    eqPeek={eqPeek}
                    onEqPeek={(e) => {
                      e.stopPropagation();
                      setExpandedMode("spotify");
                    }}
                  />
                ) : metaDone && progress ? (
                  <span className="flex items-center gap-2 text-[11px] font-bold text-[#4ADE80]">
                    <Check className="w-3.5 h-3.5" />
                    Meta · {progress.succeededCount}/{progress.total}
                  </span>
                ) : spotifyPrimary ? (
                  <PreviewSpotify
                    spotify={spotify!}
                    muted={muted}
                    ghost={ghost}
                  />
                ) : hasTasks && incompleteCount > 0 && agendaIsFresh ? (
                  <PreviewAgendaWide
                    doneCount={doneCount}
                    total={myTodayTasks.length}
                    countBadge={countBadge}
                    inset={inset}
                    nextAssignees={nextAssignees}
                    nextTask={nextTask}
                    timeText={timeText}
                    timeLabel={timeLabel}
                    faint={faint}
                    muted={muted}
                  />
                ) : hasTasks && incompleteCount > 0 ? (
                  <PreviewAgendaCompact
                    incompleteCount={incompleteCount}
                    muted={muted}
                    countBadge={countBadge}
                  />
                ) : allCompleteToday ? (
                  <PreviewAllDone
                    doneCount={doneCount}
                    total={myTodayTasks.length}
                    countBadge={countBadge}
                    dateLabel={dateLabel}
                    muted={muted}
                    faint={faint}
                    timeLabel={timeLabel}
                  />
                ) : (
                  <PreviewRest
                    dateLabel={dateLabel}
                    muted={muted}
                    faint={faint}
                    timeLabel={timeLabel}
                  />
                )}
              </button>

              {!metaRunning && !metaDone && !spotifyPrimary && (
                <span className={`shrink-0 ${muted}`}>
                  <ChevronDown className="w-3.5 h-3.5" />
                </span>
              )}

              {showSpotifyConnectChip && (
                <button
                  type="button"
                  title="Conectar Spotify"
                  aria-label="Conectar Spotify"
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpandedMode("spotify");
                  }}
                  className="grid size-9 min-h-9 min-w-9 shrink-0 place-items-center rounded-full border border-[#1DB954]/40 bg-[#1DB954]/20 hover:bg-[#1DB954]/30 cursor-pointer"
                >
                  <SpotifyLogo size={18} className="text-[#1DB954]" />
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
}

function PreviewMetaSync({
  progress,
  metaIndex,
  muted,
  progressTrack,
  eqPeek,
  onEqPeek,
}: {
  progress: MetaSyncProgress;
  metaIndex: number;
  muted: string;
  progressTrack: string;
  eqPeek: boolean;
  onEqPeek: (e: React.MouseEvent) => void;
}) {
  return (
    <motion.div
      layout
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
            onClick={onEqPeek}
            title="Spotify"
            className="ml-auto text-[#1DB954] min-h-9 min-w-9 grid place-items-center cursor-pointer"
          >
            <MusicEqualizer />
          </button>
        )}
      </div>
      <div className={`h-1 w-full rounded-full overflow-hidden ${progressTrack}`}>
        <motion.div
          className="h-full rounded-full bg-[var(--ui-accent)]"
          initial={false}
          animate={{ width: `${progress.percent}%` }}
          transition={MOTION_SPRINGS.gentle}
        />
      </div>
    </motion.div>
  );
}

function PreviewSpotify({
  spotify,
  muted,
  ghost,
}: {
  spotify: {
    media: SpotifyMediaState;
    sendAction: (action: "playpause" | "next" | "prev") => Promise<void>;
  };
  muted: string;
  ghost: string;
}) {
  return (
    <div className="flex w-full min-w-0 items-center gap-2">
      {spotify.media.albumArt ? (
        <img
          src={spotify.media.albumArt}
          alt=""
          className="size-7 rounded-lg object-cover shrink-0"
        />
      ) : (
        <span className="size-7 rounded-lg bg-[#1DB954]/25 text-[#1DB954] grid place-items-center shrink-0">
          <Disc3 className="w-4 h-4" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-bold truncate">{spotify.media.title ?? "Spotify"}</p>
        {spotify.media.artist && (
          <p className={`text-[10px] truncate ${muted}`}>{spotify.media.artist}</p>
        )}
      </div>
      {spotify.media.playing ? <MusicEqualizer className="text-[#1DB954] shrink-0" /> : null}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          void spotify.sendAction("playpause");
        }}
        className={`grid size-9 place-items-center rounded-full shrink-0 cursor-pointer ${ghost}`}
      >
        {spotify.media.playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
      </button>
    </div>
  );
}

function PreviewAgendaWide({
  doneCount,
  total,
  countBadge,
  inset,
  nextAssignees,
  nextTask,
  timeText,
  timeLabel,
  faint,
  muted,
}: {
  doneCount: number;
  total: number;
  countBadge: string;
  inset: string;
  nextAssignees: Parameters<typeof AvatarStack>[0]["members"];
  nextTask: TaskItem | undefined;
  timeText: string;
  timeLabel: string;
  faint: string;
  muted: string;
}) {
  return (
    <div className="flex w-full min-w-0 items-center gap-1.5 sm:gap-2">
      <span
        className={`inline-flex items-center gap-1 rounded-xl px-1.5 py-1 text-[10px] font-extrabold tabular-nums shrink-0 ${countBadge}`}
      >
        <CalendarDays className="w-3 h-3" />
        {doneCount}/{total}
      </span>
      <div className={`flex items-center gap-2 min-w-0 flex-1 rounded-xl px-2 py-1 ${inset}`}>
        {nextAssignees.length > 0 && <AvatarStack members={nextAssignees} max={2} size="xs" />}
        {nextTask?.startTime && (
          <span className={`hidden sm:inline text-[10px] font-mono font-bold shrink-0 ${timeText}`}>
            {nextTask.startTime}
          </span>
        )}
        <span className="text-[11px] sm:text-xs font-extrabold truncate min-w-0">
          {nextTask?.title}
        </span>
      </div>
      <span className={`hidden sm:inline-flex items-center gap-1 text-[10px] font-mono font-bold tabular-nums shrink-0 ${faint}`}>
        <Clock className="w-2.5 h-2.5" />
        {timeLabel}
      </span>
    </div>
  );
}

function PreviewAgendaCompact({
  incompleteCount,
  muted,
  countBadge,
}: {
  incompleteCount: number;
  muted: string;
  countBadge: string;
}) {
  return (
    <div className="flex w-full min-w-0 items-center gap-2 text-xs">
      <span
        className={`inline-flex items-center gap-1 rounded-xl px-2 py-1 text-[10px] font-extrabold tabular-nums ${countBadge}`}
      >
        {incompleteCount}
      </span>
      <span className={`font-semibold truncate ${muted}`}>
        pendiente{incompleteCount === 1 ? "" : "s"} hoy
      </span>
    </div>
  );
}

function PreviewAllDone({
  doneCount,
  total,
  countBadge,
  dateLabel,
  muted,
  faint,
  timeLabel,
}: {
  doneCount: number;
  total: number;
  countBadge: string;
  dateLabel: string;
  muted: string;
  faint: string;
  timeLabel: string;
}) {
  return (
    <div className="flex w-full min-w-0 items-center gap-2 text-xs">
      <span className={`inline-flex items-center gap-1 rounded-xl px-2 py-0.5 text-[10px] font-extrabold ${countBadge}`}>
        <Check className="w-3 h-3" />
        {doneCount}/{total}
      </span>
      <span className="font-bold shrink-0">Hoy {dateLabel}</span>
      <span className={`${muted} shrink-0`}>· Listo</span>
      <span className={`hidden sm:inline-flex items-center gap-1 text-[10px] font-mono ml-auto ${faint}`}>
        <Clock className="w-2.5 h-2.5" />
        {timeLabel}
      </span>
    </div>
  );
}

function PreviewRest({
  dateLabel,
  muted,
  faint,
  timeLabel,
}: {
  dateLabel: string;
  muted: string;
  faint: string;
  timeLabel: string;
}) {
  return (
    <div className="flex w-full min-w-0 items-center gap-2 text-xs">
      <span className="size-2 rounded-full bg-[var(--ui-accent)] shrink-0" />
      <span className="font-bold shrink-0">Hoy {dateLabel}</span>
      <span className={`${muted} shrink-0`}>· Libre</span>
      <span className={`hidden sm:inline-flex items-center gap-1 text-[10px] font-mono ml-auto ${faint}`}>
        <Clock className="w-2.5 h-2.5" />
        {timeLabel}
      </span>
    </div>
  );
}