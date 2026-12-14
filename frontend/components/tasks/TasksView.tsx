"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Eye, UserCheck } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { usePersistView } from "@/lib/viewCache";
import {
  CLIENT_PALETTES,
  TASK_STATUS_META,
  TaskStatus,
} from "@/lib/types";
import {
  BENTO_CONTAINER_VARIANTS,
  BENTO_ITEM_VARIANTS,
  EXPAND_PANEL_VARIANTS,
  MOTION_SPRINGS,
} from "@/lib/motion/presets";
import { AvatarStack } from "@/components/ui/AvatarStack";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { getSupabaseClient } from "@/lib/supabase/client";
import { ensureRealtimeAuth } from "@/lib/supabase/teamRealtime";

interface TaskComment {
  id: string;
  taskId: string;
  authorId: string;
  body: string;
  createdAt: string;
}

function TaskThread({
  taskId,
  highlightComment,
}: {
  taskId: string;
  highlightComment?: string;
}) {
  const { members, addTaskComment, markNotificationsMatching } = useAppStore();
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    let cancelled = false;
    const load = async () => {
      const { data } = await supabase
        .from("task_comments")
        .select("id, task_id, author_id, body, created_at")
        .eq("task_id", taskId)
        .order("created_at", { ascending: true });
      if (cancelled) return;
      setComments(
        (data ?? []).map((row) => ({
          id: String(row.id),
          taskId: String(row.task_id),
          authorId: String(row.author_id),
          body: String(row.body),
          createdAt: String(row.created_at),
        }))
      );
    };
    let stop = () => {};
    void (async () => {
      await load();
      await ensureRealtimeAuth(supabase);
      if (cancelled) return;
      const topic = `task-comments:${taskId}`;
      for (const existing of supabase.getChannels()) {
        if (existing.topic === `realtime:${topic}`) supabase.removeChannel(existing);
      }
      const channel = supabase
        .channel(topic)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "task_comments", filter: `task_id=eq.${taskId}` },
          () => void load()
        )
        .subscribe();
      stop = () => {
        void supabase.removeChannel(channel);
      };
    })();
    return () => {
      cancelled = true;
      stop();
    };
  }, [taskId]);

  useEffect(() => {
    if (!highlightComment) return;
    markNotificationsMatching(`comment=${highlightComment}`);
    const timer = window.setTimeout(() => {
      document.getElementById(`comment-${highlightComment}`)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 80);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlightComment, comments.length]);

  return (
    <div className="space-y-2 pt-1">
      {comments.map((comment) => (
        <div
          key={comment.id}
          id={`comment-${comment.id}`}
          className={`rounded-xl bg-[#FAF8F3] px-2.5 py-2 ${
            comment.id === highlightComment ? "task-flash" : ""
          }`}
        >
          <p className="text-[11px] font-bold text-[#141413]">
            {members.find((member) => member.id === comment.authorId)?.name ?? "Equipo"}
          </p>
          <p className="text-xs text-[#5C5A55] whitespace-pre-wrap">{comment.body}</p>
        </div>
      ))}
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setError("");
          void addTaskComment(taskId, draft).then((reason) => {
            if (reason) {
              setError(reason);
              console.error("[tareas] comentario:", reason);
              return;
            }
            setDraft("");
          });
        }}
      >
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Comentar la tarea"
          className="min-h-11 flex-1 rounded-xl border border-[#E6E2D8] px-3 text-base"
        />
        <button
          type="submit"
          className="min-h-11 rounded-xl bg-[#141413] text-white px-3 text-xs font-bold cursor-pointer"
        >
          Enviar
        </button>
      </form>
      {error && <p className="text-[11px] font-semibold text-[#7C2D12]">{error}</p>}
    </div>
  );
}

const STATUS_COLUMNS: TaskStatus[] = [
  "borrador",
  "a_planificar",
  "planificada",
  "en_progreso",
  "en_revision",
  "completada",
  "descartada",
];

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
      element?.scrollIntoView({ behavior: "smooth", block: "center" });
      element?.classList.add("task-flash");
      window.setTimeout(() => element?.classList.remove("task-flash"), 1800);
    }, 60);
    return () => window.clearTimeout(timer);
    // markNotificationsMatching is recreated every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedTask]);

  const archivedClientIds = useMemo(
    () => new Set(clients.filter((client) => client.archivedAt).map((client) => client.id)),
    [clients]
  );

  const isTaskUnread = (taskId: string) => {
    if (!currentUser) return false;
    const readers = taskReads[taskId] ?? [];
    return !readers.includes(currentUser.id);
  };

  const filtered = useMemo(() => {
    const base = tasks.filter((t) => {
      if (t.clientId && archivedClientIds.has(t.clientId)) return false;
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
  }, [tasks, activeClientFilter, onlyMyTasks, currentUser, searchQuery, archivedClientIds, unreadFirst, taskReads]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-editorial text-2xl md:text-3xl font-bold text-[#141413]">
          Tareas & Publicaciones
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.96 }}
            transition={MOTION_SPRINGS.snappy}
            onClick={() => setUnreadFirst((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold border cursor-pointer transition-colors ${
              unreadFirst
                ? "bg-[#EC4899] text-white border-[#EC4899]"
                : "bg-white text-[#141413] border-[#E6E2D8]"
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>No leídos primero</span>
          </motion.button>
          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.96 }}
            transition={MOTION_SPRINGS.snappy}
            onClick={() => setOnlyMyTasks(!onlyMyTasks)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold border cursor-pointer transition-colors ${
              onlyMyTasks
                ? "bg-[#141413] text-white border-[#141413]"
                : "bg-white text-[#141413] border-[#E6E2D8]"
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>{onlyMyTasks ? "Viendo: Mis tareas" : "Viendo: Todo el equipo"}</span>
          </motion.button>
        </div>
      </div>

      <motion.div
        variants={BENTO_CONTAINER_VARIANTS}
        initial="hidden"
        animate="visible"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-7 gap-3.5 items-start"
      >
        {STATUS_COLUMNS.map((statusKey) => {
          const meta = TASK_STATUS_META[statusKey];
          const colTasks = filtered.filter((t) => t.status === statusKey && t.status !== "finalizada");

          return (
            <motion.div
              key={statusKey}
              variants={BENTO_ITEM_VARIANTS}
              className="min-w-0 rounded-[22px] bg-[#F2EFE9]/75 border border-[#E6E2D8] p-3 space-y-3"
            >
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: meta.dot }}
                  />
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#141413]">
                    {meta.label}
                  </h2>
                </div>
                <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-[#5C5A55] tabular-nums">
                  {colTasks.length}
                </span>
              </div>

              <div className="space-y-2.5">
                <AnimatePresence mode="popLayout">
                  {colTasks.map((task) => {
                    const client = clients.find((c) => c.id === task.clientId);
                    const palette = client
                      ? CLIENT_PALETTES[client.palette]
                      : CLIENT_PALETTES.amber;
                    const taskMembers = members.filter((m) =>
                      task.assigneeIds.includes(m.id)
                    );
                    const doneSubs = task.subtasks.filter((s) => s.done).length;
                    const pct =
                      task.subtasks.length > 0
                        ? (doneSubs / task.subtasks.length) * 100
                        : task.status === "completada"
                        ? 100
                        : 20;

                    return (
                      <motion.div
                        key={task.id}
                        layout
                        initial={{ opacity: 0, y: 8, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -6, scale: 0.94 }}
                        whileHover={{ y: -2 }}
                        transition={MOTION_SPRINGS.gentle}
                        id={`task-${task.id}`}
                        className="rounded-[18px] bg-white border border-[#E6E2D8] p-3.5 shadow-xs space-y-2.5"
                      >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {isTaskUnread(task.id) && (
                            <span
                              title="Sin leer"
                              className="w-2 h-2 rounded-full bg-[#EC4899] shrink-0"
                            />
                          )}
                          <span
                            className="rounded-full px-2.5 py-0.5 text-[10px] font-bold text-[#141413] truncate"
                            style={{ backgroundColor: client ? palette.bg : "#F2EFE9" }}
                          >
                            {client?.name ?? "Interna"}
                          </span>
                        </div>
                        <ProgressRing
                          percent={task.progress && task.subtasks.length === 0 ? task.progress : pct}
                          size={26}
                          strokeWidth={3}
                          color={palette.accent}
                        />
                      </div>

                      <div>
                        <span className="text-[10px] font-bold text-[#9A968E] uppercase">
                          {task.category}
                        </span>
                        <h3 className="text-sm font-bold text-[#141413] leading-snug">
                          {task.title}
                        </h3>
                      </div>

                      {task.subtasks.length > 0 && (
                        <div className="space-y-1">
                          {task.subtasks.slice(0, 2).map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => toggleSubtask(task.id, s.id)}
                              className="w-full flex items-center gap-2 text-left text-[11px] text-[#5C5A55] hover:text-[#141413] cursor-pointer"
                            >
                              <motion.span
                                animate={{ scale: s.done ? [1, 1.2, 1] : 1 }}
                                transition={MOTION_SPRINGS.tactile}
                                className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                                  s.done
                                    ? "bg-[#141413] border-[#141413] text-white"
                                    : "border-[#CFC9BC]"
                                }`}
                              >
                                {s.done && (
                                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                                )}
                              </motion.span>
                              <span
                                className={s.done ? "line-through opacity-60" : ""}
                              >
                                {s.title}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="pt-2 border-t border-[#E6E2D8] flex items-center justify-between gap-2">
                        <AvatarStack members={taskMembers} max={3} size="xs" />
                        <select
                          value={task.status}
                          onChange={(e) =>
                            updateTaskStatus(
                              task.id,
                              e.target.value as TaskStatus
                            )
                          }
                          className="rounded-full bg-[#FAF8F3] border border-[#E6E2D8] px-2 py-1 text-[10px] font-bold text-[#141413] focus:outline-none cursor-pointer"
                        >
                          {[...STATUS_COLUMNS, "finalizada" as TaskStatus].map((st) => (
                            <option key={st} value={st}>
                              {TASK_STATUS_META[st].label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const opening = openTaskId !== task.id;
                          setOpenTaskId(opening ? task.id : "");
                          if (opening) markTaskRead(task.id);
                        }}
                        className="min-h-10 text-left text-[11px] font-bold text-[#5C5A55] cursor-pointer flex items-center justify-between w-full"
                      >
                        <span>{openTaskId === task.id ? "Ocultar detalles" : "Comentar / Ver"}</span>
                        {(taskReads[task.id]?.length ?? 0) > 0 && (
                          <span className="inline-flex items-center gap-1 text-[10px] text-[#9A968E] font-semibold">
                            <Eye className="w-3 h-3" /> {taskReads[task.id].length}
                          </span>
                        )}
                      </button>
                      <AnimatePresence>
                        {openTaskId === task.id && (
                          <motion.div
                            key={`thread-${task.id}`}
                            variants={EXPAND_PANEL_VARIANTS}
                            initial="hidden"
                            animate="visible"
                            exit="exit"
                            className="space-y-2"
                          >
                            {(taskReads[task.id]?.length ?? 0) > 0 && (
                              <p className="text-[10px] text-[#9A968E]">
                                Visto por:{" "}
                                {taskReads[task.id]
                                  .map((uid) => members.find((m) => m.id === uid)?.name)
                                  .filter(Boolean)
                                  .join(", ")}
                              </p>
                            )}
                            <TaskThread
                              taskId={task.id}
                              highlightComment={requestedTask === task.id ? requestedComment : ""}
                            />
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.div>
                  );
                })}
                </AnimatePresence>
              </div>
            </motion.div>
          );
        })}
      </motion.div>

      {filtered.some((task) => task.status === "finalizada") && (
        <section className="rounded-[24px] bg-white border border-[#E6E2D8] p-4 space-y-3">
          <h2 className="text-sm font-bold text-[#141413]">Archivadas / Finalizadas</h2>
          <div className="space-y-2">
            {filtered
              .filter((task) => task.status === "finalizada")
              .map((task) => (
                <div id={`task-${task.id}`} key={task.id} className="flex items-center justify-between gap-3 rounded-2xl bg-[#FAF8F3] px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#141413] truncate">{task.title}</p>
                    <p className="text-[11px] text-[#5C5A55]">
                      {clients.find((client) => client.id === task.clientId)?.name ?? "Sin cliente"}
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
          </div>
        </section>
      )}
    </div>
  );
}
