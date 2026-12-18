"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Loader2,
  LogOut,
  Megaphone,
  Pause,
  Play,
  RefreshCw,
  Search,
  SkipBack,
  SkipForward,
  X,
} from "lucide-react";
import { useAppStore } from "@/lib/store";
import {
  CLIENT_PALETTES,
  type TaskItem,
} from "@/lib/types";
import { AvatarStack } from "@/components/ui/AvatarStack";
import { MOTION_EASING, MOTION_SPRINGS } from "@/lib/motion/presets";
import { sparkleOnCompletion } from "@/lib/seasonalEvents";
import { useMetaSyncOptional } from "@/components/meta/MetaSyncProvider";
import { MetaSyncSwitches } from "@/components/meta/MetaSyncSwitches";
import { useSpotifyMediaOptional } from "@/components/spotify/SpotifyMediaProvider";
import { resolveIslandPrimaryMode } from "@/lib/dynamicIsland/islandPriority";
import { allowsMetaBatchSync } from "@/lib/meta/flavorSyncPolicy";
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
import { computeLiveSearchResults } from "@/lib/search/liveSearchResults";

const MONTH_SHORT_ES = [
  "ene", "feb", "mar", "abr", "may", "jun",
  "jul", "ago", "sep", "oct", "nov", "dic",
];

const AGENDA_SEEN_KEY = "companion_island_agenda_seen_v1";
const TASK_ROTATE_MS = 3_000;
const TASK_CROSSFADE = { duration: 0.55, ease: MOTION_EASING.editorial };
/** Altura de la píldora compacta. El anclaje del header reserva siempre esta altura. */
const COMPACT_HEIGHT_PX = 44;
/** Anchos tipo iOS: la píldora nunca ocupa todo el anclaje; se capan a estos
 *  topes y además a `max-w-full` (ancho del header) en pantallas chicas. */
const COMPACT_WIDTH_PX = 340;
const HOVER_WIDTH_PX = 400;
const AGENDA_WIDTH_PX = 444;
const SPOTIFY_WIDTH_PX = 400;
const SEARCH_WIDTH_PX = 440;
const NEWTASK_WIDTH_PX = 400;
const AGENDA_PANEL_ID = "dynamic-island-agenda-panel";
const SPOTIFY_PANEL_ID = "dynamic-island-spotify-panel";
const SEARCH_PANEL_ID = "dynamic-island-search-panel";
const NEWTASK_PANEL_ID = "dynamic-island-newtask-panel";

/** El header mobile dispara estos modos con botones chicos (lupa / +). */
export const ISLAND_OPEN_SEARCH_EVENT = "companion:island-open-search";
export const ISLAND_OPEN_NEWTASK_EVENT = "companion:island-open-newtask";

type ExpandedMode = "agenda" | "spotify" | "search" | "newtask" | null;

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
 * Dynamic Island de una sola píldora (estilo iOS / SmoothUI):
 * - Anclaje estable de 44px en el header: el shell es siempre `absolute`
 *   sobre ese anclaje y solo anima altura/radio; nada cambia el layout
 *   de los hermanos (buscador, acciones) al abrir/cerrar.
 * - Apertura/cierre por clic/tap explícito en los segmentos compactos
 *   (o en el botón de cambio del panel expandido), clic fuera o Escape.
 *   El hover (solo mouse) ensancha la píldora y, si hay tareas pendientes
 *   de hoy, despliega un peek hacia abajo — visual únicamente, sin
 *   cambiar `expandedMode`; el clic sobre el peek fija la Agenda abierta.
 * - La altura expandida se mide con ResizeObserver sobre el contenido
 *   (flex-none, independiente de la altura animada del shell) y el shell
 *   la interpola con spring lento sin rebote.
 */
export function TodayDynamicIsland() {
  const {
    tasks,
    clients,
    members,
    currentUser,
    updateTaskStatus,
    resolvedTheme,
    resources,
    messages,
    searchQuery,
    setSearchQuery,
    addTask,
    setNewModalOpen,
    activeFlavor,
  } = useAppStore();
  const metaSync = useMetaSyncOptional();
  const spotify = useSpotifyMediaOptional();

  const [expandedMode, setExpandedMode] = useState<ExpandedMode>(null);
  const [quickTitle, setQuickTitle] = useState("");
  const [seenAgendaSig, setSeenAgendaSig] = useState(readSeenAgendaSig);
  const [taskRotateIndex, setTaskRotateIndex] = useState(0);
  const [now, setNow] = useState<Date>(() => new Date());
  const [expandedContentHeight, setExpandedContentHeight] =
    useState(COMPACT_HEIGHT_PX);
  const islandRef = useRef<HTMLDivElement>(null);
  const contentMeasureRef = useRef<HTMLDivElement>(null);
  const [hoverWidened, setHoverWidened] = useState(false);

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
  const focusRing =
    tone === "night"
      ? "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/50"
      : "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70";

  const agendaExpanded = expandedMode === "agenda";
  const spotifyExpanded = expandedMode === "spotify";
  const searchExpanded = expandedMode === "search";
  const newtaskExpanded = expandedMode === "newtask";
  const isExpanded = expandedMode !== null;
  const reducedMotion = useReducedMotion();
  const shellTransition = reducedMotion ? { duration: 0 } : MOTION_SPRINGS.islandShell;
  const islandRadius = (expanded: boolean) => islandShellRadiusPx(expanded);

  // Crossfade contenido compacto <-> panel, con blur/scale corto (estilo
  // SmoothUI). El shell ya se está expandiendo por altura; el contenido
  // entra con un leve delay para no deformarse durante el morph.
  const contentVariants = reducedMotion
    ? {
        enter: { opacity: 0 },
        center: { opacity: 1 },
        exit: { opacity: 0, transition: { duration: 0 } },
      }
    : {
        enter: { opacity: 0, y: 10, scale: 0.985, filter: "blur(6px)" },
        center: {
          opacity: 1,
          y: 0,
          scale: 1,
          filter: "blur(0px)",
          transition: {
            duration: 0.38,
            ease: MOTION_EASING.editorial,
            delay: 0.07,
          },
        },
        exit: {
          opacity: 0,
          y: -8,
          scale: 0.99,
          filter: "blur(5px)",
          transition: { duration: 0.16, ease: MOTION_EASING.editorial },
        },
      };

  useEffect(() => {
    const tick = window.setInterval(() => {
      if (document.visibilityState === "visible") setNow(new Date());
    }, 30_000);
    return () => window.clearInterval(tick);
  }, []);

  // Medir la altura natural del contenido activo (compacto o panel). El
  // wrapper es flex-none: su altura no depende de la altura animada del
  // shell, así que el ResizeObserver no entra en loop y el shell puede
  // interpolar con spring hacia el valor medido sin saltos.
  useEffect(() => {
    const el = contentMeasureRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      const height = el.offsetHeight;
      if (height > 0) setExpandedContentHeight(height);
    });
    observer.observe(el);
    return () => observer.disconnect();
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
  const batchSyncAllowed = allowsMetaBatchSync(activeFlavor.id);
  const manualMetaSyncEnabled =
    metaSync?.manualSyncEnabled !== false && !metaSync?.disabledByEnv;
  const spotifyPlaybackActive = Boolean(spotify?.engaged && spotify.media.playing);
  const rotatePaused =
    agendaExpanded || metaRunning || metaDone || spotifyPlaybackActive;

  // Hover con mouse: ensancha la píldora; si hay pendientes, despliega el
  // peek de agenda hacia abajo. Nunca pisa la prioridad de Meta Sync.
  const hoverPeek =
    hoverWidened && !isExpanded && !metaRunning && !metaDone && incompleteCount > 0;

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

  /** Cambia de modo limpiamente (agenda <-> spotify) sin pasar por compacto. */
  const setMode = useCallback(
    (next: ExpandedMode) => {
      if (expandedMode === "agenda" && next !== "agenda") markAgendaSeen();
      setExpandedMode(next);
    },
    [expandedMode, markAgendaSeen],
  );

  const toggleAgenda = useCallback(() => {
    if (metaRunning || metaDone) return;
    setMode(agendaExpanded ? null : "agenda");
  }, [agendaExpanded, metaDone, metaRunning, setMode]);

  const toggleSpotify = useCallback(() => {
    setMode(spotifyExpanded ? null : "spotify");
  }, [setMode, spotifyExpanded]);

  // Apertura desde los botones chicos del header mobile (lupa / +).
  useEffect(() => {
    const openSearch = () => setMode(expandedMode === "search" ? null : "search");
    const openNewTask = () => setMode(expandedMode === "newtask" ? null : "newtask");
    window.addEventListener(ISLAND_OPEN_SEARCH_EVENT, openSearch);
    window.addEventListener(ISLAND_OPEN_NEWTASK_EVENT, openNewTask);
    return () => {
      window.removeEventListener(ISLAND_OPEN_SEARCH_EVENT, openSearch);
      window.removeEventListener(ISLAND_OPEN_NEWTASK_EVENT, openNewTask);
    };
  }, [expandedMode, setMode]);

  const liveResults = useMemo(
    () => computeLiveSearchResults({ query: searchQuery, clients, tasks, resources, messages }),
    [searchQuery, clients, tasks, resources, messages],
  );

  const handleQuickCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const title = quickTitle.trim();
    if (!title || !currentUser) return;
    const nowDate = new Date();
    const jsDay = nowDate.getDay();
    const iso = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, "0")}-${String(
      nowDate.getDate(),
    ).padStart(2, "0")}`;
    addTask({
      clientId: activeFlavor.features.allowInternalTasks
        ? ""
        : (clients.find((c) => !c.archivedAt)?.id ?? ""),
      itemType: "task",
      title,
      description: "",
      status: "en_progreso",
      priority: "media",
      category: activeFlavor.services[0] ?? "Redes",
      contentType: "Diseño",
      platforms: [],
      platformStatuses: {},
      notes: "",
      internalNotes: "",
      planYear: nowDate.getFullYear(),
      planMonth: nowDate.getMonth(),
      planDay: nowDate.getDate(),
      dayIndex: jsDay === 0 ? 6 : jsDay - 1,
      durationDays: 1,
      startTime: "10:00",
      endTime: "11:00",
      dueDate: iso,
      assigneeIds: [currentUser.id],
      tags: ["Diseño"],
      subtasks: [],
    });
    setQuickTitle("");
    setMode("agenda");
  };

  // Si el provider de Spotify deja de existir con su panel abierto, cerrar.
  useEffect(() => {
    if (spotifyExpanded && !spotify) setExpandedMode(null);
  }, [spotify, spotifyExpanded]);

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
    batchSyncAllowed &&
    Boolean(metaSync && (metaSync.linkedCount ?? 0) > 0 && !metaRunning && !metaDone) &&
    manualMetaSyncEnabled;

  useEffect(() => {
    if (typeof document === "undefined") return;
    if (isExpanded) {
      document.documentElement.dataset.islandExpanded = "1";
    } else {
      delete document.documentElement.dataset.islandExpanded;
    }
    return () => {
      delete document.documentElement.dataset.islandExpanded;
    };
  }, [isExpanded]);

  if (!currentUser) return null;

  const compactPreview = metaRunning && progress ? (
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
  );

  return (
    <>
      {/* Anclaje estable: reserva siempre 44px en el header, nunca cambia
          de tamaño ni desplaza hermanos. El shell vive encima (absolute)
          y al expandirse crece hacia abajo como overlay. El backdrop
          para clic-fuera se renderiza DENTRO de este árbol (mismo
          contexto que el shell, z menor) y es transparente: sin blur ni
          dim sobre la página — el único blur es el backdrop-filter del
          propio glass, detrás de la píldora. */}
      <div
        ref={islandRef}
        className="relative z-20 mx-auto h-11 w-full max-w-xl min-w-0 shrink-0"
      >
        <AnimatePresence>
          {isExpanded ? (
            <motion.div
              key="island-frosted-overlay"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reducedMotion ? 0 : 0.35, ease: MOTION_EASING.editorial }}
              className="fixed inset-0 z-0"
              role="presentation"
            >
              <button
                type="button"
                aria-label="Cerrar panel"
                onClick={collapseIsland}
                className="absolute inset-0 cursor-default"
              />
            </motion.div>
          ) : null}
        </AnimatePresence>
        <motion.div
          initial={false}
          style={{ x: "-50%", boxShadow: pillShadow }}
          onPointerEnter={(e) => {
            if (e.pointerType === "mouse") setHoverWidened(true);
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") setHoverWidened(false);
          }}
          animate={{
            width: agendaExpanded
              ? AGENDA_WIDTH_PX
              : spotifyExpanded
                ? SPOTIFY_WIDTH_PX
                : searchExpanded
                  ? SEARCH_WIDTH_PX
                  : newtaskExpanded
                    ? NEWTASK_WIDTH_PX
                    : hoverWidened
                      ? HOVER_WIDTH_PX
                      : COMPACT_WIDTH_PX,
            height: isExpanded || hoverPeek
              ? Math.max(COMPACT_HEIGHT_PX, expandedContentHeight)
              : COMPACT_HEIGHT_PX,
            borderRadius: islandRadius(isExpanded || hoverPeek),
          }}
          transition={{
            width: shellTransition,
            height: shellTransition,
            borderRadius: shellTransition,
          }}
          className="absolute left-1/2 top-0 z-20 flex w-full max-w-[88%] flex-col overflow-hidden origin-top will-change-[height,width] lg:max-w-full"
        >
          <IslandGlassLayers
            expanded={isExpanded || hoverPeek}
            pillClasses={pillClasses}
            transition={shellTransition}
          />
          <div
            ref={contentMeasureRef}
            className={`relative z-[1] flex w-full shrink-0 flex-col ${textPrimary}`}
          >
            <AnimatePresence initial={false} mode="popLayout">
              {agendaExpanded ? (
                <motion.div
                  key="expanded-agenda"
                  id={AGENDA_PANEL_ID}
                  role="dialog"
                  aria-label="Agenda de hoy"
                  variants={contentVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  data-dynamic-island-panel
                  className="flex max-h-[min(34rem,72dvh)] min-w-0 flex-col gap-3 overflow-y-auto overscroll-contain p-4"
                >
                  <div className={`flex items-start justify-between gap-2 border-b pb-2 ${divider}`}>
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
                    <div className="flex shrink-0 items-center gap-1.5">
                      {spotify ? (
                        <button
                          type="button"
                          onClick={() => setMode("spotify")}
                          aria-label="Cambiar a Spotify"
                          title="Spotify"
                          className={`inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2.5 text-[10px] font-bold touch-manipulation ${ghost} ${focusRing}`}
                        >
                          <SpotifyLogo size={14} className="text-[#1DB954]" />
                          Spotify
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={collapseIsland}
                        aria-label="Cerrar agenda"
                        title="Cerrar (Esc)"
                        className={`grid size-9 cursor-pointer place-items-center rounded-full touch-manipulation ${ghost} ${focusRing}`}
                      >
                        <ChevronUp className="size-4" />
                      </button>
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
                                className={`grid size-9 shrink-0 place-items-center rounded-full border cursor-pointer ${focusRing} ${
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
                              className={`grid size-9 place-items-center rounded-xl ${ghost} ${focusRing}`}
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
                      className={`w-full inline-flex items-center justify-center gap-1 rounded-xl px-2 py-2.5 text-[11px] font-bold ${softAction} ${focusRing}`}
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
                      className={`flex-1 inline-flex items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-bold ${softAction} ${focusRing}`}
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
                      {manualMetaSyncEnabled && batchSyncAllowed ? (
                        <div className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap">
                          <button
                            type="button"
                            disabled={metaSyncBusy || metaSync.loadingLinks}
                            onClick={() => void metaSync.syncBatch(10)}
                            className={`inline-flex w-full min-w-0 flex-1 items-center justify-center rounded-xl px-2 py-2 text-[10.5px] font-bold disabled:opacity-45 ${ghost} cursor-pointer disabled:cursor-not-allowed sm:min-w-[9rem] ${focusRing}`}
                          >
                            {metaSync.teamSyncBlocked ? "Sync en curso" : "Pasada (tanda 10)"}
                          </button>
                          {metaSync.canSyncAllLinked && (metaSync.linkedCount ?? 0) > 10 && (
                            <button
                              type="button"
                              disabled={metaSyncBusy || metaSync.loadingLinks}
                              onClick={() => void metaSync.syncAllLinked()}
                              className={`inline-flex w-full min-w-0 flex-1 items-center justify-center rounded-xl px-2 py-2 text-[10.5px] font-bold disabled:opacity-45 ${ghost} cursor-pointer disabled:cursor-not-allowed sm:min-w-[9rem] ${focusRing}`}
                            >
                              Todas ({metaSync.linkedCount})
                            </button>
                          )}
                        </div>
                      ) : !manualMetaSyncEnabled ? (
                        <p className={`text-[10px] font-semibold ${muted}`}>
                          Refresh manual pausado para este workspace
                          {metaSync.disabledByEnv ? " (kill switch de entorno activo)" : ""}.
                        </p>
                      ) : null}
                      {!metaSync.autoSyncEnabled && (
                        <p className={`text-[10px] ${faint}`}>
                          Sync automático pausado{metaSync.disabledByEnv ? " por entorno" : ""}.
                        </p>
                      )}
                      {/* MetaSyncSwitches usa vars del tema de la app, pero la
                          píldora invierte el tono (clara en modo noche): sin
                          este override, sus textos quedan lavados. */}
                      <div
                        style={
                          {
                            "--text-primary":
                              tone === "night" ? "#1c1917" : "#ffffff",
                            "--text-secondary":
                              tone === "night" ? "#44403c" : "rgba(255,255,255,0.85)",
                            "--text-muted":
                              tone === "night" ? "#57534e" : "rgba(255,255,255,0.72)",
                            "--bg-muted":
                              tone === "night" ? "rgba(0,0,0,0.07)" : "rgba(255,255,255,0.14)",
                            "--border-subtle":
                              tone === "night" ? "rgba(0,0,0,0.14)" : "rgba(255,255,255,0.22)",
                            "--ui-accent": "#292524",
                            "--island-warn":
                              tone === "night" ? "#B45309" : "#fbbf24",
                          } as React.CSSProperties
                        }
                      >
                        <MetaSyncSwitches />
                      </div>
                    </div>
                  )}
                </motion.div>
              ) : hoverPeek ? (
                <motion.div
                  key="peek-agenda"
                  variants={contentVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  className="flex min-w-0 flex-col p-3.5"
                >
                  <div
                    className="cursor-pointer space-y-2"
                    onClick={() => setMode("agenda")}
                    role="presentation"
                  >
                    <div className="pointer-events-none flex items-center justify-between gap-2">
                      <p className={`text-[11px] font-extrabold uppercase tracking-wider ${textPrimary}`}>
                        Hoy · {incompleteCount} pendiente{incompleteCount === 1 ? "" : "s"}
                      </p>
                      <span className={`font-mono text-[10px] tabular-nums ${muted}`}>
                        {doneCount}/{myTodayTasks.length}
                      </span>
                    </div>
                    <div className="pointer-events-none space-y-1.5">
                      {incompleteTasks.slice(0, 3).map((task) => (
                        <div
                          key={task.id}
                          className={`flex items-center gap-2 rounded-xl px-3 py-2 ${inset}`}
                        >
                          {task.startTime ? (
                            <span className={`shrink-0 font-mono text-[10px] font-bold tabular-nums ${muted}`}>
                              {task.startTime}
                            </span>
                          ) : null}
                          <span className={`min-w-0 flex-1 truncate text-xs font-bold ${textPrimary}`}>
                            {task.title}
                          </span>
                          <span className="size-1.5 shrink-0 rounded-full bg-[var(--ui-accent)]" />
                        </div>
                      ))}
                    </div>
                    <p className={`pointer-events-none text-center text-[10px] ${muted}`}>
                      Clic para abrir tu agenda
                    </p>
                  </div>
                </motion.div>
              ) : spotifyExpanded && spotify ? (
                <motion.div
                  key="expanded-spotify"
                  id={SPOTIFY_PANEL_ID}
                  role="dialog"
                  aria-label="Spotify"
                  variants={contentVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  data-dynamic-island-panel
                  className="flex max-h-[min(34rem,72dvh)] min-w-0 flex-col gap-3 overflow-y-auto overscroll-contain p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <SpotifyLogo size={24} className="text-[#1DB954]" />
                      <p className={`text-sm font-extrabold ${textPrimary}`}>Spotify</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setMode("agenda")}
                        aria-label="Cambiar a agenda"
                        title="Agenda"
                        className={`inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2.5 text-[10px] font-bold touch-manipulation ${ghost} ${focusRing}`}
                      >
                        <CalendarDays className="size-3.5" />
                        Agenda
                      </button>
                      <button
                        type="button"
                        onClick={collapseIsland}
                        aria-label="Cerrar Spotify"
                        title="Cerrar (Esc)"
                        className={`grid size-9 cursor-pointer place-items-center rounded-full touch-manipulation ${ghost} ${focusRing}`}
                      >
                        <ChevronUp className="size-4" />
                      </button>
                    </div>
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
                </motion.div>
              ) : searchExpanded ? (
                <motion.div
                  key="expanded-search"
                  id={SEARCH_PANEL_ID}
                  role="dialog"
                  aria-label="Buscar"
                  variants={contentVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  data-dynamic-island-panel
                  className="flex max-h-[min(34rem,72dvh)] min-w-0 flex-col gap-2 overflow-y-auto overscroll-contain p-4"
                >
                  <div className={`flex items-center gap-2 rounded-full px-3 py-1.5 ${inset}`}>
                    <Search className={`size-4 shrink-0 ${muted}`} aria-hidden />
                    <input
                      autoFocus
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Buscar clientes, tareas, recursos o mensajes…"
                      aria-label="Buscar en Companion"
                      className={`min-w-0 flex-1 bg-transparent text-sm ${textPrimary} ${tone === "night" ? "placeholder:text-neutral-500" : "placeholder:text-white/50"} focus:outline-none`}
                    />
                    {searchQuery ? (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        aria-label="Limpiar búsqueda"
                        className={`grid size-7 shrink-0 cursor-pointer place-items-center rounded-full touch-manipulation ${ghost} ${focusRing}`}
                      >
                        <X className="size-3.5" />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={collapseIsland}
                      aria-label="Cerrar búsqueda"
                      title="Cerrar (Esc)"
                      className={`grid size-7 shrink-0 cursor-pointer place-items-center rounded-full touch-manipulation ${ghost} ${focusRing}`}
                    >
                      <ChevronUp className="size-4" />
                    </button>
                  </div>

                  {searchQuery.trim() ? (
                    liveResults.length === 0 ? (
                      <p className={`px-1 py-2 text-xs ${muted}`}>
                        Sin resultados para “{searchQuery.trim()}”.
                      </p>
                    ) : (
                      <ul className="space-y-1 pr-1">
                        {liveResults.map((res) => (
                          <li key={res.id}>
                            <Link
                              href={res.href}
                              onClick={collapseIsland}
                              className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 ${inset} ${focusRing}`}
                            >
                              <span className="min-w-0">
                                <span className={`block text-[9px] font-bold uppercase tracking-wider ${muted}`}>
                                  {res.group}
                                </span>
                                <span className={`block truncate text-xs font-bold ${textPrimary}`}>
                                  {res.title}
                                </span>
                              </span>
                              <ArrowUpRight className={`size-3.5 shrink-0 ${muted}`} />
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )
                  ) : (
                    <p className={`px-1 py-1 text-xs ${muted}`}>
                      Buscá clientes, tareas, recursos o mensajes del equipo.
                    </p>
                  )}
                </motion.div>
              ) : newtaskExpanded ? (
                <motion.div
                  key="expanded-newtask"
                  id={NEWTASK_PANEL_ID}
                  role="dialog"
                  aria-label="Nueva tarea rápida"
                  variants={contentVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  data-dynamic-island-panel
                  className="flex max-h-[min(34rem,72dvh)] min-w-0 flex-col gap-3 overflow-y-auto overscroll-contain p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className={`text-sm font-extrabold ${textPrimary}`}>Nueva tarea rápida</p>
                    <button
                      type="button"
                      onClick={collapseIsland}
                      aria-label="Cerrar"
                      title="Cerrar (Esc)"
                      className={`grid size-8 shrink-0 cursor-pointer place-items-center rounded-full touch-manipulation ${ghost} ${focusRing}`}
                    >
                      <ChevronUp className="size-4" />
                    </button>
                  </div>
                  <form onSubmit={handleQuickCreate} className="space-y-2">
                    <input
                      autoFocus
                      value={quickTitle}
                      onChange={(e) => setQuickTitle(e.target.value)}
                      placeholder="¿Qué hay que hacer?"
                      aria-label="Título de la tarea"
                      className={`w-full rounded-2xl px-3.5 py-3 text-sm ${inset} ${textPrimary} ${tone === "night" ? "placeholder:text-neutral-500" : "placeholder:text-white/50"} focus:outline-none`}
                    />
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={!quickTitle.trim()}
                        className={`ui-accent flex-1 cursor-pointer rounded-xl px-3 py-2.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-45 ${focusRing}`}
                      >
                        Crear para hoy
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          collapseIsland();
                          setNewModalOpen(true);
                        }}
                        className={`cursor-pointer rounded-xl px-3 py-2.5 text-xs font-bold touch-manipulation ${ghost} ${focusRing}`}
                      >
                        Formulario completo
                      </button>
                    </div>
                  </form>
                  <p className={`text-[11px] ${muted}`}>
                    Queda asignada a vos, para hoy. Después la editás en Tareas.
                  </p>
                </motion.div>
              ) : (
                <motion.div
                  key="compact"
                  variants={contentVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  className="flex h-11 w-full min-w-0 items-center gap-1.5 px-3 sm:px-3.5"
                >
                  {showMetaSyncControl && metaSync ? (
                    <IslandMetaSyncButton
                      metaSync={metaSync}
                      ghost={ghost}
                      disabled={metaSyncBusy}
                      compact
                    />
                  ) : null}
                  {metaRunning || metaDone ? (
                    // Prioridad Meta: el segmento de agenda no es botón
                    // mientras corre/terminó el sync (no abre panel).
                    <div
                      aria-label={undefined}
                      className={`flex h-full min-w-0 flex-1 items-center gap-2 text-left ${textPrimary}`}
                    >
                      <div className="flex min-w-0 flex-1 items-center">{compactPreview}</div>
                    </div>
                  ) : (
                    <motion.button
                      type="button"
                      onClick={toggleAgenda}
                      aria-expanded={false}
                      aria-controls={AGENDA_PANEL_ID}
                      aria-label="Abrir agenda de hoy"
                      title="Agenda de hoy"
                      whileHover={reducedMotion ? undefined : { scale: 1.012 }}
                      whileTap={reducedMotion ? undefined : { scale: 0.985 }}
                      transition={MOTION_SPRINGS.gentle}
                      className={`flex h-full min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-full text-left touch-manipulation ${textPrimary} ${focusRing}`}
                    >
                      <span className="flex min-w-0 flex-1 items-center">{compactPreview}</span>
                      <ChevronDown
                        aria-hidden
                        className={`size-3.5 shrink-0 ${muted}`}
                      />
                    </motion.button>
                  )}
                  {spotify ? (
                    <>
                      <span
                        aria-hidden
                        className={`h-6 w-px shrink-0 ${progressTrack}`}
                      />
                      <motion.button
                        type="button"
                        onClick={toggleSpotify}
                        aria-expanded={false}
                        aria-controls={SPOTIFY_PANEL_ID}
                        aria-label={
                          spotify.media.title
                            ? `Abrir Spotify: ${spotify.media.title}`
                            : "Abrir Spotify"
                        }
                        title={spotify.media.title || "Spotify"}
                        whileHover={reducedMotion ? undefined : { scale: 1.06 }}
                        whileTap={reducedMotion ? undefined : { scale: 0.94 }}
                        transition={MOTION_SPRINGS.gentle}
                        className={`inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2.5 touch-manipulation ${focusRing}`}
                      >
                        <SpotifyLogo size={18} className="shrink-0 text-[#1DB954]" />
                        {spotify.media.albumArt && (
                          <img
                            src={spotify.media.albumArt}
                            alt=""
                            className="size-6 shrink-0 rounded-md object-cover"
                          />
                        )}
                      </motion.button>
                    </>
                  ) : null}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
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
  transition,
}: {
  expanded: boolean;
  pillClasses: string;
  transition: typeof MOTION_SPRINGS.islandShell | { duration: number };
}) {
  // Sin capa de sombra interna: la sombra va en el shell mismo (sigue su
  // radio animado). Una sombra adentro del overflow-hidden quedaba
  // recortada contra el rectángulo del shell y se veía como borde duro.
  return (
    <motion.span
      aria-hidden
      className={`pointer-events-none absolute inset-0 ${pillClasses}`}
      animate={{ borderRadius: islandShellRadiusPx(expanded) }}
      transition={transition}
    />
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
    <div className="flex w-full min-w-0 flex-col gap-1.5 py-0.5">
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
    </div>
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
