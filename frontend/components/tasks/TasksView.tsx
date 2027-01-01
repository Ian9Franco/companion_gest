"use client";

import { SlidingGroup } from "@/components/ui/SlidingGroup";

import React, { startTransition, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, Eye, Search, SlidersHorizontal, UserCheck, UserPlus, X } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { type TasksMode, type TasksViewState, usePersistView } from "@/lib/viewCache";
import {
  CLIENT_PALETTES,
  TASK_PRIORITIES,
  TASK_PRIORITY_META,
  TASK_STATUS_META,
  TaskItem,
  TaskPriority,
  TaskStatus,
  compareTasksByPriorityAndDate,
  normalizeTaskPriority,
} from "@/lib/types";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import { RevealStack } from "@/components/motion/RevealStack";
import { STATUS_COLUMNS, TaskColumn } from "@/components/tasks/TaskColumn";
import { TaskList } from "./TaskList";
import { TaskDetailDrawer } from "./TaskDetailDrawer";
import { TaskToPlannerButton } from "./TaskToPlannerButton";
import { ShareTaskToTeamChat } from "@/components/team/ShareTaskToTeamChat";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";
import { useWorkspacePresence, type PresencePeer } from "@/lib/supabase/useWorkspacePresence";
import {
  isTaskUnassigned,
  parseTaskAssigneeScope,
  TASK_ASSIGNEE_QUERY,
  type TaskAssigneeScope,
} from "@/lib/taskAssignees";
import { useAnchoredFloatingPanel } from "@/lib/useAnchoredFloatingPanel";
import { flashTaskCard } from "@/lib/flashHighlight";

const FINALIZED_BATCH = 20;
const FINALIZED_MONTHS = [
  "Ene", "Feb", "Mar", "Abr", "May", "Jun",
  "Jul", "Ago", "Sep", "Oct", "Nov", "Dic",
];
const TASK_MODES = [
  { id: "board", label: "Tablero" },
  { id: "list", label: "Lista" },
] as const;
const TASK_SORTS = [
  { id: "recent", label: "Más nuevas" },
  { id: "client", label: "Por cliente" },
] as const;
type TaskSort = (typeof TASK_SORTS)[number]["id"];
const MOBILE_QUERY = "(max-width: 1023px)";

function subscribeToViewport(change: () => void) {
  const media = window.matchMedia(MOBILE_QUERY);
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
}

const readMobile = () => window.matchMedia(MOBILE_QUERY).matches;
const readServerMobile = () => false;

function isTaskForDate(task: TaskItem, date: Date, dateKey: string) {
  if (task.dueDate?.slice(0, 10) === dateKey) return true;
  const daysFromStart = Math.round(
    (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) -
      Date.UTC(task.planYear, task.planMonth, task.planDay)) / 86_400_000
  );
  return task.planDay > 0 && daysFromStart >= 0 && daysFromStart < Math.max(1, task.durationDays || 1);
}

function restoreTasksClientIds(saved: TasksViewState | undefined): string[] {
  if (Array.isArray(saved?.clientIds)) {
    return saved.clientIds.filter((id) => typeof id === "string" && id.length > 0);
  }
  if (saved?.clientId && saved.clientId !== "all") return [saved.clientId];
  return [];
}

function tasksClientPickerLabel(ids: string[], nameById: Map<string, string>) {
  if (ids.length === 0) return "Todos los clientes";
  if (ids.length === 1) return nameById.get(ids[0]) ?? "1 cliente";
  const names = ids.map((id) => nameById.get(id)).filter(Boolean);
  if (names.length <= 2) return names.join(", ");
  return `${ids.length} clientes`;
}

export function TasksView() {
  const {
    tasks,
    clients,
    members,
    currentUser,
    currentUserId,
    touchRecentClient,
    searchQuery,
    updateTaskStatus,
    toggleSubtask,
    markNotificationsMatching,
    taskReads,
    markTaskRead,
    selectedFlavorId,
  } = useAppStore();
  const [unreadFirst, setUnreadFirst] = useState(false);
  // Mantiene fijas las tareas que se marcaron leídas al girarlas durante la sesión
  // para que no salten al fondo de la lista/columna mientras el usuario las mira.
  const [stickyUnreadIds, setStickyUnreadIds] = useState<Set<string>>(() => new Set());
  const [sortBy, setSortBy] = useState<TaskSort>("recent");
  const [preferredMode, setPreferredMode] = useState<TasksMode>();
  const mobile = useSyncExternalStore(subscribeToViewport, readMobile, readServerMobile);
  const mode: "board" | "list" =
    preferredMode === "list"
      ? "list"
      : preferredMode === "board"
        ? "board"
        : mobile
          ? "list"
          : "board";
  const [assigneeScope, setAssigneeScope] = useState<TaskAssigneeScope>("team");
  const [selectedClientIds, setSelectedClientIds] = useState<string[]>([]);
  const viewSnapshot = useMemo(
    () => ({
      unreadFirst,
      mode: preferredMode,
      sortBy,
      assigneeScope,
      clientIds: selectedClientIds,
    }),
    [unreadFirst, preferredMode, sortBy, assigneeScope, selectedClientIds]
  );
  usePersistView(selectedFlavorId, "tasks", viewSnapshot, (saved) => {
    if (typeof saved.tasks?.unreadFirst === "boolean") setUnreadFirst(saved.tasks.unreadFirst);
    if (saved.tasks?.sortBy === "recent" || saved.tasks?.sortBy === "client") {
      setSortBy(saved.tasks.sortBy);
    } else if (saved.tasks?.mode === "client") {
      setSortBy("client");
    }
    if (saved.tasks?.mode && saved.tasks.mode !== "client") {
      setPreferredMode(saved.tasks.mode);
    }
    const scope = saved.tasks?.assigneeScope ?? (saved.tasks?.onlyMyTasks === true ? "mine" : "team");
    setAssigneeScope(scope);
    setSelectedClientIds(restoreTasksClientIds(saved.tasks));
  });
  const searchParams = useSearchParams();
  const requestedTask = searchParams.get("task") || "";
  const requestedComment = searchParams.get("comment") || "";
  const linkedTask = requestedTask ? tasks.find((t) => t.id === requestedTask) : undefined;
  const [selection, setSelection] = useState({ request: requestedTask, id: requestedTask });
  const openTaskId = selection.request === requestedTask ? selection.id : requestedTask;
  const setOpenTaskId = useCallback((id: string) => {
    setSelection({ request: requestedTask, id });
  }, [requestedTask]);
  const [boardSelection, setBoardSelection] = useState<{ request: string; status: TaskStatus }>();
  const [onlyToday, setOnlyToday] = useState(false);
  const [finalizedLimit, setFinalizedLimit] = useState(FINALIZED_BATCH);
  const [finalizedPeriod, setFinalizedPeriod] = useState<string>("all");
  const [restoredNotice, setRestoredNotice] = useState("");
  const finalizedList = useRef<HTMLDivElement>(null);
  const finalizedEnd = useRef<HTMLButtonElement>(null);
  const [typeFilter, setTypeFilter] = useState<"all" | "task" | "publication">(clients.length ? "task" : "all");
  const [priorityFilter, setPriorityFilter] = useState<"all" | TaskPriority>("all");
  const [pendingOnly, setPendingOnly] = useState(false);
  const [clientDropdownOpen, setClientDropdownOpen] = useState(false);
  const [clientSearch, setClientSearch] = useState("");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const clientDropdownRef = useRef<HTMLDivElement>(null);
  const clientPickerTriggerRef = useRef<HTMLButtonElement>(null);
  const clientPickerPanelRef = useRef<HTMLDivElement>(null);
  const { style: clientPickerPanelStyle, sync: syncClientPickerPanel } = useAnchoredFloatingPanel({
    open: clientDropdownOpen,
    anchorRef: clientPickerTriggerRef,
    width: 288,
    gap: 6,
  });

  const activeClients = useMemo(
    () => clients.filter((client) => !client.archivedAt),
    [clients]
  );
  const activeClientIdSet = useMemo(() => new Set(activeClients.map((c) => c.id)), [activeClients]);
  const selectedClientIdSet = useMemo(() => new Set(selectedClientIds), [selectedClientIds]);
  const isAllTasksClients = selectedClientIds.length === 0;
  const soleSelectedClient =
    selectedClientIds.length === 1
      ? activeClients.find((c) => c.id === selectedClientIds[0])
      : undefined;
  const clientNameById = useMemo(
    () => new Map(activeClients.map((c) => [c.id, c.name])),
    [activeClients]
  );
  const pickerButtonLabel = tasksClientPickerLabel(selectedClientIds, clientNameById);
  const matchingTaskClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return activeClients;
    return activeClients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.industryCategory.toLowerCase().includes(q)
    );
  }, [activeClients, clientSearch]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setSelectedClientIds((prev) => {
        const pruned = prev.filter((id) => activeClientIdSet.has(id));
        return pruned.length === prev.length ? prev : pruned;
      });
    }, 0);
    return () => window.clearTimeout(t);
  }, [activeClientIdSet]);

  useEffect(() => {
    if (sortBy !== "client" || !clientDropdownOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (clientDropdownRef.current?.contains(target)) return;
      if (clientPickerPanelRef.current?.contains(target)) return;
      setClientDropdownOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setClientDropdownOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [mode, clientDropdownOpen]);

  useEffect(() => {
    if (sortBy !== "client") {
      const t = window.setTimeout(() => {
        setClientDropdownOpen(false);
        setClientSearch("");
      }, 0);
      return () => window.clearTimeout(t);
    }
  }, [sortBy]);

  useEffect(() => {
    const fromUrl = parseTaskAssigneeScope(searchParams.get(TASK_ASSIGNEE_QUERY));
    const allDates = searchParams.get("allDates") === "1";
    const typeParam = searchParams.get("type");
    const pendingParam = searchParams.get("pendingOnly") === "1";
    if (!fromUrl && !allDates && !typeParam && !pendingParam) return;

    const t = window.setTimeout(() => {
      if (fromUrl) {
        setAssigneeScope(fromUrl);
        if (fromUrl === "unassigned") {
          setOnlyToday(false);
          setPreferredMode((current) => current ?? "list");
        }
      }
      if (allDates) setOnlyToday(false);
      if (typeParam === "all" || typeParam === "task" || typeParam === "publication") {
        setTypeFilter(typeParam);
      }
      if (pendingParam) {
        setPendingOnly(true);
      }
    }, 0);
    return () => window.clearTimeout(t);
  }, [searchParams]);

  useEffect(() => {
    if (!openTaskId) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if ((target as Element)?.closest?.('[role="dialog"], [data-task-drawer="true"]')) return;
      const card = document.getElementById(`task-${openTaskId}`);
      if (card && !card.contains(target)) {
        setOpenTaskId("");
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenTaskId("");
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openTaskId, setOpenTaskId]);

  const archivedClientIds = useMemo(
    () => new Set(clients.filter((client) => client.archivedAt).map((client) => client.id)),
    [clients]
  );

  const today = new Date();
  const localDateKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const filtered = useMemo(() => {
    const [year, month, day] = localDateKey.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    const q = searchQuery.trim().toLowerCase();
    const base = tasks.filter((task) => {
      if (task.clientId && archivedClientIds.has(task.clientId)) return false;
      if (task.id === requestedTask) return true;
      const itemKind = task.itemType === "task" ? "task" : "publication";
      const matchAssignee =
        assigneeScope === "team"
          ? true
          : assigneeScope === "unassigned"
            ? isTaskUnassigned(task.assigneeIds)
            : Boolean(currentUserId && task.assigneeIds.includes(currentUserId));
      const matchClient =
        sortBy !== "client" ||
        selectedClientIdSet.size === 0 ||
        !task.clientId ||
        selectedClientIdSet.has(task.clientId);
      return (typeFilter === "all" || itemKind === typeFilter)
        && (priorityFilter === "all" || normalizeTaskPriority(task.priority) === priorityFilter)
        && (!pendingOnly ||
          (task.status !== "completada" &&
            task.status !== "descartada" &&
            task.status !== "finalizada"))
        && matchClient
        && matchAssignee
        && (!onlyToday || isTaskForDate(task, date, localDateKey))
        && (!q || task.title.toLowerCase().includes(q));
    });
    const clientNameById = new Map(clients.map((client) => [client.id, client.name]));
    const compareBySort = (a: TaskItem, b: TaskItem) => {
      if (sortBy === "client") {
        const nameA = clientNameById.get(a.clientId) ?? "Tareas internas";
        const nameB = clientNameById.get(b.clientId) ?? "Tareas internas";
        const cmp = nameA.localeCompare(nameB, "es");
        if (cmp !== 0) return cmp;
      }
      const dateA = a.createdAt || a.dueDate || "";
      const dateB = b.createdAt || b.dueDate || "";
      if (dateA !== dateB) return dateB.localeCompare(dateA);
      return compareTasksByPriorityAndDate(a, b);
    };
    const sorted = [...base].sort(compareBySort);
    if (!unreadFirst || !currentUserId) return sorted;
    const isEffectivelyUnread = (task: TaskItem) =>
      Number(
        !(taskReads[task.id] ?? []).includes(currentUserId) ||
          stickyUnreadIds.has(task.id) ||
          task.id === openTaskId,
      );
    return sorted.sort((a, b) => {
      const diff = isEffectivelyUnread(b) - isEffectivelyUnread(a);
      return diff !== 0 ? diff : compareBySort(a, b);
    });
  }, [tasks, clients, sortBy, selectedClientIdSet, assigneeScope, onlyToday, currentUserId, searchQuery,
    archivedClientIds, unreadFirst, taskReads, stickyUnreadIds, openTaskId, typeFilter, priorityFilter, pendingOnly, localDateKey, requestedTask]);

  const { columns, finalized } = useMemo(() => {
    const grouped = Object.fromEntries(
      STATUS_COLUMNS.map((status) => [status, [] as TaskItem[]])
    ) as Record<TaskStatus, TaskItem[]>;
    const done: TaskItem[] = [];
    for (const task of filtered) {
      if (task.status === "finalizada") {
        if (task.id === requestedTask) done.unshift(task);
        else done.push(task);
      }
      else if (grouped[task.status]) grouped[task.status].push(task);
    }
    return { columns: grouped, finalized: done };
  }, [filtered, requestedTask]);

  const occupiedStatuses = STATUS_COLUMNS.filter((status) => columns[status].length > 0);
  const boardStatuses = finalized.length ? [...occupiedStatuses, "finalizada" as const] : occupiedStatuses;
  const requestedStatus = filtered.find((task) => task.id === requestedTask)?.status;
  const selectedStatus = boardSelection?.request === requestedTask ? boardSelection.status : requestedStatus;
  const mobileStatus = selectedStatus && boardStatuses.includes(selectedStatus) ? selectedStatus : boardStatuses[0];
  const liveTasks = useMemo(() => filtered.filter((task) => task.status !== "finalizada"), [filtered]);
  const finalizedPeriods = useMemo(() => {
    const counts = new Map<string, { year: number; month: number; count: number }>();
    for (const task of finalized) {
      const key = `${task.planYear}-${task.planMonth}`;
      const existing = counts.get(key);
      if (existing) existing.count += 1;
      else counts.set(key, { year: task.planYear, month: task.planMonth, count: 1 });
    }
    return [...counts.entries()]
      .map(([key, info]) => ({ key, ...info }))
      .sort((a, b) => (b.year !== a.year ? b.year - a.year : b.month - a.month));
  }, [finalized]);

  const focusedTaskRef = useRef("");
  const visibleFinalized = useMemo(() => {
    if (finalizedPeriod === "all") return finalized;
    return finalized.filter(
      (task) => task.id === requestedTask || `${task.planYear}-${task.planMonth}` === finalizedPeriod
    );
  }, [finalized, finalizedPeriod, requestedTask]);

  useEffect(() => {
    if (!requestedTask) {
      focusedTaskRef.current = "";
      return;
    }
    markNotificationsMatching(`task=${requestedTask}`);
    if (!linkedTask || focusedTaskRef.current === requestedTask) return;

    let cancelled = false;
    let attempts = 0;
    let timer = 0;

    const tryFocus = () => {
      if (cancelled) return;
      if (flashTaskCard(requestedTask)) {
        focusedTaskRef.current = requestedTask;
        return;
      }
      attempts += 1;
      if (attempts < 15) {
        timer = window.setTimeout(tryFocus, 70);
      }
    };

    // Esperar un tick tras restaurar la última vista (tablero, lista o por cliente)
    timer = window.setTimeout(tryFocus, 90);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // markNotificationsMatching is recreated every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedTask, linkedTask?.id, linkedTask?.status, mode, mobileStatus]);

  const showFinalized = finalized.length > 0 &&
    (mode !== "board" || !mobile || mobileStatus === "finalizada");
  const hasMoreFinalized = showFinalized && visibleFinalized.length > finalizedLimit;
  useEffect(() => {
    const button = finalizedEnd.current;
    if (!hasMoreFinalized || !button || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      startTransition(() => setFinalizedLimit((limit) => limit + FINALIZED_BATCH));
    }, { root: mobile ? null : finalizedList.current, rootMargin: "80px" });
    observer.observe(button);
    return () => observer.disconnect();
  }, [hasMoreFinalized, finalizedLimit, mode, mobile]);

  function changeFilter(change: () => void) {
    startTransition(() => {
      change();
      setFinalizedLimit(FINALIZED_BATCH);
    });
  }

  const toggleTasksClient = useCallback(
    (clientId: string) => {
      changeFilter(() => {
        setSelectedClientIds((prev) => {
          if (prev.includes(clientId)) return prev.filter((id) => id !== clientId);
          touchRecentClient(clientId);
          return [...prev, clientId];
        });
      });
    },
    [touchRecentClient]
  );

  const clientById = useMemo(() => new Map(clients.map((client) => [client.id, client])), [clients]);
  const memberById = useMemo(() => new Map(members.map((member) => [member.id, member])), [members]);

  const onToggleOpen = useCallback(
    (taskId: string) => {
      if (openTaskId === taskId) {
        setOpenTaskId("");
      } else {
        setOpenTaskId(taskId);
        if (currentUserId && !(taskReads[taskId] ?? []).includes(currentUserId)) {
          setStickyUnreadIds((prev) => {
            if (prev.has(taskId)) return prev;
            const next = new Set(prev);
            next.add(taskId);
            return next;
          });
        }
        markTaskRead(taskId);
      }
    },
    [openTaskId, currentUserId, taskReads, markTaskRead, setOpenTaskId]
  );
  const onStatus = useCallback(
    (taskId: string, status: TaskStatus) => updateTaskStatus(taskId, status),
    [updateTaskStatus]
  );
  const onToggleSubtask = useCallback(
    (taskId: string, subtaskId: string) => toggleSubtask(taskId, subtaskId),
    [toggleSubtask]
  );

  // Presencia compartida con el Planificador (1 solo canal WebSocket, 0 queries a Postgres)
  const presencePeers = useWorkspacePresence({
    flavorId: selectedFlavorId,
    room: "planner",
    currentUser,
    state: {
      clientId: selectedClientIds.length === 1 ? selectedClientIds[0] : "all",
      taskId: openTaskId || null,
      editing: Boolean(openTaskId),
    },
  });

  const taskEditors = useMemo(() => {
    const map: Record<string, PresencePeer> = {};
    for (const peer of presencePeers) {
      if (peer.taskId && !map[peer.taskId]) {
        map[peer.taskId] = peer;
      }
    }
    return map;
  }, [presencePeers]);

  const activeMobileFilterCount =
    Number(sortBy !== "recent") +
    Number(onlyToday) +
    Number(typeFilter !== "task") +
    Number(priorityFilter !== "all") +
    Number(pendingOnly) +
    Number(unreadFirst) +
    Number(selectedClientIds.length > 0);

  const resetMobileFilters = () => {
    changeFilter(() => {
      setSortBy("recent");
      setOnlyToday(false);
      setTypeFilter("task");
      setPriorityFilter("all");
      setPendingOnly(false);
      setUnreadFirst(false);
      setSelectedClientIds([]);
    });
  };

  return (
    <RevealStack
      className="flex w-full min-w-0 flex-col gap-2 lg:min-h-0 lg:flex-1 lg:gap-4"
      itemClassName={(index) =>
        index === 1 ? "flex min-w-0 flex-col lg:min-h-0 lg:flex-1" : "shrink-0"
      }
    >
      <div className="space-y-2">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <h1 className="font-editorial text-xl md:text-3xl font-bold text-[#141413] truncate">
              Tareas & Publicaciones
            </h1>
            {presencePeers.length > 0 && (
              <span
                title={`Activos en Tareas / Planificador: ${presencePeers.map((p) => p.name).join(", ")}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span className="flex -space-x-1.5">
                  {presencePeers.slice(0, 4).map((peer) => (
                    <ProfileAvatar
                      key={peer.userId}
                      icon={peer.icon}
                      color={peer.color}
                      avatarUrl={peer.avatarUrl}
                      size="xs"
                    />
                  ))}
                </span>
                <span className="hidden sm:inline">
                  {presencePeers.length === 1 ? presencePeers[0].name : `${presencePeers.length} viendo`}
                </span>
              </span>
            )}
          </div>

          {/* Desktop: orden + vista (intacto). Mobile: solo vista + botón Filtros */}
          <div className="flex shrink-0 items-center gap-1.5 lg:gap-2">
            <SlidingGroup role="group" aria-label="Orden de tareas"
              className="hidden lg:inline-grid grid-cols-2 rounded-xl border border-[#E6E2D8] bg-white p-1">
              {TASK_SORTS.map((option) => (
                <button key={option.id} type="button" aria-pressed={sortBy === option.id}
                  onClick={() => changeFilter(() => setSortBy(option.id))}
                  className="ui-option min-h-8 rounded-lg px-2.5 text-xs font-bold cursor-pointer">
                  {option.label}
                </button>
              ))}
            </SlidingGroup>
            <SlidingGroup data-tour="views" role="group" aria-label="Vista de tareas"
              className="inline-grid grid-cols-2 rounded-xl border border-[#E6E2D8] bg-white p-1">
              {TASK_MODES.map((option) => (
                <button key={option.id} type="button" aria-pressed={mode === option.id}
                  onClick={() => changeFilter(() => setPreferredMode(option.id))}
                  className="ui-option min-h-8 rounded-lg px-2.5 text-xs font-bold cursor-pointer">
                  {option.label}
                </button>
              ))}
            </SlidingGroup>
            <button
              type="button"
              aria-expanded={mobileFiltersOpen}
              onClick={() => setMobileFiltersOpen((v) => !v)}
              className={`lg:hidden inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                mobileFiltersOpen || activeMobileFilterCount > 0
                  ? "ui-accent border-transparent"
                  : "bg-white border-[#E6E2D8] text-[#141413]"
              }`}
            >
              {mobileFiltersOpen ? (
                <X className="w-3.5 h-3.5" />
              ) : (
                <SlidersHorizontal className="w-3.5 h-3.5" />
              )}
              <span>Filtros</span>
              {activeMobileFilterCount > 0 && (
                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-black/20 px-1 text-[10px] font-extrabold tabular-nums">
                  {activeMobileFilterCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Mobile: tira compacta de 1 línea con el filtro más usado */}
        <SlidingGroup data-tour="assignee" className="grid grid-cols-3 rounded-xl bg-white border border-[#E6E2D8] p-1 lg:hidden">
          <button
            type="button"
            aria-pressed={assigneeScope === "team"}
            onClick={() => changeFilter(() => setAssigneeScope("team"))}
            className="ui-option inline-flex min-h-8 items-center justify-center gap-1 rounded-lg px-2 py-1 text-xs font-bold cursor-pointer"
          >
            <span className="relative z-10 truncate">Equipo</span>
          </button>
          <button
            type="button"
            aria-pressed={assigneeScope === "mine"}
            onClick={() => changeFilter(() => setAssigneeScope("mine"))}
            className="ui-option inline-flex min-h-8 items-center justify-center gap-1 rounded-lg px-2 py-1 text-xs font-bold cursor-pointer"
          >
            <UserCheck className="relative z-10 w-3 h-3 shrink-0" />
            <span className="relative z-10 truncate">Mis tareas</span>
          </button>
          <button
            type="button"
            aria-pressed={assigneeScope === "unassigned"}
            onClick={() =>
              changeFilter(() => {
                setAssigneeScope("unassigned");
                setOnlyToday(false);
              })
            }
            className="ui-option inline-flex min-h-8 items-center justify-center gap-1 rounded-lg px-2 py-1 text-xs font-bold cursor-pointer"
          >
            <UserPlus className="relative z-10 w-3 h-3 shrink-0" />
            <span className="relative z-10 truncate">Sin asignar</span>
          </button>
        </SlidingGroup>

        {/* Desktop: siempre visible. Mobile: solo al desplegar el botón "Filtros" */}
        <div
          className={`${
            mobileFiltersOpen
              ? "flex max-lg:rounded-2xl max-lg:border max-lg:border-[var(--border-subtle)] max-lg:bg-[var(--bg-surface)] max-lg:p-2.5"
              : "hidden"
          } lg:flex w-full min-w-0 flex-wrap items-center gap-1.5 lg:gap-2`}
        >
          <div className="flex w-full items-center justify-between gap-2 pb-1 lg:hidden">
            <SlidingGroup role="group" aria-label="Orden de tareas móvil"
              className="grid flex-1 grid-cols-2 rounded-xl border border-[#E6E2D8] bg-white p-1">
              {TASK_SORTS.map((option) => (
                <button key={option.id} type="button" aria-pressed={sortBy === option.id}
                  onClick={() => changeFilter(() => setSortBy(option.id))}
                  className="ui-option min-h-8 rounded-lg px-2.5 text-xs font-bold cursor-pointer">
                  {option.label}
                </button>
              ))}
            </SlidingGroup>
            {activeMobileFilterCount > 0 && (
              <button
                type="button"
                onClick={resetMobileFilters}
                className="shrink-0 rounded-xl border border-[var(--border-subtle)] px-2.5 py-2 text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Limpiar
              </button>
            )}
          </div>
          <SlidingGroup className="inline-flex min-h-10 items-center rounded-xl border border-[#E6E2D8] bg-white p-1" aria-label="Fecha">
            {[true, false].map((todayOnly) => (
              <button
                key={String(todayOnly)}
                type="button"
                aria-pressed={onlyToday === todayOnly}
                onClick={() => changeFilter(() => setOnlyToday(todayOnly))}
                className="ui-option rounded-lg px-2.5 py-1.5 text-xs font-bold cursor-pointer"
              >
                {todayOnly ? "Hoy" : "Todas las fechas"}
              </button>
            ))}
          </SlidingGroup>
          <SlidingGroup className="inline-flex min-h-10 items-center rounded-xl bg-white border border-[#E6E2D8] p-1">
            {(
              [
                { id: "task", label: "Tareas internas" },
                { id: "publication", label: "Planificaciones" },
                { id: "all", label: "Todas" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => changeFilter(() => setTypeFilter(opt.id))}
                aria-pressed={typeFilter === opt.id}
                className="ui-option rounded-lg px-2.5 py-1.5 text-xs font-bold cursor-pointer"
              >
                <span className="relative z-10">{opt.label}</span>
              </button>
            ))}
          </SlidingGroup>

          <SlidingGroup className="inline-flex min-h-10 items-center rounded-xl bg-white border border-[#E6E2D8] p-1" aria-label="Prioridad">
            <button
              type="button"
              onClick={() => changeFilter(() => setPriorityFilter("all"))}
              aria-pressed={priorityFilter === "all"}
              className="ui-option rounded-lg px-2.5 py-1.5 text-xs font-bold cursor-pointer"
            >
              <span className="relative z-10">Prioridad</span>
            </button>
            {TASK_PRIORITIES.map((p) => {
              const meta = TASK_PRIORITY_META[p];
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => changeFilter(() => setPriorityFilter(p))}
                  aria-pressed={priorityFilter === p}
                  className="ui-option inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold cursor-pointer"
                >
                  <span
                    className="relative z-10 w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: meta.dot }}
                  />
                  <span className="relative z-10">{meta.label}</span>
                </button>
              );
            })}
          </SlidingGroup>

          <motion.button
            type="button"
            aria-pressed={pendingOnly}
            onClick={() => changeFilter(() => setPendingOnly((v) => !v))}
            title="Ocultar completadas, descartadas y finalizadas"
            className="ui-option inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs font-bold cursor-pointer"
          >
            <span className="relative z-10 w-2 h-2 rounded-full bg-[#F59E0B]" />
            <span className="relative z-10">Solo pendientes</span>
          </motion.button>

          <motion.button
            type="button"
            aria-pressed={unreadFirst}
            onClick={() =>
              changeFilter(() => {
                setStickyUnreadIds(new Set());
                setUnreadFirst((value) => !value);
              })
            }
            className="ui-option inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs font-bold cursor-pointer"
          >
            <Eye className="relative z-10 w-3.5 h-3.5" />
            <span className="relative z-10 sm:hidden">No leídos</span>
            <span className="relative z-10 hidden sm:inline">No leídos primero</span>
          </motion.button>

          <SlidingGroup data-tour="assignee" className="hidden lg:inline-flex min-h-10 flex-wrap items-center rounded-xl bg-white border border-[#E6E2D8] p-1">
            <button
              type="button"
              aria-pressed={assigneeScope === "team"}
              onClick={() => changeFilter(() => setAssigneeScope("team"))}
              className="ui-option inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold cursor-pointer"
            >
              <span className="relative z-10 sm:hidden">Equipo</span>
              <span className="relative z-10 hidden sm:inline">Todo el equipo</span>
            </button>
            <button
              type="button"
              aria-pressed={assigneeScope === "mine"}
              onClick={() => changeFilter(() => setAssigneeScope("mine"))}
              className="ui-option inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold cursor-pointer"
            >
              <UserCheck className="relative z-10 w-3 h-3" />
              <span className="relative z-10">Mis tareas</span>
            </button>
            <button
              type="button"
              aria-pressed={assigneeScope === "unassigned"}
              onClick={() =>
                changeFilter(() => {
                  setAssigneeScope("unassigned");
                  setOnlyToday(false);
                })
              }
              className="ui-option inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold cursor-pointer"
            >
              <UserPlus className="relative z-10 w-3 h-3" />
              <span className="relative z-10">Sin asignar</span>
            </button>
          </SlidingGroup>

          {sortBy === "client" && (
            <div ref={clientDropdownRef} className="relative min-w-0 w-full sm:w-auto">
              <button
                ref={clientPickerTriggerRef}
                type="button"
                aria-expanded={clientDropdownOpen}
                aria-haspopup="listbox"
                onClick={() => {
                  setClientDropdownOpen((open) => {
                    const next = !open;
                    if (next) queueMicrotask(() => syncClientPickerPanel());
                    return next;
                  });
                }}
                className="inline-flex min-h-10 w-full min-w-0 items-center gap-1.5 rounded-xl border border-[#E6E2D8] bg-white px-2 py-2 text-xs font-bold shadow-2xs cursor-pointer sm:w-auto sm:max-w-xs sm:gap-2.5 sm:px-3.5 hover:border-[#141413]"
              >
                <span
                  className="h-3 w-3 shrink-0 rounded-sm"
                  style={{
                    backgroundColor: isAllTasksClients
                      ? "#141413"
                      : soleSelectedClient
                        ? CLIENT_PALETTES[soleSelectedClient.palette].bg
                        : "#5C5A55",
                  }}
                />
                <span className="min-w-0 flex-1 truncate text-left sm:flex-none">
                  {pickerButtonLabel}
                </span>
                {!isAllTasksClients && soleSelectedClient && (
                  <span className="hidden text-[10px] font-semibold text-[#9A968E] lg:inline">
                    ({soleSelectedClient.industryCategory})
                  </span>
                )}
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#5C5A55]" />
              </button>
              {typeof document !== "undefined" &&
                createPortal(
                  <AnimatePresence>
                    {clientDropdownOpen && (
                      <motion.div
                        ref={clientPickerPanelRef}
                        style={clientPickerPanelStyle}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 4 }}
                        transition={MOTION_SPRINGS.snappy}
                        role="listbox"
                        aria-label="Filtrar por cliente"
                        aria-multiselectable
                        className="glass-dropdown-surface space-y-2 rounded-2xl border border-[#E6E2D8] bg-white p-2.5 shadow-[var(--shadow-float)]"
                      >
                        <div className="flex items-center gap-2 rounded-xl border border-[#E6E2D8] bg-[var(--bg-canvas)] px-2.5 py-1.5">
                          <Search className="h-3.5 w-3.5 text-[#9A968E]" />
                          <input
                            type="search"
                            autoFocus
                            value={clientSearch}
                            onChange={(e) => setClientSearch(e.target.value)}
                            placeholder="Buscar cliente o rubro..."
                            className="w-full bg-transparent text-xs focus:outline-none"
                          />
                        </div>
                        <div className="max-h-56 space-y-1 overflow-y-auto overscroll-contain">
                          <button
                            type="button"
                            role="option"
                            aria-selected={isAllTasksClients}
                            onClick={() => changeFilter(() => setSelectedClientIds([]))}
                            className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-bold ${
                              isAllTasksClients
                                ? "bg-[#141413] text-white"
                                : "text-[#141413] hover:bg-[var(--bg-canvas)]"
                            }`}
                          >
                            <span>Todos los clientes</span>
                            <span className="text-[10px] opacity-65">{activeClients.length}</span>
                          </button>
                          {matchingTaskClients.map((c) => {
                            const pal = CLIENT_PALETTES[c.palette];
                            const selected = selectedClientIdSet.has(c.id);
                            return (
                              <button
                                key={c.id}
                                type="button"
                                role="option"
                                aria-selected={selected}
                                onClick={() => toggleTasksClient(c.id)}
                                className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-bold ${
                                  selected
                                    ? "bg-[#141413] text-white"
                                    : "text-[#141413] hover:bg-[var(--bg-canvas)]"
                                }`}
                              >
                                <span className="flex min-w-0 items-center gap-2 truncate">
                                  <span
                                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                      selected ? "border-white/40 bg-white/15" : "border-[#D8D4CB] bg-white"
                                    }`}
                                  >
                                    {selected && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                                  </span>
                                  <span
                                    className="h-2.5 w-2.5 shrink-0 rounded-sm"
                                    style={{ backgroundColor: pal.bg }}
                                  />
                                  <span className="truncate">{c.name}</span>
                                </span>
                                <span className="shrink-0 text-[10px] opacity-65">{c.industryCategory}</span>
                              </button>
                            );
                          })}
                          {matchingTaskClients.length === 0 && (
                            <p className="px-2 py-3 text-center text-[11px] text-[#9A968E]">
                              Sin coincidencias
                            </p>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>,
                  document.body
                )}
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2 lg:min-h-0 lg:flex-1">
      {filtered.length === 0 && (
        <p className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-sm text-[var(--text-secondary)]">
          No hay tareas con estos filtros.
        </p>
      )}
      {mode === "board" && mobile && boardStatuses.length > 0 && (
        <select aria-label="Estado del tablero" value={mobileStatus}
          onChange={(event) => setBoardSelection({ request: requestedTask, status: event.target.value as TaskStatus })}
          className="min-h-10 w-full shrink-0 rounded-xl border border-[#E6E2D8] bg-white px-2.5 text-xs font-bold">
          {boardStatuses.map((status) => (
            <option key={status} value={status}>{TASK_STATUS_META[status].label} ({status === "finalizada" ? finalized.length : columns[status].length})</option>
          ))}
        </select>
      )}

      {mode === "list" && liveTasks.length > 0 && (
        <TaskList key={`${mode}:${sortBy}:${assigneeScope}:${onlyToday}:${typeFilter}:${priorityFilter}:${selectedClientIds.join(",")}:${searchQuery}:${unreadFirst}`}
          tasks={liveTasks} groupByClient={sortBy === "client"} clientById={clientById} memberById={memberById}
          currentUserId={currentUserId} taskReads={taskReads} openTaskId={openTaskId} requestedTask={requestedTask}
          requestedComment={requestedComment} taskEditors={taskEditors} onToggleOpen={onToggleOpen} onStatus={onStatus} onToggleSubtask={onToggleSubtask} />
      )}

      {mode === "board" && occupiedStatuses.length > 0 && (!mobile || (mobileStatus && mobileStatus !== "finalizada")) && (
      <motion.div
        variants={{ hidden: {}, visible: { transition: { staggerChildren: 0.07 } } }}
        initial="hidden"
        animate="visible"
        className="flex w-full min-w-0 gap-3 lg:min-h-0 lg:flex-1 lg:overflow-x-auto lg:overflow-y-hidden lg:overscroll-x-contain lg:snap-x lg:snap-proximity"
      >
        {occupiedStatuses.filter((status) => !mobile || status === mobileStatus).map((statusKey) => (
          <TaskColumn
            key={statusKey}
            statusKey={statusKey}
            tasks={columns[statusKey]}
            clientById={clientById}
            memberById={memberById}
            currentUserId={currentUserId}
            taskReads={taskReads}
            openTaskId={openTaskId}
            highlightTaskId={requestedTask}
            highlightComment={requestedComment}
            taskEditors={taskEditors}
            naturalScroll={mobile}
            onToggleOpen={onToggleOpen}
            onStatus={onStatus}
            onToggleSubtask={onToggleSubtask}
          />
        ))}
      </motion.div>
      )}

      {showFinalized && (
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...MOTION_SPRINGS.gentle, delay: 0.12 }}
          className={`flex flex-col overflow-hidden rounded-2xl border border-[#E6E2D8] bg-white lg:min-h-0 ${liveTasks.length === 0 ? "lg:flex-1" : "lg:max-h-40 lg:shrink-0"}`}
        >
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 pt-3 pb-2">
            <h2 className="text-sm font-bold text-[#141413]">
              Archivadas / Finalizadas ({visibleFinalized.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {restoredNotice && (
                <span className="text-[11px] font-semibold text-[#14532D]">
                  {restoredNotice}
                </span>
              )}
              {finalizedPeriods.length > 1 && (
                <select
                  aria-label="Filtrar finalizadas por mes"
                  value={finalizedPeriod}
                  onChange={(e) => {
                    setFinalizedPeriod(e.target.value);
                    setFinalizedLimit(FINALIZED_BATCH);
                  }}
                  className="rounded-lg border border-[#E6E2D8] bg-[#FAF8F3] px-2 py-1 text-[11px] font-bold"
                >
                  <option value="all">Todos los meses ({finalized.length})</option>
                  {finalizedPeriods.map((p) => (
                    <option key={p.key} value={p.key}>
                      {FINALIZED_MONTHS[p.month]} {p.year} ({p.count})
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
          <div ref={finalizedList} tabIndex={0} aria-label="Tareas finalizadas" className="space-y-2 px-4 pb-3 lg:min-h-0 lg:overflow-y-auto lg:overscroll-y-contain">
            {visibleFinalized.slice(0, finalizedLimit).map((task) => (
              <div
                id={`task-${task.id}`}
                key={task.id}
                className="flex items-center justify-between gap-3 rounded-2xl bg-[#FAF8F3] px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#141413] truncate">{task.title}</p>
                  <p className="text-[11px] text-[#5C5A55] truncate">
                    {clientById.get(task.clientId)?.name ?? "Sin cliente"} ·{" "}
                    {String(task.planDay).padStart(2, "0")}/{FINALIZED_MONTHS[task.planMonth]} {task.planYear}
                  </p>
                </div>
                <button
                  type="button"
                  title="Restaura únicamente esta tarea a En progreso"
                  onClick={() => {
                    updateTaskStatus(task.id, "en_progreso");
                    setRestoredNotice(`Restaurada: "${task.title}"`);
                    window.setTimeout(() => setRestoredNotice(""), 3000);
                  }}
                  className="shrink-0 rounded-full bg-[#141413] text-white px-3 py-1.5 text-[11px] font-bold cursor-pointer hover:opacity-90 transition-opacity"
                >
                  Restaurar
                </button>
              </div>
            ))}
            {hasMoreFinalized && (
              <button
                ref={finalizedEnd}
                type="button"
                onClick={() => setFinalizedLimit((limit) => limit + FINALIZED_BATCH)}
                className="w-full rounded-lg px-3 py-2 text-xs font-bold text-[#141413] hover:bg-[var(--ui-hover)]"
              >
                Cargar más finalizadas ({visibleFinalized.length - finalizedLimit})
              </button>
            )}
          </div>
        </motion.section>
      )}
      </div>

      <TaskDetailDrawer
        task={openTaskId ? (tasks.find((t) => t.id === openTaskId) ?? null) : null}
        open={Boolean(openTaskId)}
        onClose={() => setOpenTaskId("")}
        extraActions={
          openTaskId ? (() => {
            const active = tasks.find((t) => t.id === openTaskId);
            if (!active) return null;
            return (
              <div className="space-y-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Acciones rápidas
                </p>
                <TaskToPlannerButton task={active} />
                <ShareTaskToTeamChat
                  task={active}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer transition-colors"
                />
              </div>
            );
          })() : null
        }
      />
    </RevealStack>
  );
}
