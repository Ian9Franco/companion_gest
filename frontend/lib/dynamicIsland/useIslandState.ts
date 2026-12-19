"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { usePathname } from "next/navigation";
import { useReducedMotion } from "framer-motion";
import { useAppStore } from "@/lib/store";
import type { TaskItem } from "@/lib/types";
import { useMetaSyncOptional } from "@/components/meta/MetaSyncProvider";
import { useSpotifyMediaOptional } from "@/components/spotify/SpotifyMediaProvider";
import { resolveIslandPrimaryMode } from "@/lib/dynamicIsland/islandPriority";
import { allowsMetaBatchSync } from "@/lib/meta/flavorSyncPolicy";
import {
  AGENDA_SEEN_KEY,
  COMPACT_HEIGHT_PX,
  ISLAND_OPEN_NEWTASK_EVENT,
  ISLAND_OPEN_SEARCH_EVENT,
  TASK_ROTATE_MS,
} from "@/lib/dynamicIsland/islandConstants";
import {
  formatIslandClock,
  formatIslandDateLabel,
  isTaskForToday,
  ISLAND_CLOCK_PLACEHOLDER,
  readSeenAgendaSig,
} from "@/lib/dynamicIsland/islandTaskToday";
import {
  initialIslandMachineState,
  reduceIslandMachine,
  type ExpandedMode,
} from "@/lib/dynamicIsland/islandStateMachine";

export function useIslandState() {
  const pathname = usePathname();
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
    isBusy,
  } = useAppStore();
  const metaSync = useMetaSyncOptional();
  const spotify = useSpotifyMediaOptional();

  const [machine, dispatch] = useReducer(reduceIslandMachine, undefined, initialIslandMachineState);
  const [agendaHoverDismissable, setAgendaHoverDismissable] = useState(false);
  const agendaHoverDismissableRef = useRef(false);
  const [quickTitle, setQuickTitle] = useState("");
  const isClient = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const seenFromStorage = useSyncExternalStore(
    (onStoreChange) => {
      if (typeof window === "undefined") return () => {};
      const onStorage = (e: StorageEvent) => {
        if (e.key === AGENDA_SEEN_KEY) onStoreChange();
      };
      window.addEventListener("storage", onStorage);
      return () => window.removeEventListener("storage", onStorage);
    },
    () => readSeenAgendaSig(),
    () => "",
  );
  const [seenLocal, setSeenLocal] = useState<string | null>(null);
  const seenAgendaSig = seenLocal ?? seenFromStorage;
  const [nowTick, setNowTick] = useState(0);
  const now = useMemo(() => {
    if (!isClient) return null;
    void nowTick;
    return new Date();
  }, [isClient, nowTick]);
  const [taskRotateIndex, setTaskRotateIndex] = useState(0);
  const [expandedContentHeight, setExpandedContentHeight] = useState(COMPACT_HEIGHT_PX);

  const islandRef = useRef<HTMLDivElement>(null);
  const contentMeasureRef = useRef<HTMLDivElement>(null);

  const { expandedMode, hoverWidened } = machine;
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    dispatch({ type: "CLOSE" });
  }, [pathname]);

  useEffect(() => {
    if (!isClient) return;
    const tick = window.setInterval(() => {
      if (document.visibilityState === "visible") setNowTick((n) => n + 1);
    }, 30_000);
    return () => window.clearInterval(tick);
  }, [isClient]);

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

  const dateLabel = now ? formatIslandDateLabel(now) : "— —";
  const timeLabel = now ? formatIslandClock(now) : ISLAND_CLOCK_PLACEHOLDER;

  const archivedIds = useMemo(
    () => new Set(clients.filter((c) => c.archivedAt).map((c) => c.id)),
    [clients],
  );

  const myTodayTasks = useMemo(() => {
    if (!currentUser || !now) return [] as TaskItem[];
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

  const showAgendaUnseenDot =
    isClient && Boolean(agendaSig) && agendaSig !== seenAgendaSig;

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

  const metaRunning = primaryMode === "meta-sync" && Boolean(metaSync);
  const metaDone = primaryMode === "meta-done" && Boolean(metaSync);
  const metaSyncBusy =
    islandProgress?.status === "running" || Boolean(metaSync?.teamSyncBlocked);
  const batchSyncAllowed = allowsMetaBatchSync(activeFlavor.id);
  const manualMetaSyncEnabled =
    metaSync?.manualSyncEnabled !== false && !metaSync?.disabledByEnv;
  const spotifyPlaybackActive = Boolean(spotify?.engaged && spotify.media.playing);
  const rotatePaused =
    expandedMode === "agenda" || metaRunning || metaDone || spotifyPlaybackActive;

  const isExpanded = expandedMode !== null;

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
    if (typeof window === "undefined") return;
    localStorage.setItem(AGENDA_SEEN_KEY, agendaSig);
    setSeenLocal(agendaSig);
  }, [agendaSig]);

  const collapseIsland = useCallback(() => {
    if (expandedMode === "agenda") markAgendaSeen();
    agendaHoverDismissableRef.current = false;
    setAgendaHoverDismissable(false);
    dispatch({ type: "CLOSE" });
  }, [expandedMode, markAgendaSeen]);

  const setMode = useCallback(
    (next: ExpandedMode | null) => {
      if (expandedMode === "agenda" && next !== "agenda") markAgendaSeen();
      agendaHoverDismissableRef.current = false;
      setAgendaHoverDismissable(false);
      dispatch({ type: "SET_MODE", mode: next });
    },
    [expandedMode, markAgendaSeen],
  );

  const toggleAgenda = useCallback(() => {
    if (metaRunning || metaDone) return;
    agendaHoverDismissableRef.current = false;
    setAgendaHoverDismissable(false);
    if (expandedMode === "agenda") {
      markAgendaSeen();
      dispatch({ type: "SET_MODE", mode: null });
    } else {
      dispatch({ type: "SET_MODE", mode: "agenda" });
    }
  }, [metaDone, metaRunning, expandedMode, markAgendaSeen]);

  const handleShellPointerEnter = useCallback(
    (pointerType: string) => {
      if (pointerType !== "mouse") return;
      if (metaRunning || metaDone) return;
      if (expandedMode !== null) return;
      agendaHoverDismissableRef.current = true;
      setAgendaHoverDismissable(true);
      dispatch({ type: "SET_MODE", mode: "agenda" });
    },
    [metaDone, metaRunning, expandedMode],
  );

  const handleShellPointerLeave = useCallback(
    (pointerType: string) => {
      if (pointerType !== "mouse") return;
      if (!agendaHoverDismissableRef.current) return;
      agendaHoverDismissableRef.current = false;
      setAgendaHoverDismissable(false);
      collapseIsland();
    },
    [collapseIsland],
  );

  const toggleSpotify = useCallback(() => {
    dispatch({ type: "TOGGLE_MODE", mode: "spotify" });
  }, []);

  useEffect(() => {
    const openSearch = () => dispatch({ type: "TOGGLE_SEARCH" });
    const openNewTask = () => dispatch({ type: "TOGGLE_NEWTASK" });
    window.addEventListener(ISLAND_OPEN_SEARCH_EVENT, openSearch);
    window.addEventListener(ISLAND_OPEN_NEWTASK_EVENT, openNewTask);
    return () => {
      window.removeEventListener(ISLAND_OPEN_SEARCH_EVENT, openSearch);
      window.removeEventListener(ISLAND_OPEN_NEWTASK_EVENT, openNewTask);
    };
  }, []);

  useEffect(() => {
    if (expandedMode === "spotify" && !spotify) dispatch({ type: "CLOSE" });
  }, [spotify, expandedMode]);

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

  const progress = islandProgress;
  const metaIndex =
    progress && progress.total > 0
      ? Math.min(progress.completed + (metaRunning ? 1 : 0), progress.total)
      : 0;

  const showMetaSyncControl =
    batchSyncAllowed &&
    Boolean(metaSync && (metaSync.linkedCount ?? 0) > 0 && !metaRunning && !metaDone) &&
    manualMetaSyncEnabled;

  const handleQuickCreate = useCallback(
    (e: React.FormEvent) => {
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
    },
    [quickTitle, currentUser, addTask, activeFlavor, clients, setMode],
  );

  return {
    currentUser,
    tasks,
    clients,
    members,
    updateTaskStatus,
    resolvedTheme,
    searchQuery,
    setSearchQuery,
    setNewModalOpen,
    resources,
    messages,
    metaSync,
    spotify,
    isBusy,
    islandRef,
    contentMeasureRef,
    expandedMode,
    agendaHoverDismissable,
    handleShellPointerEnter,
    handleShellPointerLeave,
    quickTitle,
    setQuickTitle,
    expandedContentHeight,
    reducedMotion,
    dateLabel,
    timeLabel,
    myTodayTasks,
    hasTasks,
    incompleteTasks,
    incompleteCount,
    allCompleteToday,
    expandedTasks,
    extraTaskCount,
    metaRunning,
    metaDone,
    metaSyncBusy,
    manualMetaSyncEnabled,
    batchSyncAllowed,
    isExpanded,
    rotatingTask,
    rotatingAssignees,
    doneCount,
    progress,
    metaIndex,
    showMetaSyncControl,
    showAgendaUnseenDot,
    isClient,
    toggleAgenda,
    toggleSpotify,
    collapseIsland,
    setMode,
    handleQuickCreate,
  };
}

export type UseIslandStateReturn = ReturnType<typeof useIslandState>;