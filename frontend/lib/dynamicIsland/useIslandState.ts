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
import { useApiActivity } from "@/lib/api/apiActivityTracker";
import { type ThemePreference, useAppStore } from "@/lib/store";
import type { TaskItem } from "@/lib/types";
import { useMetaSyncOptional } from "@/components/meta/MetaSyncProvider";
import { useSpotifyMediaOptional } from "@/components/spotify/SpotifyMediaProvider";
import { resolveIslandPrimaryMode } from "@/lib/dynamicIsland/islandPriority";
import { allowsMetaBatchSync } from "@/lib/meta/flavorSyncPolicy";
import {
  AGENDA_SEEN_KEY,
  COMPACT_HEIGHT_PX,
  ISLAND_OPEN_HISTORY_EVENT,
  ISLAND_OPEN_MENU_EVENT,
  ISLAND_OPEN_NEWTASK_EVENT,
  ISLAND_OPEN_NOTIFICATIONS_EVENT,
  ISLAND_OPEN_SEARCH_EVENT,
  TASK_ROTATE_MS,
} from "@/lib/dynamicIsland/islandConstants";
import { resolveNextTaskSummary } from "@/lib/dynamicIsland/islandNextTask";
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
import { useIslandIncomingNotification } from "@/lib/dynamicIsland/useIslandIncomingNotification";
import { isVisibleUnreadNotification } from "@/lib/notifications/filters";

export function useIslandState() {
  const pathname = usePathname();
  const {
    tasks,
    clients,
    members,
    currentUser,
    currentUserId,
    hydrated,
    notifications,
    markNotificationRead,
    updateTaskStatus,
    themePreference,
    resolvedTheme,
    setThemePreference,
    resources,
    messages,
    searchQuery,
    setSearchQuery,
    addTask,
    setNewModalOpen,
    activeFlavor,
    selectedFlavorId,
    isBusy,
    toggleBusy,
    pendingMutations,
    syncNow,
    logout,
  } = useAppStore();
  const metaSync = useMetaSyncOptional();
  const spotify = useSpotifyMediaOptional();
  const apiActivity = useApiActivity();
  const autoOpenedByApiRef = useRef(false);
  const apiAutoDismissedRef = useRef(false);

  const [machine, dispatch] = useReducer(reduceIslandMachine, undefined, initialIslandMachineState);
  const [agendaHoverDismissableRaw, setAgendaHoverDismissable] = useState(false);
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
  const [taskRotateState, setTaskRotateState] = useState({ sig: "", index: 0 });
  const [expandedContentHeight, setExpandedContentHeight] = useState(COMPACT_HEIGHT_PX);

  const islandRef = useRef<HTMLDivElement>(null);
  const contentMeasureRef = useRef<HTMLDivElement>(null);

  const { expandedMode } = machine;
  const agendaHoverDismissable =
    agendaHoverDismissableRaw && expandedMode === "agenda";
  const reducedMotion = useReducedMotion();

  const unreadNotificationIds = useMemo(
    () =>
      notifications
        .filter((n) => isVisibleUnreadNotification(n, currentUserId))
        .map((n) => n.id),
    [notifications, currentUserId],
  );
  const unreadNotifications = unreadNotificationIds.length;

  const { incomingNotification, dismissIncomingNotification } =
    useIslandIncomingNotification({
      notifications,
      currentUserId,
      hydrated,
      isBusy,
    });

  useEffect(() => {
    agendaHoverDismissableRef.current = false;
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
  const incompleteTasks = useMemo(
    () => myTodayTasks.filter((t) => t.status !== "completada"),
    [myTodayTasks],
  );
  const incompleteCount = incompleteTasks.length;
  const allCompleteToday = hasTasks && incompleteCount === 0;

  const nextTaskSummary = useMemo(
    () => resolveNextTaskSummary(incompleteTasks, now),
    [incompleteTasks, now],
  );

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
  const notificationActivityActive =
    !metaRunning && !metaDone && Boolean(incomingNotification);
  const rotatePaused =
    expandedMode === "agenda" ||
    metaRunning ||
    metaDone ||
    notificationActivityActive ||
    spotifyPlaybackActive;

  const isExpanded = expandedMode !== null;

  const taskRotateIndex =
    taskRotateState.sig === previewTaskSig ? taskRotateState.index : 0;

  const rotatingTask =
    previewTasks[taskRotateIndex % Math.max(1, previewTasks.length)] ?? previewTasks[0];
  const rotatingAssignees = rotatingTask
    ? members.filter((m) => rotatingTask.assigneeIds.includes(m.id))
    : [];

  useEffect(() => {
    if (previewTasks.length <= 1 || rotatePaused) return;
    const ms = reducedMotion ? 8_000 : TASK_ROTATE_MS;
    const id = window.setInterval(() => {
      setTaskRotateState((prev) => {
        const base = prev.sig === previewTaskSig ? prev.index : 0;
        return { sig: previewTaskSig, index: (base + 1) % previewTasks.length };
      });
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
    (pointerType: string, target?: EventTarget | null) => {
      if (pointerType !== "mouse") return;
      if (metaRunning || metaDone || notificationActivityActive) return;
      if (expandedMode !== null) return;
      if (
        target instanceof HTMLElement &&
        target.closest("[data-island-direct-trigger]")
      ) {
        return;
      }
      agendaHoverDismissableRef.current = true;
      setAgendaHoverDismissable(true);
      dispatch({ type: "SET_MODE", mode: "agenda" });
    },
    [metaDone, metaRunning, notificationActivityActive, expandedMode],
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
    agendaHoverDismissableRef.current = false;
    setAgendaHoverDismissable(false);
    dispatch({ type: "TOGGLE_MODE", mode: "spotify" });
  }, []);

  const toggleMenu = useCallback(() => {
    agendaHoverDismissableRef.current = false;
    setAgendaHoverDismissable(false);
    dispatch({ type: "TOGGLE_MODE", mode: "menu" });
  }, []);

  const cycleTheme = useCallback(() => {
    const order: ThemePreference[] = ["auto", "morning", "afternoon", "night"];
    const next = order[(order.indexOf(themePreference) + 1) % order.length] ?? "auto";
    setThemePreference(next);
  }, [themePreference, setThemePreference]);

  const openNotificationsDrawer = useCallback(() => {
    dismissIncomingNotification();
    collapseIsland();
    window.setTimeout(() => {
      window.dispatchEvent(new Event(ISLAND_OPEN_NOTIFICATIONS_EVENT));
    }, 0);
  }, [collapseIsland, dismissIncomingNotification]);

  const openHistoryDrawer = useCallback(() => {
    collapseIsland();
    window.setTimeout(() => {
      window.dispatchEvent(new Event(ISLAND_OPEN_HISTORY_EVENT));
    }, 0);
  }, [collapseIsland]);

  useEffect(() => {
    const openSearch = () => {
      agendaHoverDismissableRef.current = false;
      setAgendaHoverDismissable(false);
      dispatch({ type: "TOGGLE_SEARCH" });
    };
    const openNewTask = () => {
      agendaHoverDismissableRef.current = false;
      setAgendaHoverDismissable(false);
      dispatch({ type: "TOGGLE_NEWTASK" });
    };
    const openMenu = () => {
      agendaHoverDismissableRef.current = false;
      setAgendaHoverDismissable(false);
      dispatch({ type: "TOGGLE_MODE", mode: "menu" });
    };
    window.addEventListener(ISLAND_OPEN_SEARCH_EVENT, openSearch);
    window.addEventListener(ISLAND_OPEN_NEWTASK_EVENT, openNewTask);
    window.addEventListener(ISLAND_OPEN_MENU_EVENT, openMenu);
    return () => {
      window.removeEventListener(ISLAND_OPEN_SEARCH_EVENT, openSearch);
      window.removeEventListener(ISLAND_OPEN_NEWTASK_EVENT, openNewTask);
      window.removeEventListener(ISLAND_OPEN_MENU_EVENT, openMenu);
    };
  }, []);

  useEffect(() => {
    if (expandedMode === "spotify" && !spotify) dispatch({ type: "CLOSE" });
  }, [spotify, expandedMode]);

  // Auto-abre el panel AgentRelay al consultar APIs/DB reales.
  // Duración adaptativa: base 4.8s + 1.6s por nodo adicional / cadena Auth (tope 9.5s)
  // para poder leer con calma flujos encadenados y múltiples procesos simultáneos.
  useEffect(() => {
    if (!apiActivity.visible) {
      apiAutoDismissedRef.current = false;
      if (expandedMode === "api" && autoOpenedByApiRef.current) {
        autoOpenedByApiRef.current = false;
        dispatch({ type: "CLOSE" });
      }
      return;
    }

    if (expandedMode === null && !apiAutoDismissedRef.current) {
      autoOpenedByApiRef.current = true;
      dispatch({ type: "SET_MODE", mode: "api" });
    }
  }, [apiActivity.visible, expandedMode]);

  useEffect(() => {
    if (expandedMode !== "api" || !autoOpenedByApiRef.current) return;
    const distinctNodes = new Set([
      ...apiActivity.activeNodes,
      ...apiActivity.recentNodes,
    ]).size;
    const extraProcesses = Math.max(0, distinctNodes - 1);
    const authBonusMs = apiActivity.hasAuthChain ? 800 : 0;
    const adaptiveMs = Math.min(9_500, 4_800 + extraProcesses * 1_600 + authBonusMs);

    const timer = window.setTimeout(() => {
      autoOpenedByApiRef.current = false;
      apiAutoDismissedRef.current = true;
      dispatch({ type: "CLOSE" });
    }, adaptiveMs);
    return () => window.clearTimeout(timer);
  }, [
    expandedMode,
    apiActivity.pulseKey,
    apiActivity.activeNodes,
    apiActivity.recentNodes,
    apiActivity.hasAuthChain,
  ]);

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
    pathname,
    currentUser,
    tasks,
    clients,
    members,
    updateTaskStatus,
    themePreference,
    setThemePreference,
    resolvedTheme,
    cycleTheme,
    searchQuery,
    setSearchQuery,
    setNewModalOpen,
    resources,
    messages,
    metaSync,
    spotify,
    apiActivity,
    activeFlavor,
    selectedFlavorId,
    isBusy,
    toggleBusy,
    pendingMutations,
    syncNow,
    logout,
    unreadNotifications,
    unreadNotificationIds,
    incomingNotification,
    notificationActivityActive,
    dismissIncomingNotification,
    markNotificationRead,
    openNotificationsDrawer,
    openHistoryDrawer,
    nextTaskSummary,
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
    toggleMenu,
    collapseIsland,
    setMode,
    handleQuickCreate,
  };
}

export type UseIslandStateReturn = ReturnType<typeof useIslandState>;
