"use client";

import React, { startTransition, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { Eye, UserCheck, UserPlus } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { type TasksMode, usePersistView } from "@/lib/viewCache";
import { TASK_STATUS_META, TaskItem, TaskStatus } from "@/lib/types";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import { RevealStack } from "@/components/motion/RevealStack";
import { STATUS_COLUMNS, TaskColumn } from "@/components/tasks/TaskColumn";
import { TaskList } from "./TaskList";
import {
  isTaskUnassigned,
  parseTaskAssigneeScope,
  TASK_ASSIGNEE_QUERY,
  type TaskAssigneeScope,
} from "@/lib/taskAssignees";

const FINALIZED_BATCH = 20;
const TASK_MODES = [
  { id: "board", label: "Tablero" },
  { id: "list", label: "Lista" },
  { id: "client", label: "Por cliente" },
] as const;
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

export function TasksView() {
  const {
    tasks,
    clients,
    members,
    currentUserId,
    activeClientFilter,
    searchQuery,
    updateTaskStatus,
    toggleSubtask,
    markNotificationsMatching,
    taskReads,
    markTaskRead,
    selectedFlavorId,
  } = useAppStore();
  const [unreadFirst, setUnreadFirst] = useState(false);
  const [preferredMode, setPreferredMode] = useState<TasksMode>();
  const mobile = useSyncExternalStore(subscribeToViewport, readMobile, readServerMobile);
  const mode = preferredMode ?? (mobile ? "list" : "board");
  const [assigneeScope, setAssigneeScope] = useState<TaskAssigneeScope>("mine");
  const viewSnapshot = useMemo(
    () => ({ unreadFirst, mode: preferredMode, assigneeScope }),
    [unreadFirst, preferredMode, assigneeScope]
  );
  usePersistView(selectedFlavorId, "tasks", viewSnapshot, (saved) => {
    if (typeof saved.tasks?.unreadFirst === "boolean") setUnreadFirst(saved.tasks.unreadFirst);
    setPreferredMode(TASK_MODES.find(({ id }) => id === saved.tasks?.mode)?.id);
    const scope = saved.tasks?.assigneeScope ?? (saved.tasks?.onlyMyTasks === false ? "team" : "mine");
    setAssigneeScope(scope);
  });
  const searchParams = useSearchParams();
  const requestedTask = searchParams.get("task") || "";
  const requestedComment = searchParams.get("comment") || "";
  const [selection, setSelection] = useState({ request: requestedTask, id: requestedTask });
  const openTaskId = selection.request === requestedTask ? selection.id : requestedTask;
  const setOpenTaskId = useCallback((id: string) => {
    setSelection({ request: requestedTask, id });
  }, [requestedTask]);
  const [boardSelection, setBoardSelection] = useState<{ request: string; status: TaskStatus }>();
  const [onlyToday, setOnlyToday] = useState(true);
  const [finalizedLimit, setFinalizedLimit] = useState(FINALIZED_BATCH);
  const finalizedList = useRef<HTMLDivElement>(null);
  const finalizedEnd = useRef<HTMLButtonElement>(null);
  const [typeFilter, setTypeFilter] = useState<"all" | "task" | "publication">("all");

  useEffect(() => {
    const fromUrl = parseTaskAssigneeScope(searchParams.get(TASK_ASSIGNEE_QUERY));
    if (!fromUrl) return;
    setAssigneeScope(fromUrl);
    if (fromUrl === "unassigned") {
      setOnlyToday(false);
      setPreferredMode((current) => current ?? "list");
    }
  }, [searchParams]);

  useEffect(() => {
    if (!openTaskId) return;
    const onPointerDown = (e: MouseEvent) => {
      const card = document.getElementById(`task-${openTaskId}`);
      if (card && !card.contains(e.target as Node)) {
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

  useEffect(() => {
    if (!requestedTask) return;
    markNotificationsMatching(`task=${requestedTask}`);
    const timer = window.setTimeout(() => {
      const element = document.getElementById(`task-${requestedTask}`);
      element?.classList.add("task-flash");
      window.setTimeout(() => element?.classList.remove("task-flash"), 1800);
    }, 220);
    return () => window.clearTimeout(timer);
    // markNotificationsMatching is recreated every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedTask]);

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
      return (typeFilter === "all" || itemKind === typeFilter)
        && (activeClientFilter === "all" || task.clientId === activeClientFilter)
        && matchAssignee
        && (!onlyToday || isTaskForDate(task, date, localDateKey))
        && (!q || task.title.toLowerCase().includes(q));
    });
    if (!unreadFirst || !currentUserId) return base;
    const unread = (task: TaskItem) => Number(!(taskReads[task.id] ?? []).includes(currentUserId));
    return base.sort((a, b) => unread(b) - unread(a));
  }, [tasks, activeClientFilter, assigneeScope, onlyToday, currentUserId, searchQuery,
    archivedClientIds, unreadFirst, taskReads, typeFilter, localDateKey, requestedTask]);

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
  const showFinalized = finalized.length > 0 &&
    (mode !== "board" || !mobile || mobileStatus === "finalizada");
  const hasMoreFinalized = showFinalized && finalized.length > finalizedLimit;
  useEffect(() => {
    const button = finalizedEnd.current;
    if (!hasMoreFinalized || !button || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      startTransition(() => setFinalizedLimit((limit) => limit + FINALIZED_BATCH));
    }, { root: finalizedList.current, rootMargin: "80px" });
    observer.observe(button);
    return () => observer.disconnect();
  }, [hasMoreFinalized, finalizedLimit, mode, mobile]);

  function changeFilter(change: () => void) {
    startTransition(() => {
      change();
      setFinalizedLimit(FINALIZED_BATCH);
    });
  }

  const clientById = useMemo(() => new Map(clients.map((client) => [client.id, client])), [clients]);
  const memberById = useMemo(() => new Map(members.map((member) => [member.id, member])), [members]);

  const onToggleOpen = useCallback(
    (taskId: string) => {
      if (openTaskId === taskId) {
        setOpenTaskId("");
      } else {
        setOpenTaskId(taskId);
        markTaskRead(taskId);
      }
    },
    [openTaskId, markTaskRead, setOpenTaskId]
  );
  const onStatus = useCallback(
    (taskId: string, status: TaskStatus) => updateTaskStatus(taskId, status),
    [updateTaskStatus]
  );
  const onToggleSubtask = useCallback(
    (taskId: string, subtaskId: string) => toggleSubtask(taskId, subtaskId),
    [toggleSubtask]
  );

  return (
    <RevealStack
      className="flex min-h-0 w-full min-w-0 flex-1 flex-col gap-2 lg:gap-4"
      itemClassName={(index) =>
        index === 1 ? "flex min-h-0 min-w-0 flex-1 flex-col" : "shrink-0"
      }
    >
      <div className="space-y-2">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <h1 className="font-editorial text-xl md:text-3xl font-bold text-[#141413]">
            Tareas & Publicaciones
          </h1>
          <div role="group" aria-label="Vista de tareas"
            className="grid w-full grid-cols-3 rounded-xl border border-[#E6E2D8] bg-white p-1 sm:inline-grid sm:w-auto">
            {TASK_MODES.map((option) => (
              <button key={option.id} type="button" aria-pressed={mode === option.id}
                onClick={() => changeFilter(() => setPreferredMode(option.id))}
                className="ui-option min-h-8 rounded-lg px-2.5 text-xs font-bold cursor-pointer">
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex w-full min-w-0 flex-wrap items-center gap-1.5 lg:gap-2">
          <div className="inline-flex min-h-10 items-center rounded-xl border border-[#E6E2D8] bg-white p-1" aria-label="Fecha">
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
          </div>
          <div className="inline-flex min-h-10 items-center rounded-xl bg-white border border-[#E6E2D8] p-1">
            {(
              [
                { id: "all", label: "Todas" },
                { id: "task", label: "Tareas" },
                { id: "publication", label: "Publicaciones" },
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
          </div>

          <motion.button
            type="button"
            aria-pressed={unreadFirst}
            onClick={() => changeFilter(() => setUnreadFirst((value) => !value))}
            className="ui-option inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs font-bold cursor-pointer"
          >
            <Eye className="relative z-10 w-3.5 h-3.5" />
            <span className="relative z-10 sm:hidden">No leídos</span>
            <span className="relative z-10 hidden sm:inline">No leídos primero</span>
          </motion.button>

          <div className="inline-flex min-h-10 flex-wrap items-center rounded-xl bg-white border border-[#E6E2D8] p-1">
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
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-2">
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

      {mode !== "board" && liveTasks.length > 0 && (
        <TaskList key={`${mode}:${assigneeScope}:${onlyToday}:${typeFilter}:${activeClientFilter}:${searchQuery}:${unreadFirst}`}
          tasks={liveTasks} groupByClient={mode === "client"} clientById={clientById} memberById={memberById}
          currentUserId={currentUserId} taskReads={taskReads} openTaskId={openTaskId} requestedTask={requestedTask}
          requestedComment={requestedComment} onToggleOpen={onToggleOpen} onStatus={onStatus} onToggleSubtask={onToggleSubtask} />
      )}

      {mode === "board" && occupiedStatuses.length > 0 && (!mobile || (mobileStatus && mobileStatus !== "finalizada")) && (
      <motion.div
        variants={{ hidden: {}, visible: { transition: { staggerChildren: 0.07 } } }}
        initial="hidden"
        animate="visible"
        className="flex min-h-0 w-full min-w-0 flex-1 gap-3 overflow-x-auto overflow-y-hidden overscroll-x-contain snap-x lg:snap-proximity"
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
          className={`flex min-h-0 flex-col overflow-hidden rounded-2xl border border-[#E6E2D8] bg-white ${(mode === "board" && mobile) || liveTasks.length === 0 ? "flex-1" : "max-h-36 shrink-0 sm:max-h-40"}`}
        >
          <h2 className="shrink-0 px-4 pt-3 pb-2 text-sm font-bold text-[#141413]">
            Archivadas / Finalizadas
          </h2>
          <div ref={finalizedList} tabIndex={0} aria-label="Tareas finalizadas" className="min-h-0 space-y-2 overflow-y-auto overscroll-y-contain px-4 pb-3">
            {finalized.slice(0, finalizedLimit).map((task) => (
              <div
                id={`task-${task.id}`}
                key={task.id}
                className="flex items-center justify-between gap-3 rounded-2xl bg-[#FAF8F3] px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#141413] truncate">{task.title}</p>
                  <p className="text-[11px] text-[#5C5A55]">
                    {clientById.get(task.clientId)?.name ?? "Sin cliente"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => updateTaskStatus(task.id, "en_progreso")}
                  className="rounded-full bg-[#141413] text-white px-3 py-1.5 text-[11px] font-bold cursor-pointer"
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
                className="w-full rounded-lg px-3 py-2 text-xs font-bold text-[#141413] hover:bg-[#F2EFE9]"
              >
                Cargar más finalizadas ({finalized.length - finalizedLimit})
              </button>
            )}
          </div>
        </motion.section>
      )}
      </div>
    </RevealStack>
  );
}
