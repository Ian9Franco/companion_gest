"use client";
import { StageSelect, StatusAttribution } from "./StageSelect";
import { hasPublication } from "@/lib/taskWorkflow";

import { DriveLinks } from "@/components/team/DriveLinks";

import { sparkleOnCompletion } from "@/lib/seasonalEvents";

import { trackButtonEdge } from "@/lib/trackButtonEdge";
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Eye } from "lucide-react";
import { useAppStore } from "@/lib/store";
import {
  CLIENT_PALETTES,
  Client,
  TASK_STATUS_META,
  TaskItem,
  TaskStatus,
  TeamMember,
} from "@/lib/types";
import { EXPAND_PANEL_VARIANTS, MOTION_EASING, MOTION_SPRINGS } from "@/lib/motion/presets";
import { AvatarStack } from "@/components/ui/AvatarStack";
import { TakeTaskButton } from "@/components/tasks/TakeTaskButton";
import { ShareTaskToTeamChat } from "@/components/team/ShareTaskToTeamChat";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { getSupabaseClient } from "@/lib/supabase/client";
import { ensureRealtimeAuth } from "@/lib/supabase/teamRealtime";
import { TaskTypeBadge } from "@/components/tasks/TaskTypeBadge";
import { TaskPriorityBadge } from "@/components/tasks/TaskPriorityBadge";
import type { PresencePeer } from "@/lib/supabase/useWorkspacePresence";

export const STATUS_COLUMNS: TaskStatus[] = [
  "borrador",
  "a_planificar",
  "planificada",
  "en_progreso",
  "en_revision",
  "completada",
  "descartada",
];

const ESTIMATE_PX = 168;
const OVERSCAN = 4;
const INITIAL_WINDOW = 10;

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
        block: "nearest",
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
            comment.id === highlightComment ? "target-flash" : ""
          }`}
        >
          <p className="text-[11px] font-bold text-[#141413]">
            {members.find((member) => member.id === comment.authorId)?.name ?? "Equipo"}
          </p>
          <p className="text-xs text-[#5C5A55] whitespace-pre-wrap">{comment.body}</p>
        </div>
      ))}
      <form
        className="flex min-w-0 gap-2"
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
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-[#E6E2D8] px-3 text-base"
        />
        <button
          type="submit"
          className="min-h-11 shrink-0 rounded-xl bg-[#141413] text-white px-3 text-xs font-bold cursor-pointer"
        >
          Enviar
        </button>
      </form>
      {error && <p className="text-[11px] font-semibold text-[#7C2D12]">{error}</p>}
    </div>
  );
}

function wheelDelta(event: WheelEvent, viewport: number) {
  if (event.deltaMode === 1) return event.deltaY * 16;
  if (event.deltaMode === 2) return event.deltaY * viewport;
  return event.deltaY;
}

function useColumnWindow(itemCount: number, idKey: string, scrollToId: string, disabled = false) {
  const sectionRef = useRef<HTMLElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const heightsRef = useRef<number[]>([]);
  const frame = useRef<number | null>(null);
  const [windowed, setWindowed] = useState({
    start: 0,
    end: Math.min(itemCount, INITIAL_WINDOW),
    offset: 0,
    total: itemCount * ESTIMATE_PX,
  });

  const recompute = useCallback(() => {
    const el = scrollerRef.current;
    const heights = heightsRef.current;
    let total = 0;
    const offsets = new Array<number>(itemCount);
    for (let i = 0; i < itemCount; i++) {
      offsets[i] = total;
      total += heights[i] || ESTIMATE_PX;
    }
    const scrollTop = el?.scrollTop ?? 0;
    const view = el?.clientHeight ?? 640;
    const viewBottom = scrollTop + view;
    let start = 0;
    while (start < itemCount && offsets[start] + (heights[start] || ESTIMATE_PX) < scrollTop) {
      start += 1;
    }
    start = Math.max(0, start - OVERSCAN);
    let end = start;
    while (end < itemCount && offsets[end] < viewBottom) end += 1;
    end = Math.min(itemCount, Math.max(end, start) + OVERSCAN);
    const offset = offsets[start] ?? 0;
    setWindowed((prev) => {
      if (
        prev.start === start &&
        prev.end === end &&
        prev.offset === offset &&
        prev.total === total
      ) {
        return prev;
      }
      return { start, end, offset, total };
    });
  }, [itemCount]);

  const schedule = useCallback(() => {
    if (frame.current !== null) return;
    frame.current = window.requestAnimationFrame(() => {
      frame.current = null;
      recompute();
    });
  }, [recompute]);

  useLayoutEffect(() => {
    heightsRef.current = [];
    recompute();
  }, [idKey, recompute]);

  const scrolledToRef = useRef("");
  useLayoutEffect(() => {
    const list = scrollerRef.current;
    if (!scrollToId) scrolledToRef.current = "";
    if (!list || !scrollToId || scrolledToRef.current === scrollToId || windowed.total === 0) return;
    const index = idKey.split("\0").indexOf(scrollToId);
    if (index < 0) return;
    const frameId = window.requestAnimationFrame(() => {
      if (list.scrollHeight < windowed.total) return;
      list.scrollTop = index * ESTIMATE_PX;
      scrolledToRef.current = scrollToId;
      recompute();
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [idKey, recompute, scrollToId, windowed.total]);

  useEffect(() => {
    const section = sectionRef.current;
    const list = scrollerRef.current;
    if (!section || !list || disabled) return;

    const onScroll = schedule;
    const onWheel = (event: WheelEvent) => {
      if (event.deltaY === 0) return;
      const max = list.scrollHeight - list.clientHeight;
      const dy = wheelDelta(event, list.clientHeight);
      if (max <= 0) {
        event.preventDefault();
        return;
      }
      const next = Math.min(max, Math.max(0, list.scrollTop + dy));
      event.preventDefault();
      if (next !== list.scrollTop) list.scrollTop = next;
    };

    list.addEventListener("scroll", onScroll, { passive: true });
    section.addEventListener("wheel", onWheel, { passive: false });
    const observer = new ResizeObserver(schedule);
    observer.observe(list);
    return () => {
      list.removeEventListener("scroll", onScroll);
      section.removeEventListener("wheel", onWheel);
      observer.disconnect();
      if (frame.current !== null) window.cancelAnimationFrame(frame.current);
      frame.current = null;
    };
  }, [schedule, disabled]);

  const onHeight = useCallback(
    (index: number, height: number) => {
      if (height <= 0) return;
      const prev = heightsRef.current[index];
      if (prev != null && Math.abs(prev - height) <= 1) return;
      heightsRef.current[index] = height;
      schedule();
    },
    [schedule]
  );

  return { sectionRef, scrollerRef, windowed, onHeight };
}

function MeasuredRow({
  index,
  onHeight,
  children,
}: {
  index: number;
  onHeight: (index: number, height: number) => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const publish = () => onHeight(index, Math.round(node.getBoundingClientRect().height));
    publish();
    const observer = new ResizeObserver(publish);
    observer.observe(node);
    return () => observer.disconnect();
  }, [index, onHeight]);

  return (
    <div ref={ref} className="pb-2.5">
      {children}
    </div>
  );
}

export const TaskCard = React.memo(function TaskCard({
  task,
  client,
  taskMembers,
  unread,
  readIds,
  open,
  highlightComment,
  editor,
  enterIndex,
  compact = false,
  onToggleOpen,
  onStatus,
  onToggleSubtask,
}: {
  task: TaskItem;
  client: Client | undefined;
  taskMembers: TeamMember[];
  unread: boolean;
  readIds: string[];
  open: boolean;
  highlightComment: string;
  editor?: PresencePeer | null;
  enterIndex: number | null;
  compact?: boolean;
  onToggleOpen: (taskId: string) => void;
  onStatus: (taskId: string, status: TaskStatus) => void;
  onToggleSubtask: (taskId: string, subtaskId: string) => void;
}) {
  const { members, updateTaskFields } = useAppStore();
  const palette = client ? CLIENT_PALETTES[client.palette] : CLIENT_PALETTES.amber;
  const doneSubs = task.subtasks.filter((subtask) => subtask.done).length;
  const pct =
    task.subtasks.length > 0
      ? (doneSubs / task.subtasks.length) * 100
      : task.status === "completada"
        ? 100
        : 20;

  return (
    <motion.div
      id={`task-${task.id}`}
      data-open={open}
      onPointerMove={trackButtonEdge}
      initial={enterIndex != null ? { opacity: 0.65, y: 2 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={
        enterIndex != null
          ? { duration: 0.2, delay: Math.min(enterIndex, 4) * 0.018, ease: MOTION_EASING.editorial }
          : { duration: 0 }
      }
      className={`relative ui-panel ui-edge-light ui-selectable-surface task-detail-card min-w-0 rounded-[18px] [--task-detail-radius:18px] ${compact ? "p-3 space-y-1.5" : "p-3.5 space-y-2.5"}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
          {unread && (
            <span
              title="Sin leer"
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: "var(--ui-accent-ink)" }}
            />
          )}
          <span
            className="rounded-full px-2.5 py-0.5 text-[11px] font-bold truncate"
            style={{ backgroundColor: client ? palette.bg : "var(--ui-accent-soft)", color: client ? palette.textOnPastel : "var(--ui-accent-ink)" }}
          >
            {client?.name ?? "Interna"}
          </span>
          <TaskTypeBadge task={task} />
          <TaskPriorityBadge priority={task.priority} taskId={task.id} editable />
          {editor && (
            <span
              title={`${editor.name} está viendo / editando esta tarea ahora`}
              className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/40 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
              <span>{editor.name}</span>
            </span>
          )}
        </div>
        <ProgressRing
          instant={enterIndex == null}
          percent={task.progress && task.subtasks.length === 0 ? task.progress : pct}
          size={26}
          strokeWidth={3}
          color={palette.accent}
        />
      </div>

      <div>
        <span className="text-[10px] font-bold text-[#9A968E] uppercase">{task.category}</span>
        <h3 className="text-sm font-bold text-[var(--text-primary,#141413)] leading-snug break-words">
          {task.title}
        </h3>
      </div>

      {task.subtasks.length > 0 && (
        <div className="space-y-1">
          {task.subtasks.slice(0, 2).map((subtask) => (
            <button
              key={subtask.id}
              type="button"
              onClick={() => onToggleSubtask(task.id, subtask.id)}
              className="w-full flex items-center gap-2 text-left text-[11px] text-[#5C5A55] hover:text-[#141413] cursor-pointer"
            >
              <motion.span
                animate={{ scale: subtask.done ? [1, 1.2, 1] : 1 }}
                transition={MOTION_SPRINGS.tactile}
                className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                  subtask.done ? "bg-[#141413] border-[#141413] text-white" : "border-[#CFC9BC]"
                }`}
              >
                {subtask.done && <Check className="w-2.5 h-2.5 stroke-[3]" />}
              </motion.span>
              <span className={subtask.done ? "line-through opacity-60" : ""}>{subtask.title}</span>
            </button>
          ))}
        </div>
      )}

      <div className="pt-2 border-t border-[#E6E2D8] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <AvatarStack members={taskMembers} max={3} size="xs" />
          <TakeTaskButton taskId={task.id} assigneeIds={task.assigneeIds} size="compact" />
        </div>
        {(!hasPublication(task) || task.status==="finalizada") && (
        <select
          value={task.status}
          aria-label={`Estado de ${task.title}`}
          onChange={(event) => {
            const status = event.target.value as TaskStatus;
            onStatus(task.id, status);
            sparkleOnCompletion(event.currentTarget, status);
          }}
          className="ui-field rounded-full px-2 py-1 text-[10px] font-bold text-[#141413] focus:outline-none cursor-pointer max-w-[60%]"
        >
          {[...STATUS_COLUMNS, "finalizada" as TaskStatus].map((status) => (
            <option key={status} value={status}>
              {TASK_STATUS_META[status].label}
            </option>
          ))}
        </select>
        )}
      </div>
      {hasPublication(task) && task.status!=="finalizada" && (
        <div className="grid grid-cols-2 gap-1.5">
          <StageSelect stage="production" task={task} members={members} patch={patch=>updateTaskFields(task.id,patch)} />
          <StageSelect stage="publication" task={task} members={members} patch={patch=>updateTaskFields(task.id,patch)} />
        </div>
      )}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => onToggleOpen(task.id)}
        className="min-h-10 text-left text-[11px] font-bold text-[#5C5A55] cursor-pointer flex items-center justify-between w-full"
      >
        <span>{open ? "Ocultar detalles" : "Comentar / Ver"}</span>
        {readIds.length > 0 && (
          <span className="inline-flex items-center gap-1 text-[10px] text-[#9A968E] font-semibold">
            <Eye className="w-3 h-3" /> {readIds.length}
          </span>
        )}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            key={`thread-${task.id}`}
            variants={EXPAND_PANEL_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="space-y-2"
          >
            {readIds.length > 0 && (
              <p className="text-[10px] text-[#9A968E]">
                Visto por:{" "}
                {readIds
                  .map((uid) => members.find((member) => member.id === uid)?.name)
                  .filter(Boolean)
                  .join(", ")}
              </p>
            )}
            <StatusAttribution task={task} members={members} creator />
            <DriveLinks key={task.id} value={task.driveRefs} onChange={(driveRefs) => updateTaskFields(task.id,{driveRefs})} />
            <ShareTaskToTeamChat task={task} />
            <TaskThread taskId={task.id} highlightComment={highlightComment} />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
});

export function TaskColumn({
  statusKey,
  tasks,
  clientById,
  memberById,
  currentUserId,
  taskReads,
  openTaskId,
  highlightTaskId,
  highlightComment,
  taskEditors,
  naturalScroll = false,
  onToggleOpen,
  onStatus,
  onToggleSubtask,
}: {
  statusKey: TaskStatus;
  tasks: TaskItem[];
  clientById: Map<string, Client>;
  memberById: Map<string, TeamMember>;
  currentUserId: string | null;
  taskReads: Record<string, string[]>;
  openTaskId: string;
  highlightTaskId: string;
  highlightComment: string;
  taskEditors?: Record<string, PresencePeer>;
  naturalScroll?: boolean;
  onToggleOpen: (taskId: string) => void;
  onStatus: (taskId: string, status: TaskStatus) => void;
  onToggleSubtask: (taskId: string, subtaskId: string) => void;
}) {
  const meta = TASK_STATUS_META[statusKey];
  const idKey = tasks.map((task) => task.id).join("\0");
  const scrollToId = tasks.some((task) => task.id === highlightTaskId) ? highlightTaskId : "";
  const { sectionRef, scrollerRef, windowed, onHeight } = useColumnWindow(
    tasks.length,
    idKey,
    scrollToId,
    naturalScroll
  );
  const visible = naturalScroll ? tasks : tasks.slice(windowed.start, windowed.end);
  const [intro, setIntro] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setIntro(false), 1600);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <motion.section
      ref={sectionRef}
      variants={{
        hidden: { opacity: 0.62, y: 4 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.22, ease: MOTION_EASING.editorial },
        },
      }}
      className={`flex w-full shrink-0 flex-col overflow-hidden rounded-[22px] border border-[#E6E2D8] bg-[#F2EFE9]/75 ${
        naturalScroll
          ? ""
          : "h-full min-h-0 snap-start lg:w-[250px] 2xl:w-auto 2xl:min-w-[210px] 2xl:flex-1"
      }`}
    >
      <header className="shrink-0 flex items-center justify-between gap-2 px-3 pt-3 pb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: meta.dot }} />
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#141413] truncate">
            {meta.label}
          </h2>
        </div>
        <motion.span
          key={tasks.length}
          initial={{ opacity: 0, y: 3 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: MOTION_EASING.editorial }}
          className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-[#5C5A55] tabular-nums"
        >
          {tasks.length}
        </motion.span>
      </header>

      <div
        ref={scrollerRef}
        className={
          naturalScroll
            ? "px-3 pt-2 pb-3"
            : "min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-3 pt-2 pb-3"
        }
        aria-label={meta.label}
      >
        {(() => {
          const renderCard = (task: TaskItem, index: number) => {
            const readIds = taskReads[task.id] ?? [];
            return (
              <TaskCard
                task={task}
                client={task.clientId ? clientById.get(task.clientId) : undefined}
                taskMembers={task.assigneeIds.flatMap((id) => {
                  const member = memberById.get(id);
                  return member ? [member] : [];
                })}
                unread={Boolean(currentUserId) && !readIds.includes(currentUserId!)}
                readIds={readIds}
                open={openTaskId === task.id}
                highlightComment={highlightTaskId === task.id ? highlightComment : ""}
                editor={taskEditors?.[task.id] ?? null}
                enterIndex={intro && index < 12 ? index : null}
                onToggleOpen={onToggleOpen}
                onStatus={onStatus}
                onToggleSubtask={onToggleSubtask}
              />
            );
          };
          if (naturalScroll) {
            return (
              <div className="space-y-2.5">
                {visible.map((task, index) => (
                  <div key={task.id}>{renderCard(task, index)}</div>
                ))}
              </div>
            );
          }
          return (
            <div style={{ height: windowed.total, position: "relative" }}>
              <div style={{ position: "absolute", top: windowed.offset, left: 0, right: 0 }}>
                {visible.map((task, offset) => {
                  const index = windowed.start + offset;
                  return (
                    <MeasuredRow key={task.id} index={index} onHeight={onHeight}>
                      {renderCard(task, index)}
                    </MeasuredRow>
                  );
                })}
              </div>
            </div>
          );
        })()}
      </div>
    </motion.section>
  );
}
