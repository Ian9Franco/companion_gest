"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { Eye, UserCheck } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { usePersistView } from "@/lib/viewCache";
import { TaskItem, TaskStatus } from "@/lib/types";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import { RevealStack } from "@/components/motion/RevealStack";
import { STATUS_COLUMNS, TaskColumn } from "@/components/tasks/TaskColumn";

export function TasksView() {
  const {
    tasks,
    clients,
    members,
    currentUser,
    activeClientFilter,
    onlyMyTasks,
    setOnlyMyTasks,
    searchQuery,
    updateTaskStatus,
    toggleSubtask,
    markNotificationsMatching,
    taskReads,
    markTaskRead,
    selectedFlavorId,
  } = useAppStore();
  const [unreadFirst, setUnreadFirst] = useState(false);
  const unreadSnapshot = useMemo(() => ({ unreadFirst }), [unreadFirst]);
  usePersistView(selectedFlavorId, "tasks", unreadSnapshot, (saved) => {
    if (typeof saved.tasks?.unreadFirst === "boolean") setUnreadFirst(saved.tasks.unreadFirst);
  });
  const searchParams = useSearchParams();
  const requestedTask = searchParams.get("task") || "";
  const requestedComment = searchParams.get("comment") || "";
  const [openTaskId, setOpenTaskId] = useState(requestedTask);
  const [seenTask, setSeenTask] = useState(requestedTask);
  const [typeFilter, setTypeFilter] = useState<"all" | "task" | "publication">("all");
  if (requestedTask && requestedTask !== seenTask) {
    setSeenTask(requestedTask);
    setOpenTaskId(requestedTask);
  }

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
  }, [openTaskId]);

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

  const filtered = useMemo(() => {
    const base = tasks.filter((t) => {
      if (t.clientId && archivedClientIds.has(t.clientId)) return false;
      const itemKind = t.itemType === "task" ? "task" : "publication";
      if (typeFilter !== "all" && itemKind !== typeFilter) return false;
      const matchClient =
        activeClientFilter === "all" || t.clientId === activeClientFilter;
      const matchUser =
        !onlyMyTasks ||
        !currentUser ||
        t.assigneeIds.includes(currentUser.id);
      const q = searchQuery.trim().toLowerCase();
      const matchQ = !q || t.title.toLowerCase().includes(q);
      return matchClient && matchUser && matchQ;
    });
    if (!unreadFirst || !currentUser) return base;
    return [...base].sort((a, b) => {
      const aUnread = !(taskReads[a.id] ?? []).includes(currentUser.id) ? 1 : 0;
      const bUnread = !(taskReads[b.id] ?? []).includes(currentUser.id) ? 1 : 0;
      return bUnread - aUnread;
    });
  }, [tasks, activeClientFilter, onlyMyTasks, currentUser, searchQuery, archivedClientIds, unreadFirst, taskReads, typeFilter]);

  const { columns, finalized } = useMemo(() => {
    const grouped = Object.fromEntries(
      STATUS_COLUMNS.map((status) => [status, [] as TaskItem[]])
    ) as Record<TaskStatus, TaskItem[]>;
    const done: TaskItem[] = [];
    for (const task of filtered) {
      if (task.status === "finalizada") done.push(task);
      else if (grouped[task.status]) grouped[task.status].push(task);
    }
    return { columns: grouped, finalized: done };
  }, [filtered]);

  const clientById = useMemo(() => new Map(clients.map((client) => [client.id, client])), [clients]);
  const memberById = useMemo(() => new Map(members.map((member) => [member.id, member])), [members]);

  const onToggleOpen = useCallback(
    (taskId: string) => {
      setOpenTaskId((current) => {
        const opening = current !== taskId;
        if (opening) markTaskRead(taskId);
        return opening ? taskId : "";
      });
    },
    [markTaskRead]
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
      className="flex h-full min-h-0 w-full min-w-0 flex-col gap-3 sm:gap-4"
      itemClassName={(index) =>
        index === 1 ? "flex min-h-0 min-w-0 flex-1 flex-col" : "shrink-0"
      }
    >
      <div className="flex flex-col gap-3 min-[900px]:flex-row min-[900px]:flex-wrap min-[900px]:items-center min-[900px]:justify-between">
        <h1 className="font-editorial text-xl sm:text-2xl md:text-3xl font-bold text-[#141413]">
          Tareas & Publicaciones
        </h1>

        <div className="flex w-full min-w-0 flex-wrap items-center gap-2 min-[900px]:w-auto">
          {/* Filtro Todas / Tareas operativas / Publicaciones */}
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
                onClick={() => setTypeFilter(opt.id)}
                className={`relative rounded-lg px-2.5 py-1.5 text-xs font-bold cursor-pointer ${
                  typeFilter === opt.id
                    ? "text-white"
                    : "text-[#5C5A55] hover:text-[#141413]"
                }`}
              >
                {typeFilter === opt.id && (
                  <motion.span
                    layoutId="tasks-type-pill"
                    transition={MOTION_SPRINGS.snappy}
                    className="absolute inset-0 rounded-lg bg-[#141413]"
                  />
                )}
                <span className="relative z-10">{opt.label}</span>
              </button>
            ))}
          </div>

          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.96 }}
            transition={MOTION_SPRINGS.snappy}
            onClick={() => setUnreadFirst((value) => !value)}
            className={`relative inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold cursor-pointer ${
              unreadFirst ? "text-white" : "text-[#141413]"
            }`}
          >
            {unreadFirst && (
              <motion.span
                layoutId="tasks-unread-pill"
                transition={MOTION_SPRINGS.snappy}
                className="absolute inset-0 rounded-lg bg-[#EC4899]"
              />
            )}
            {!unreadFirst && (
              <span className="absolute inset-0 rounded-lg border border-[#E6E2D8] bg-white" />
            )}
            <Eye className="relative z-10 w-3.5 h-3.5" />
            <span className="relative z-10 sm:hidden">No leídos</span>
            <span className="relative z-10 hidden sm:inline">No leídos primero</span>
          </motion.button>

          <div className="inline-flex min-h-10 items-center rounded-xl bg-white border border-[#E6E2D8] p-1">
            <button
              type="button"
              onClick={() => setOnlyMyTasks(false)}
              className={`relative rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-bold cursor-pointer ${
                !onlyMyTasks ? "text-white" : "text-[#5C5A55] hover:text-[#141413]"
              }`}
            >
              {!onlyMyTasks && (
                <motion.span
                  layoutId="tasks-scope-pill"
                  transition={MOTION_SPRINGS.snappy}
                  className="absolute inset-0 rounded-lg bg-[#141413]"
                />
              )}
              <span className="relative z-10 sm:hidden">Equipo</span>
              <span className="relative z-10 hidden sm:inline">Todo el equipo</span>
            </button>
            <button
              type="button"
              onClick={() => setOnlyMyTasks(true)}
              className={`relative inline-flex items-center gap-1 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-bold cursor-pointer ${
                onlyMyTasks ? "text-white" : "text-[#5C5A55] hover:text-[#141413]"
              }`}
            >
              {onlyMyTasks && (
                <motion.span
                  layoutId="tasks-scope-pill"
                  transition={MOTION_SPRINGS.snappy}
                  className="absolute inset-0 rounded-lg bg-[#141413]"
                />
              )}
              <UserCheck className="relative z-10 w-3 h-3" />
              <span className="relative z-10">Mis tareas</span>
            </button>
          </div>
        </div>
      </div>

      <motion.div
        variants={{
          hidden: {},
          visible: { transition: { staggerChildren: 0.11, delayChildren: 0.12 } },
        }}
        initial="hidden"
        animate="visible"
        className="flex h-0 min-h-0 w-full min-w-0 flex-1 gap-3 overflow-x-auto overflow-y-hidden overscroll-x-contain snap-x snap-mandatory lg:snap-proximity"
      >
        {STATUS_COLUMNS.map((statusKey) => (
          <TaskColumn
            key={statusKey}
            statusKey={statusKey}
            tasks={columns[statusKey]}
            clientById={clientById}
            memberById={memberById}
            currentUserId={currentUser?.id ?? null}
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

      {finalized.length > 0 && (
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...MOTION_SPRINGS.gentle, delay: 0.12 }}
          className="flex max-h-40 shrink-0 flex-col overflow-hidden rounded-[24px] border border-[#E6E2D8] bg-white"
        >
          <h2 className="shrink-0 px-4 pt-3 pb-2 text-sm font-bold text-[#141413]">
            Archivadas / Finalizadas
          </h2>
          <div className="min-h-0 space-y-2 overflow-y-auto overscroll-y-contain px-4 pb-3">
            {finalized.map((task, index) => (
              <motion.div
                id={`task-${task.id}`}
                key={task.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: Math.min(index, 6) * 0.03 }}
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
              </motion.div>
            ))}
          </div>
        </motion.section>
      )}
    </RevealStack>
  );
}
