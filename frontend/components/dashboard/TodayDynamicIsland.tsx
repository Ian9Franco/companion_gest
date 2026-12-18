"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  Clock,
  Loader2,
  LogOut,
  Megaphone,
  Pause,
  Play,
  RefreshCw,
  SkipBack,
  SkipForward,
} from "lucide-react";
import { useAppStore } from "@/lib/store";
import {
  CLIENT_PALETTES,
  type TaskItem,
} from "@/lib/types";
import { AvatarStack } from "@/components/ui/AvatarStack";
import { MOTION_EASING, MOTION_SPRINGS } from "@/lib/motion/presets";
import { sparkleOnCompletion } from "@/lib/seasonalEvents";
import { trackButtonEdge } from "@/lib/trackButtonEdge";
import { useMetaSyncOptional } from "@/components/meta/MetaSyncProvider";
import { MetaSyncSwitches } from "@/components/meta/MetaSyncSwitches";
import { useSpotifyMediaOptional } from "@/components/spotify/SpotifyMediaProvider";
import { resolveIslandPrimaryMode } from "@/lib/dynamicIsland/islandPriority";
import type { MetaSyncProgress } from "@/lib/meta/metaSyncState";
import { teamMetaRunningLabel } from "@/lib/meta/teamSyncDisplay";
import {
  islandDivider,
  islandGhostButton,
  islandGlassTone,
  islandInsetSurface,
  islandLinkText,
  islandPillBoxShadow,
  islandPillClasses,
  islandPlayButton,
  islandProgressPercent,
  islandProgressTrack,
  islandShellRadiusPx,
  islandSoftAction,
  islandTaskCountBadge,
  islandTextFaint,
  islandTextMuted,
  islandTextPrimary,
  islandTimeText,
} from "@/lib/dynamicIsland/islandGlass";
import { MusicEqualizer } from "@/components/dashboard/MusicEqualizer";
import { SpotifyLogo } from "@/components/dashboard/SpotifyLogo";
import { FrostedOverlayBackdrop } from "@/components/ui/FrostedOverlayBackdrop";

const MONTH_SHORT_ES = [
  "ene", "feb", "mar", "abr", "may", "jun",
  "jul", "ago", "sep", "oct", "nov", "dic",
];

const AGENDA_SEEN_KEY = "companion_island_agenda_seen_v1";
const TASK_ROTATE_MS = 3_000;
const TASK_CROSSFADE = { duration: 0.55, ease: MOTION_EASING.editorial };
const ISLAND_CONTENT_ENTER_DELAY_S = 0.11;
const ISLAND_COLLAPSE_DELAY_MS = 280;

/** Desactiva expand por hover/tap hasta rehacer la interacción (evita flicker). */
const ISLAND_INTERACTIVE_EXPAND = false;

type ExpandedMode = "agenda" | "spotify" | null;

function pointerLeftIsland(
  event: React.PointerEvent,
  islandRoot: HTMLDivElement | null,
): boolean {
  const next = event.relatedTarget as Node | null;
  if (next && islandRoot?.contains(next)) return false;
  return true;
}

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
 * A fixed-size header anchor with two surfaces that expand over the dashboard.
 */
export function TodayDynamicIsland() {
  const { tasks, clients, members, currentUser, updateTaskStatus, resolvedTheme } = useAppStore();
  const metaSync = useMetaSyncOptional();
  const spotify = useSpotifyMediaOptional();

  const [expandedMode, setExpandedMode] = useState<ExpandedMode>(null);
  const [seenAgendaSig, setSeenAgendaSig] = useState(readSeenAgendaSig);
  const [taskRotateIndex, setTaskRotateIndex] = useState(0);
  const [agendaHovered, setAgendaHovered] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());
  const islandRef = useRef<HTMLDivElement>(null);
  const collapseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [portalMounted, setPortalMounted] = useState(false);

  useEffect(() => {
    setPortalMounted(true);
  }, []);

  const clearCollapseTimer = useCallback(() => {
    if (collapseTimerRef.current) {
      clearTimeout(collapseTimerRef.current);
      collapseTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (ISLAND_INTERACTIVE_EXPAND) return;
    clearCollapseTimer();
    setExpandedMode(null);
    setAgendaHovered(false);
  }, [clearCollapseTimer]);

  const tone = islandGlassTone(resolvedTheme);
  const textPrimary = islandTextPrimary(tone);
  const muted = islandTextMuted(tone);
  const faint = islandTextFaint(tone);
  const ghost = islandGhostButton(tone);
  const inset = islandInsetSurface(tone);
  const progressTrack = islandProgressTrack(tone);
  const progressPercent = islandProgressPercent(tone);
  const divider = islandDivider(tone);
  const pillClasses = islandPillClasses(tone);
  const pillShadow = islandPillBoxShadow(tone);
  const timeText = islandTimeText(tone);
  const linkText = islandLinkText(tone);
  const countBadge = islandTaskCountBadge(tone);
  const softAction = islandSoftAction(tone);
  const playBtn = islandPlayButton(tone);

  const agendaExpanded = expandedMode === "agenda";
  const spotifyExpanded = expandedMode === "spotify";
  const reducedMotion = useReducedMotion();
  const shellTransition = reducedMotion ? { duration: 0 } : MOTION_SPRINGS.islandShell;
  const islandRadius = (expanded: boolean) => islandShellRadiusPx(expanded);
  const contentFade = (entering: boolean) =>
    reducedMotion
      ? { duration: 0 }
      : {
          duration: entering ? 0.26 : 0.16,
          ease: MOTION_EASING.editorial,
          delay: entering ? ISLAND_CONTENT_ENTER_DELAY_S : 0,
        };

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

  const previewTasks = useMemo(() => incompleteTasks.slice(0, 4), [incompleteTasks]);
  const previewTaskSig = useMemo(
    () => previewTasks.map((t) => t.id).join(","),
    [previewTasks],
  );

  const expandedTasks = useMemo(() => {
    const pending = incompleteTasks.slice(0, 4);
    if (pending.length >= 4) return pending;
    const completed = myTodayTasks.filter((t) => t.status === "completada");
    return [...pending, ...completed.slice(0, 4 - pending.length)];
  }, [incompleteTasks, myTodayTasks]);

  const extraTaskCount = Math.max(0, myTodayTasks.length - expandedTasks.length);

  const islandProgress = metaSync?.displayProgress;
  const primaryMode = resolveIslandPrimaryMode(islandProgress?.status ?? "idle");

  const doneCount = myTodayTasks.filter((t) => t.status === "completada").length;

  const dateLabel = `${now.getDate()} ${MONTH_SHORT_ES[now.getMonth()]}`;
  const timeLabel = `${String(now.getHours()).padStart(2, "0")}:${String(
    now.getMinutes(),
  ).padStart(2, "0")}`;

  const metaRunning = primaryMode === "meta-sync" && Boolean(metaSync);
  const metaDone = primaryMode === "meta-done" && Boolean(metaSync);
  const metaSyncBusy =
    islandProgress?.status === "running" || Boolean(metaSync?.teamSyncBlocked);
  const manualMetaSyncEnabled =
    metaSync?.manualSyncEnabled !== false && !metaSync?.disabledByEnv;
  const spotifyPlaybackActive = Boolean(spotify?.engaged && spotify.media.playing);
  const rotatePaused =
    agendaExpanded ||
    agendaHovered ||
    metaRunning ||
    metaDone ||
    spotifyPlaybackActive;

  const rotatingTask =
    previewTasks[taskRotateIndex % Math.max(1, previewTasks.length)] ?? previewTasks[0];
  const rotatingAssignees = rotatingTask
    ? members.filter((m) => rotatingTask.assigneeIds.includes(m.id))
    : [];

  useEffect(() => {
    setTaskRotateIndex(0);
  }, [previewTaskSig]);

  useEffect(() => {
    if (previewTasks.length <= 1 || rotatePaused) return;
    const ms = reducedMotion ? 8_000 : TASK_ROTATE_MS;
    const id = window.setInterval(() => {
      setTaskRotateIndex((i) => (i + 1) % previewTasks.length);
    }, ms);
    return () => window.clearInterval(id);
  }, [previewTasks.length, rotatePaused, reducedMotion, previewTaskSig]);

  const markAgendaSeen = useCallback(() => {
    localStorage.setItem(AGENDA_SEEN_KEY, agendaSig);
    setSeenAgendaSig(agendaSig);
  }, [agendaSig]);

  const collapseIsland = useCallback(() => {
    if (expandedMode === "agenda") markAgendaSeen();
    setExpandedMode(null);
  }, [expandedMode, markAgendaSeen]);

  const scheduleIslandCollapse = useCallback(() => {
    clearCollapseTimer();
    collapseTimerRef.current = setTimeout(() => {
      collapseIsland();
    }, ISLAND_COLLAPSE_DELAY_MS);
  }, [clearCollapseTimer, collapseIsland]);

  useEffect(() => {
    if (!expandedMode) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement;
      if (islandRef.current?.contains(target)) return;
      if (target.closest("[data-dynamic-island-panel]")) return;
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
  }, [expandedMode, collapseIsland]);

  const progress = islandProgress;
  const metaIndex =
    progress && progress.total > 0
      ? Math.min(progress.completed + (metaRunning ? 1 : 0), progress.total)
      : 0;

  const showMetaSyncControl =
    Boolean(metaSync && (metaSync.linkedCount ?? 0) > 0 && !metaRunning && !metaDone) &&
    manualMetaSyncEnabled;

  const openAgendaFromHover = useCallback(() => {
    if (!ISLAND_INTERACTIVE_EXPAND || metaRunning || metaDone) return;
    clearCollapseTimer();
    setExpandedMode("agenda");
  }, [metaRunning, metaDone, clearCollapseTimer]);

  const openSpotifyFromHover = useCallback(() => {
    if (!ISLAND_INTERACTIVE_EXPAND) return;
    clearCollapseTimer();
    if (expandedMode === "agenda") markAgendaSeen();
    setExpandedMode("spotify");
  }, [clearCollapseTimer, expandedMode, markAgendaSeen]);

  const islandFloated =
    ISLAND_INTERACTIVE_EXPAND && (agendaExpanded || spotifyExpanded);

  useEffect(() => {
    if (typeof document === "undefined") return;
    if (islandFloated) {
      document.documentElement.dataset.islandExpanded = "1";
    } else {
      delete document.documentElement.dataset.islandExpanded;
    }
    return () => {
      delete document.documentElement.dataset.islandExpanded;
    };
  }, [islandFloated]);

  if (!currentUser) return null;

  const overlayPortal =
    portalMounted && typeof document !== "undefined"
      ? createPortal(
          <AnimatePresence>
            {islandFloated ? (
              <motion.div
                key="island-frosted-overlay"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={MOTION_SPRINGS.gentle}
                className="fixed inset-0 z-[90]"
                role="presentation"
              >
                <FrostedOverlayBackdrop onClose={collapseIsland} ariaLabel="Cerrar panel" />
              </motion.div>
            ) : null}
          </AnimatePresence>,
          document.body,
        )
      : null;

  return (
    <>
      {overlayPortal}
      <div
        ref={islandRef}
        className="@container/island relative z-20 grid h-12 w-full max-w-xl min-w-0 shrink-0 [grid-template-areas:'island'] items-start"
      >
      <motion.div
        layoutRoot
        layout={!reducedMotion && !islandFloated}
        transition={{
          layout: shellTransition,
          borderRadius: shellTransition,
          default: shellTransition,
        }}
        animate={{ borderRadius: islandRadius(agendaExpanded) }}
        {...(ISLAND_INTERACTIVE_EXPAND
          ? {
              onPointerEnter: () => {
                setAgendaHovered(true);
                openAgendaFromHover();
              },
              onPointerLeave: (e: React.PointerEvent) => {
                setAgendaHovered(false);
                if (
                  agendaExpanded &&
                  pointerLeftIsland(e, islandRef.current)
                ) {
                  scheduleIslandCollapse();
                }
              },
            }
          : {})}
        style={{ gridArea: "island" }}
        className={`relative flex min-w-0 origin-top flex-col overflow-hidden will-change-[transform,width,height] ${
          agendaExpanded
            ? "absolute left-1/2 top-0 z-[2] w-[min(100%,24rem)] -translate-x-1/2 p-4 sm:w-full"
            : `z-10 h-12 justify-center justify-self-stretch px-3 sm:px-3.5 ${
                spotify && !spotifyExpanded ? "pr-[4.5rem]" : ""
              }`
        } ${spotifyExpanded ? "pointer-events-none opacity-0" : ""}`}
      >
        <IslandGlassLayers
          expanded={agendaExpanded}
          pillClasses={pillClasses}
          pillShadow={pillShadow}
          transition={shellTransition}
        />
        <div
          className={`relative z-[1] flex min-h-0 w-full flex-1 flex-col min-w-0 ${textPrimary}`}
        >
        <AnimatePresence initial={false} mode="wait">
          {agendaExpanded ? (
            <motion.div
              key="expanded-agenda"
              initial={{ opacity: 0, scale: reducedMotion ? 1 : 0.96, y: reducedMotion ? 0 : -4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: reducedMotion ? 1 : 0.98, y: reducedMotion ? 0 : -6 }}
              transition={
                reducedMotion
                  ? { duration: 0 }
                  : {
                      ...MOTION_SPRINGS.gentle,
                      opacity: { duration: 0.2, ease: MOTION_EASING.editorial },
                    }
              }
              data-dynamic-island-panel
              className="flex min-w-0 flex-col gap-3"
              {...(ISLAND_INTERACTIVE_EXPAND
                ? {
                    onPointerEnter: clearCollapseTimer,
                    onPointerLeave: (e: React.PointerEvent) => {
                      if (pointerLeftIsland(e, islandRef.current)) {
                        scheduleIslandCollapse();
                      }
                    },
                  }
                : {})}
            >
              <div className={`space-y-1 border-b pb-2 ${divider}`}>
                <div className="min-w-0 space-y-1">
                  <p className={`text-sm font-extrabold ${textPrimary}`}>Tu agenda · {dateLabel}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    {showMetaSyncControl && metaSync ? (
                      <IslandMetaSyncButton
                        metaSync={metaSync}
                        ghost={ghost}
                        disabled={metaSyncBusy}
                        compact={false}
                      />
                    ) : null}
                    <p className={`text-[11px] ${muted}`}>
                      {hasTasks
                        ? `${doneCount}/${myTodayTasks.length} completadas`
                        : "Sin entregas hoy"}
                    </p>
                  </div>
                  {metaSync && (metaSync.linkedCount ?? 0) > 0 ? (
                    <p className={`text-[10px] ${faint}`}>{metaSync.lastSyncLabel}</p>
                  ) : null}
                </div>
              </div>

              {hasTasks ? (
                <ul className="space-y-1.5 pr-1">
                  {expandedTasks.map((task) => {
                    const client = clients.find((c) => c.id === task.clientId);
                    const palette = client
                      ? CLIENT_PALETTES[client.palette] ?? CLIENT_PALETTES.amber
                      : CLIENT_PALETTES.amber;
                    const isDone = task.status === "completada";
                    return (
                      <li
                        key={task.id}
                        className={`flex items-center justify-between gap-2 rounded-2xl px-3 py-2.5 ${inset}`}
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
                              className={`text-xs font-bold truncate ${textPrimary} ${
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

              {hasTasks && (
                <Link
                  href="/tasks?assignee=mine"
                  onClick={collapseIsland}
                  className={`w-full inline-flex items-center justify-center gap-1 rounded-xl px-2 py-2.5 text-[11px] font-bold ${softAction}`}
                >
                  Ir a tareas
                  {extraTaskCount > 0 ? ` (+${extraTaskCount} más)` : ""}
                  <ArrowUpRight className="w-3 h-3" />
                </Link>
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
                <div className={`rounded-2xl px-3 py-2.5 text-[11px] space-y-2 ${inset}`}>
                  <div>
                    <p className={`font-bold inline-flex items-center gap-1.5 ${textPrimary}`}>
                      <Megaphone className="w-3.5 h-3.5" />
                      Meta Ads
                    </p>
                    <p className={`mt-0.5 ${muted}`}>
                      {metaSync.displayProgress.status === "running"
                        ? teamMetaRunningLabel(metaSync.teamSync) ||
                          `Sincronizando… ${metaSync.displayProgress.percent}%`
                        : metaSync.displayProgress.status === "done"
                          ? `Última pasada: ${metaSync.displayProgress.succeededCount}/${metaSync.displayProgress.total} ok`
                          : `${metaSync.linkedCount} cuenta(s) vinculada(s) · ads_read`}
                    </p>
                    <p className={`mt-1 text-[10px] ${faint}`}>{metaSync.lastSyncLabel}</p>
                    {metaSync.teamSyncBlockedMessage ? (
                      <p className={`mt-1 text-[10px] font-semibold ${muted}`}>
                        {metaSync.teamSyncBlockedMessage}
                      </p>
                    ) : null}
                  </div>
                  {manualMetaSyncEnabled ? (
                    <div className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap">
                      <button
                        type="button"
                        disabled={metaSyncBusy || metaSync.loadingLinks}
                        onClick={() => void metaSync.syncBatch(10)}
                        className={`inline-flex w-full min-w-0 flex-1 items-center justify-center rounded-xl px-2 py-2 text-[10.5px] font-bold disabled:opacity-45 ${ghost} cursor-pointer disabled:cursor-not-allowed sm:min-w-[9rem]`}
                      >
                        {metaSync.teamSyncBlocked ? "Sync en curso" : "Pasada (tanda 10)"}
                      </button>
                      {metaSync.canSyncAllLinked && (metaSync.linkedCount ?? 0) > 10 && (
                        <button
                          type="button"
                          disabled={metaSyncBusy || metaSync.loadingLinks}
                          onClick={() => void metaSync.syncAllLinked()}
                          className={`inline-flex w-full min-w-0 flex-1 items-center justify-center rounded-xl px-2 py-2 text-[10.5px] font-bold disabled:opacity-45 ${ghost} cursor-pointer disabled:cursor-not-allowed sm:min-w-[9rem]`}
                        >
                          Todas ({metaSync.linkedCount})
                        </button>
                      )}
                    </div>
                  ) : (
                    <p className={`text-[10px] font-semibold ${muted}`}>
                      Refresh manual pausado para este workspace
                      {metaSync.disabledByEnv ? " (kill switch de entorno activo)" : ""}.
                    </p>
                  )}
                  {!metaSync.autoSyncEnabled && (
                    <p className={`text-[10px] ${faint}`}>
                      Sync automático pausado{metaSync.disabledByEnv ? " por entorno" : ""}.
                    </p>
                  )}
                  <MetaSyncSwitches />
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div
              key="compact-leading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ opacity: contentFade(false) }}
              className="flex h-12 w-full min-w-0 items-center gap-1.5"
            >
              {showMetaSyncControl && metaSync ? (
                <IslandMetaSyncButton
                  metaSync={metaSync}
                  ghost={ghost}
                  disabled={metaSyncBusy}
                  compact
                />
              ) : null}
              <motion.div
                role="group"
                onPointerMove={trackButtonEdge}
                aria-label={metaRunning || metaDone ? undefined : "Agenda de hoy"}
                aria-expanded={agendaExpanded}
                className={`flex h-12 min-w-0 flex-1 items-center gap-2 text-left ${textPrimary}`}
              >
              {metaRunning && progress ? (
                <PreviewMetaSync
                  progress={progress}
                  metaIndex={metaIndex}
                  textPrimary={textPrimary}
                  progressPercent={progressPercent}
                  progressTrack={progressTrack}
                />
              ) : metaDone && progress ? (
                <span className="flex items-center gap-2 text-[11px] font-bold text-[#4ADE80]">
                  <Check className="w-3.5 h-3.5" />
                  Meta · {progress.succeededCount}/{progress.total}
                </span>
              ) : hasTasks && incompleteCount > 0 && rotatingTask ? (
                <PreviewAgendaRotating
                  doneCount={doneCount}
                  total={myTodayTasks.length}
                  countBadge={countBadge}
                  inset={inset}
                  textPrimary={textPrimary}
                  assignees={rotatingAssignees}
                  task={rotatingTask}
                  timeText={timeText}
                  timeLabel={timeLabel}
                  faint={faint}
                  reducedMotion={Boolean(reducedMotion)}
                />
              ) : allCompleteToday ? (
                <PreviewAllDone
                  doneCount={doneCount}
                  total={myTodayTasks.length}
                  countBadge={countBadge}
                  dateLabel={dateLabel}
                  textPrimary={textPrimary}
                  muted={muted}
                  faint={faint}
                  timeLabel={timeLabel}
                />
              ) : (
                <PreviewRest
                  dateLabel={dateLabel}
                  textPrimary={textPrimary}
                  muted={muted}
                  faint={faint}
                  timeLabel={timeLabel}
                />
              )}
              {ISLAND_INTERACTIVE_EXPAND && !metaRunning && !metaDone && (
                <ChevronDown className={`size-3.5 shrink-0 ${muted}`} />
              )}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
        </div>
      </motion.div>

      {spotify && (
        <motion.div
          layout={!reducedMotion && !islandFloated}
          transition={{
            layout: shellTransition,
            borderRadius: shellTransition,
            default: shellTransition,
          }}
          animate={{ borderRadius: islandRadius(spotifyExpanded) }}
          style={{ gridArea: "island" }}
          {...(ISLAND_INTERACTIVE_EXPAND
            ? {
                onPointerEnter: openSpotifyFromHover,
                onPointerLeave: (e: React.PointerEvent) => {
                  if (
                    spotifyExpanded &&
                    pointerLeftIsland(e, islandRef.current)
                  ) {
                    scheduleIslandCollapse();
                  }
                },
              }
            : {})}
          className={`flex min-w-0 origin-top flex-col overflow-hidden will-change-[transform,width,height] ${
            spotifyExpanded
              ? "absolute left-1/2 top-0 z-[3] w-[min(100%,24rem)] -translate-x-1/2 p-4 sm:w-full"
              : "relative z-20 h-12 w-[4.25rem] justify-center justify-self-end"
          }`}
        >
          <IslandGlassLayers
            expanded={spotifyExpanded}
            pillClasses={pillClasses}
            pillShadow={pillShadow}
            transition={shellTransition}
          />
          <div
            className={`relative z-[1] flex min-h-0 w-full flex-1 flex-col min-w-0 ${textPrimary}`}
          >
          <AnimatePresence initial={false} mode="wait">
            {spotifyExpanded ? (
              <motion.div
                key="expanded-spotify"
                initial={{ opacity: 0, scale: reducedMotion ? 1 : 0.96, y: reducedMotion ? 0 : -4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: reducedMotion ? 1 : 0.98, y: reducedMotion ? 0 : -6 }}
                transition={
                  reducedMotion
                    ? { duration: 0 }
                    : {
                        ...MOTION_SPRINGS.gentle,
                        opacity: { duration: 0.2, ease: MOTION_EASING.editorial },
                      }
                }
                data-dynamic-island-panel
                className="flex min-w-0 flex-col gap-3"
                {...(ISLAND_INTERACTIVE_EXPAND
                  ? {
                      onPointerEnter: clearCollapseTimer,
                      onPointerLeave: (e: React.PointerEvent) => {
                        if (pointerLeftIsland(e, islandRef.current)) {
                          scheduleIslandCollapse();
                        }
                      },
                    }
                  : {})}
              >
                <div className="flex items-center gap-2">
                  <SpotifyLogo size={24} className="text-[#1DB954]" />
                  <p className={`text-sm font-extrabold ${textPrimary}`}>Spotify</p>
                </div>

                {spotify.engaged ? (
                  <>
                    <div className="flex gap-3 items-center">
                      {spotify.media.albumArt ? (
                        <img
                          src={spotify.media.albumArt}
                          alt=""
                          className="size-[4.5rem] rounded-2xl object-cover shrink-0 shadow-lg"
                        />
                      ) : null}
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
                        className={`grid size-10 place-items-center rounded-full ${ghost} cursor-pointer`}
                      >
                        <SkipBack className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void spotify.sendAction("playpause")}
                        aria-label={spotify.media.playing ? "Pausar" : "Reproducir"}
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
                        aria-label="Pista siguiente"
                        className={`grid size-10 place-items-center rounded-full ${ghost} cursor-pointer`}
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
                        className={`w-full flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-[11px] font-bold ${ghost} cursor-pointer`}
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
                key="compact-spotify"
                role="group"
                aria-label={spotify.media.title ? `Spotify: ${spotify.media.title}` : "Spotify"}
                aria-expanded={spotifyExpanded}
                title={spotify.media.title || "Spotify"}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ opacity: contentFade(false) }}
                className="flex h-12 w-full items-center justify-center gap-1.5 px-1.5"
              >
                <SpotifyLogo size={18} className="shrink-0 text-[#1DB954]" />
                {spotify.media.albumArt && (
                  <img
                    src={spotify.media.albumArt}
                    alt=""
                    className="size-6 shrink-0 rounded-md object-cover"
                  />
                )}
              </motion.div>
            )}
          </AnimatePresence>
          </div>
        </motion.div>
      )}
    </div>
    </>
  );
}

type IslandMetaSyncApi = NonNullable<ReturnType<typeof useMetaSyncOptional>>;

function IslandMetaSyncButton({
  metaSync,
  ghost,
  disabled,
  compact = false,
}: {
  metaSync: IslandMetaSyncApi;
  ghost: string;
  disabled: boolean;
  compact?: boolean;
}) {
  const [spinKick, setSpinKick] = useState(false);
  const running = metaSync.displayProgress.status === "running";
  const progressLabel =
    running && metaSync.displayProgress.total > 0
      ? `${metaSync.displayProgress.completed}/${metaSync.displayProgress.total}`
      : null;

  return (
    <motion.button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        setSpinKick(true);
        void metaSync.syncBatch(10);
      }}
      disabled={disabled || running}
      title={metaSync.teamSyncBlockedMessage || "Actualizar Meta Ads (tanda 10)"}
      aria-label="Actualizar Meta Ads"
      whileHover={running || disabled ? undefined : { scale: 1.03 }}
      whileTap={running || disabled ? undefined : { scale: 0.94 }}
      transition={MOTION_SPRINGS.gentle}
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center gap-1 rounded-xl font-bold disabled:cursor-not-allowed disabled:opacity-45 ${
        compact ? "size-8" : "px-2.5 py-1"
      } text-[10px] ${ghost}`}
    >
      {running ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <motion.span
          className="inline-flex origin-center"
          animate={{ rotate: spinKick ? 360 : 0 }}
          transition={
            spinKick
              ? { duration: 0.65, ease: MOTION_EASING.editorial }
              : MOTION_SPRINGS.gentle
          }
          onAnimationComplete={() => setSpinKick(false)}
          whileHover={{ rotate: 72 }}
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </motion.span>
      )}
      {!compact ? (
        <span>{running && progressLabel ? progressLabel : "Actualizar"}</span>
      ) : null}
    </motion.button>
  );
}

function IslandGlassLayers({
  expanded,
  pillClasses,
  pillShadow,
  transition,
}: {
  expanded: boolean;
  pillClasses: string;
  pillShadow: string;
  transition: typeof MOTION_SPRINGS.islandShell | { duration: number };
}) {
  return (
    <>
      <motion.span
        aria-hidden
        className="pointer-events-none absolute inset-0"
        animate={{ borderRadius: islandShellRadiusPx(expanded) }}
        transition={transition}
        style={{ boxShadow: expanded ? "none" : pillShadow }}
      />
      <motion.span
        aria-hidden
        className={`pointer-events-none absolute inset-0 ${pillClasses}`}
        animate={{ borderRadius: islandShellRadiusPx(expanded) }}
        transition={transition}
      />
    </>
  );
}

function PreviewMetaSync({
  progress,
  metaIndex,
  textPrimary,
  progressPercent,
  progressTrack,
}: {
  progress: MetaSyncProgress;
  metaIndex: number;
  textPrimary: string;
  progressPercent: string;
  progressTrack: string;
}) {
  return (
    <motion.div
      layout
      className="flex w-full min-w-0 flex-col gap-1.5 py-0.5"
    >
      <div className="flex items-center gap-2 min-w-0">
        <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin text-[var(--ui-accent)]" />
        <span className={`text-[11px] font-bold truncate min-w-0 ${textPrimary}`}>
          Meta · {progress.currentClientName || "…"} ({metaIndex}/{progress.total})
        </span>
        <span
          className={`ml-auto text-[10px] font-mono tabular-nums shrink-0 ${progressPercent}`}
        >
          {progress.percent}%
        </span>
      </div>
      <div className={`h-1.5 w-full rounded-full overflow-hidden ${progressTrack}`}>
        <motion.div
          className="h-full rounded-full bg-[var(--ui-accent)] shadow-[0_0_0_1px_rgba(0,0,0,0.12)]"
          initial={false}
          animate={{ width: `${progress.percent}%` }}
          transition={MOTION_SPRINGS.gentle}
        />
      </div>
    </motion.div>
  );
}

function PreviewAgendaRotating({
  doneCount,
  total,
  countBadge,
  inset,
  textPrimary,
  assignees,
  task,
  timeText,
  timeLabel,
  faint,
  reducedMotion,
}: {
  doneCount: number;
  total: number;
  countBadge: string;
  inset: string;
  textPrimary: string;
  assignees: Parameters<typeof AvatarStack>[0]["members"];
  task: TaskItem;
  timeText: string;
  timeLabel: string;
  faint: string;
  reducedMotion: boolean;
}) {
  return (
    <div className="flex w-full min-w-0 items-center gap-1.5 sm:gap-2">
      <span
        className={`inline-flex items-center gap-1 rounded-xl px-1.5 py-1 text-[10px] font-extrabold tabular-nums shrink-0 ${countBadge}`}
      >
        <CalendarDays className="w-3 h-3" />
        {doneCount}/{total}
      </span>
      <div
        className={`relative flex min-h-[1.625rem] min-w-0 flex-1 items-center overflow-hidden rounded-xl px-2 py-1 ${inset}`}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={task.id}
            initial={
              reducedMotion ? false : { opacity: 0, y: 5, filter: "blur(5px)" }
            }
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={
              reducedMotion ? undefined : { opacity: 0, y: -5, filter: "blur(5px)" }
            }
            transition={reducedMotion ? { duration: 0 } : TASK_CROSSFADE}
            className="flex w-full min-w-0 items-center gap-2 will-change-[transform,opacity,filter]"
          >
            {assignees.length > 0 && <AvatarStack members={assignees} max={2} size="xs" />}
            {task.startTime && (
              <span className={`text-[10px] font-mono font-bold shrink-0 ${timeText}`}>
                {task.startTime}
              </span>
            )}
            <span className={`text-[11px] sm:text-xs font-extrabold truncate min-w-0 ${textPrimary}`}>
              {task.title}
            </span>
          </motion.div>
        </AnimatePresence>
      </div>
      <span
        className={`hidden sm:inline-flex items-center gap-1 text-[10px] font-mono font-bold tabular-nums shrink-0 ${faint}`}
      >
        <Clock className="w-2.5 h-2.5" />
        {timeLabel}
      </span>
    </div>
  );
}

function PreviewAllDone({
  doneCount,
  total,
  countBadge,
  dateLabel,
  textPrimary,
  muted,
  faint,
  timeLabel,
}: {
  doneCount: number;
  total: number;
  countBadge: string;
  dateLabel: string;
  textPrimary: string;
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
      <span className={`font-bold shrink-0 ${textPrimary}`}>Hoy {dateLabel}</span>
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
  textPrimary,
  muted,
  faint,
  timeLabel,
}: {
  dateLabel: string;
  textPrimary: string;
  muted: string;
  faint: string;
  timeLabel: string;
}) {
  return (
    <div className="flex w-full min-w-0 items-center gap-2 text-xs">
      <span className="size-2 rounded-full bg-[var(--ui-accent)] shrink-0" />
      <span className={`font-bold shrink-0 ${textPrimary}`}>Hoy {dateLabel}</span>
      <span className={`${muted} shrink-0`}>· Libre</span>
      <span className={`hidden sm:inline-flex items-center gap-1 text-[10px] font-mono ml-auto ${faint}`}>
        <Clock className="w-2.5 h-2.5" />
        {timeLabel}
      </span>
    </div>
  );
}