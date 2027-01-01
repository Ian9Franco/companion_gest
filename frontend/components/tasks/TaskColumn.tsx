"use client";
import { StageSelect, StatusAttribution } from "./StageSelect";
import { hasPublication } from "@/lib/taskWorkflow";

import { DriveLinks } from "@/components/team/DriveLinks";
import { PinterestPinLinks } from "@/components/tasks/PinterestPinLinks";

import { sparkleOnCompletion } from "@/lib/seasonalEvents";

import { edgeLightProps } from "@/components/ui/EdgeLight";
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, Clock, Eye, MessageSquare, Plus } from "lucide-react";
import { useAppStore } from "@/lib/store";
import {
  CLIENT_PALETTES,
  Client,
  TASK_STATUS_META,
  TaskItem,
  TaskStatus,
  TeamMember,
  normalizeTaskPriority,
} from "@/lib/types";
import { EXPAND_PANEL_VARIANTS, MOTION_EASING, MOTION_SPRINGS } from "@/lib/motion/presets";
import { AvatarStack } from "@/components/ui/AvatarStack";
import { TakeTaskButton } from "@/components/tasks/TakeTaskButton";
import { ShareTaskToTeamChat } from "@/components/team/ShareTaskToTeamChat";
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

/**
 * Selector de estado estilizado y adaptado al theme (reemplaza al <select> nativo
 * cuyas <option> perdían contraste en modo noche).
 */
function TaskStatusSelect({
  taskTitle,
  value,
  onChange,
  compact = false,
}: {
  taskTitle: string;
  value: TaskStatus;
  onChange: (next: TaskStatus, triggerEl: HTMLElement) => void;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; right: number; openUp: boolean } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const meta = TASK_STATUS_META[value];

  const updatePos = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const estHeight = 290;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < estHeight && rect.top > estHeight;
    setMenuPos({
      top: openUp ? rect.top - 6 : rect.bottom + 6,
      right: Math.max(8, window.innerWidth - rect.right),
      openUp,
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePos();
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        !(menuRef.current && menuRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onScrollOrResize = () => updatePos();
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [open, updatePos]);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Estado de ${taskTitle}`}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        style={{ backgroundColor: meta.bg, color: meta.fg }}
        className={`keep-light inline-flex items-center gap-1 rounded-full border border-black/10 font-extrabold cursor-pointer transition-opacity hover:opacity-90 ${
          compact ? "px-2.5 py-0.5 text-[10px]" : "px-2.5 py-1 text-[10px]"
        }`}
      >
        <span className="truncate max-w-[108px]">{meta.label}</span>
        <ChevronDown className={`size-3 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && menuPos && (
              <motion.div
                ref={menuRef}
                role="listbox"
                aria-label={`Cambiar estado de ${taskTitle}`}
                initial={{ opacity: 0, y: menuPos.openUp ? 4 : -4, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: menuPos.openUp ? 4 : -4, scale: 0.97 }}
                transition={{ duration: 0.14, ease: "easeOut" }}
                onClick={(e) => e.stopPropagation()}
                style={{
                  position: "fixed",
                  top: menuPos.top,
                  right: menuPos.right,
                  transform: menuPos.openUp ? "translateY(-100%)" : undefined,
                }}
                className="z-[130] w-44 overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-primary)] shadow-[0_20px_50px_-12px_rgba(0,0,0,0.45)]"
              >
                {[...STATUS_COLUMNS, "finalizada" as TaskStatus].map((status) => {
                  const sMeta = TASK_STATUS_META[status];
                  const active = status === value;
                  return (
                    <button
                      key={status}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        setOpen(false);
                        if (triggerRef.current) onChange(status, triggerRef.current);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-[11px] font-bold cursor-pointer transition-colors ${
                        active
                          ? "bg-[var(--ui-accent-soft,var(--bg-muted))] text-[var(--text-primary)]"
                          : "text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <span
                          className="size-2 shrink-0 rounded-full"
                          style={{ backgroundColor: sMeta.dot }}
                        />
                        <span className="truncate">{sMeta.label}</span>
                      </span>
                      {active && (
                        <Check className="size-3 shrink-0 text-[var(--ui-accent-ink,var(--text-primary))]" />
                      )}
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  );
}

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
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-[#E6E2D8] px-3 text-base focus:outline-none focus:border-[var(--text-primary)] focus:ring-0 focus-visible:outline-none"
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
    const list = scrollerRef.current;
    if (!list || disabled) return;

    const onScroll = schedule;
    list.addEventListener("scroll", onScroll, { passive: true });
    const observer = new ResizeObserver(schedule);
    observer.observe(list);
    return () => {
      list.removeEventListener("scroll", onScroll);
      observer.disconnect();
      if (frame.current !== null) window.cancelAnimationFrame(frame.current);
      frame.current = null;
    };
  }, [schedule, disabled]);

  const onHeight = useCallback(
    (index: number, height: number) => {
      const stableHeight = Math.min(Math.max(Math.round(height), 0), 3200);
      if (stableHeight <= 0) return;
      const heights = heightsRef.current;
      const prev = heights[index] ?? ESTIMATE_PX;
      if (Math.abs(prev - stableHeight) <= 1) return;
      const delta = stableHeight - prev;
      const el = scrollerRef.current;
      if (el && delta !== 0) {
        let offsetBefore = 0;
        for (let i = 0; i < index; i++) {
          offsetBefore += heights[i] || ESTIMATE_PX;
        }
        const itemBottom = offsetBefore + prev;
        if (itemBottom <= el.scrollTop) {
          el.scrollTop += delta;
        }
      }
      heights[index] = stableHeight;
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
    const publish = () => onHeight(index, node.offsetHeight);
    publish();
    const observer = new ResizeObserver(publish);
    observer.observe(node);
    return () => observer.disconnect();
  }, [index, onHeight]);

  return (
    <div ref={ref} className="pt-2.5 pb-2.5">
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
  variant = "note",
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
  variant?: "note" | "row";
  onToggleOpen: (taskId: string) => void;
  onStatus: (taskId: string, status: TaskStatus) => void;
  onToggleSubtask: (taskId: string, subtaskId: string) => void;
}) {
  const { members, updateTaskFields } = useAppStore();
  const priority = normalizeTaskPriority(task.priority);
  const paperTheme =
    priority === "alta"
      ? {
          bg: "#FFE3DC",
          border: "#E8B5AA",
          fold: "#F4B9AC",
          foldStroke: "#D99A8D",
          pinHead: "#DC2626",
          pinRing: "#991B1B",
        }
      : priority === "media"
        ? {
            bg: "#FEF2B6",
            border: "#E2CF76",
            fold: "#EAD574",
            foldStroke: "#CDB654",
            pinHead: "#1C1917",
            pinRing: "#44403C",
          }
        : {
            bg: "#E2F4E3",
            border: "#B7D7B9",
            fold: "#BEE2C1",
            foldStroke: "#97C59B",
            pinHead: "#15803D",
            pinRing: "#166534",
          };
  const palette = client ? CLIENT_PALETTES[client.palette] : CLIENT_PALETTES.amber;
  const doneSubs = task.subtasks.filter((subtask) => subtask.done).length;
  const rawPct =
    task.subtasks.length > 0
      ? (doneSubs / task.subtasks.length) * 100
      : task.status === "completada" || task.status === "finalizada"
        ? 100
        : task.progress
          ? task.progress
          : task.status === "en_revision"
            ? 80
            : task.status === "en_progreso"
              ? 55
              : 20;
  const pct = Math.round(Math.max(0, Math.min(100, rawPct)));
  const statusMeta = TASK_STATUS_META[task.status];
  const frontRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const [shellHeight, setShellHeight] = useState<number | null>(null);
  const [backHeight, setBackHeight] = useState<number | null>(null);
  const publicationStages = hasPublication(task) && task.status !== "finalizada";

  const measureKey = [
    compact,
    publicationStages,
    task.title,
    task.subtasks.length,
    task.status,
    task.assigneeIds.length,
  ].join("|");
  const measureKeyRef = useRef(measureKey);

  useEffect(() => {
    const t = window.setTimeout(() => setShellHeight(null), 0);
    return () => window.clearTimeout(t);
  }, [task.id]);

  useEffect(() => {
    if (measureKeyRef.current === measureKey) return;
    measureKeyRef.current = measureKey;
    if (!open) {
      const t = window.setTimeout(() => setShellHeight(null), 0);
      return () => window.clearTimeout(t);
    }
  }, [measureKey, open]);

  useLayoutEffect(() => {
    const el = frontRef.current;
    if (!el) return;
    if (open && shellHeight != null) return;
    const next = el.offsetHeight;
    if (next <= 0 || next >= 960) return;
    setShellHeight((prev) => (prev === next ? prev : next));
  }, [
    open,
    shellHeight,
    compact,
    publicationStages,
    task.id,
    task.title,
    task.subtasks.length,
    task.status,
    task.assigneeIds.length,
  ]);

  useLayoutEffect(() => {
    if (!open) return;
    const el = backRef.current;
    if (!el) return;
    const next = el.scrollHeight;
    if (next <= 0) return;
    setBackHeight((prev) => (prev === next ? prev : next));
  }, [open, task.id, task.title, task.subtasks.length, highlightComment, compact]);

  const flipReady = shellHeight != null;
  const flipHeight = open ? (backHeight ?? shellHeight) : shellHeight;
  const faceClip = "overflow-hidden rounded-[22px] backdrop-blur-xl";
  const edgeFront =
    "shadow-[0_0_0_1px_var(--border-subtle),0_14px_34px_-16px_rgba(0,0,0,0.42),inset_0_1px_0_rgba(255,255,255,0.28)]";
  const edgeBack =
    "shadow-[0_18px_38px_-16px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.22)]";

  const timeLabel =
    task.startTime && task.endTime
      ? `${task.startTime} – ${task.endTime}`
      : task.dueDate
        ? task.dueDate.slice(5)
        : null;

  if (variant === "row") {
    return (
      <motion.div
        id={`task-${task.id}`}
        data-open={open}
        {...edgeLightProps({
          style: {
            "--text-primary": "var(--text-primary)",
          } as React.CSSProperties,
        })}
        initial={enterIndex != null ? { opacity: 0.65, y: 3 } : false}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: MOTION_EASING.editorial }}
        className={`ui-edge-light ui-selectable-surface group/row relative min-w-0 rounded-2xl border bg-[var(--bg-surface)] transition-colors motion-safe:hover:-translate-y-0.5 ${
          open
            ? "border-[var(--border-strong)] shadow-md"
            : "border-[var(--border-subtle)] shadow-xs"
        }`}
      >
        <div
          role="button"
          tabIndex={0}
          aria-expanded={open}
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("button, select, option, input, a")) return;
            onToggleOpen(task.id);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              if ((e.target as HTMLElement).closest("button, select, input, a")) return;
              e.preventDefault();
              onToggleOpen(task.id);
            }
          }}
          className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3 cursor-pointer"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            {unread && (
              <span
                title="Sin leer"
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: "var(--ui-accent-ink, #141413)" }}
              />
            )}
            <span
              className="keep-light hidden sm:inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold"
              style={{
                backgroundColor: client ? palette.bg : paperTheme.bg,
                color: client ? palette.textOnPastel : "#1C1917",
              }}
            >
              <span
                className="size-1.5 rounded-full shrink-0"
                style={{ backgroundColor: palette.accent }}
              />
              <span className="max-w-[130px] truncate">{client?.name ?? "Interna"}</span>
            </span>
            <h3 className="min-w-0 flex-1 truncate text-[13.5px] font-bold text-[var(--text-primary)] tracking-tight">
              {task.title}
            </h3>
            {timeLabel && (
              <span className="hidden md:inline-flex shrink-0 items-center gap-1 font-mono text-[10.5px] text-[var(--text-muted)]">
                <Clock className="w-2.5 h-2.5" /> {timeLabel}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <TaskPriorityBadge priority={task.priority} taskId={task.id} editable />
            <div className="hidden lg:flex items-center gap-1.5 w-20">
              <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--bg-muted)]">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${pct}%`, backgroundColor: palette.accent }}
                />
              </div>
              <span className="text-[10px] font-mono font-bold text-[var(--text-muted)] tabular-nums">
                {pct}%
              </span>
            </div>
            <AvatarStack members={taskMembers} max={2} size="xs" />
            {(!hasPublication(task) || task.status === "finalizada") && (
              <TaskStatusSelect
                compact
                taskTitle={task.title}
                value={task.status}
                onChange={(status, el) => {
                  onStatus(task.id, status);
                  sparkleOnCompletion(el, status);
                }}
              />
            )}
            <button
              type="button"
              aria-expanded={open}
              aria-label={open ? "Contraer tarea" : "Expandir tarea"}
              onClick={() => onToggleOpen(task.id)}
              className={`grid size-7 shrink-0 place-items-center rounded-full border transition-colors cursor-pointer ${
                open
                  ? "bg-[var(--ui-action-bg,#141413)] text-[var(--ui-action-text,#ffffff)] border-transparent"
                  : "border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 text-[var(--text-primary)] hover:border-[var(--border-strong)]"
              }`}
            >
              <motion.span
                animate={{ rotate: open ? 45 : 0 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="inline-flex"
              >
                <Plus className="w-3.5 h-3.5" />
              </motion.span>
            </button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {open && (
            <motion.div
              key="row-detail"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="border-t border-[var(--border-subtle)] px-4 pb-3.5 pt-3 space-y-2.5">
                {task.description && (
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)] whitespace-pre-wrap">
                    {task.description}
                  </p>
                )}
                {task.subtasks.length > 0 && (
                  <div className="space-y-1">
                    {task.subtasks.map((subtask) => (
                      <button
                        key={subtask.id}
                        type="button"
                        onClick={() => onToggleSubtask(task.id, subtask.id)}
                        className="flex w-full items-center gap-2 text-left text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <span
                          className={`flex size-3.5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                            subtask.done
                              ? "bg-[var(--text-primary)] border-[var(--text-primary)] text-[var(--bg-surface)]"
                              : "border-[var(--border-strong)]"
                          }`}
                        >
                          {subtask.done && <Check className="size-2.5 stroke-[3]" />}
                        </span>
                        <span className={subtask.done ? "line-through opacity-55" : ""}>
                          {subtask.title}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                <DriveLinks
                  key={`drive-${task.id}`}
                  value={task.driveRefs}
                  onChange={(driveRefs) => updateTaskFields(task.id, { driveRefs })}
                />
                <PinterestPinLinks
                  key={`pin-${task.id}`}
                  value={task.driveRefs}
                  onChange={(driveRefs) => updateTaskFields(task.id, { driveRefs })}
                />
                <ShareTaskToTeamChat task={task} />
                <TaskThread taskId={task.id} highlightComment={highlightComment} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    );
  }

  const backDetails = (
    <>
      {readIds.length > 0 && (
        <p className="text-[10px] text-[var(--text-muted)]">
          Visto por:{" "}
          {readIds
            .map((uid) => members.find((member) => member.id === uid)?.name)
            .filter(Boolean)
            .join(", ")}
        </p>
      )}
      <StatusAttribution task={task} members={members} creator />
      <DriveLinks
        key={`drive-${task.id}`}
        value={task.driveRefs}
        onChange={(driveRefs) => updateTaskFields(task.id, { driveRefs })}
      />
      <PinterestPinLinks
        key={`pin-${task.id}`}
        value={task.driveRefs}
        onChange={(driveRefs) => updateTaskFields(task.id, { driveRefs })}
      />
      <ShareTaskToTeamChat task={task} />
      <TaskThread taskId={task.id} highlightComment={highlightComment} />
    </>
  );

  return (
    <div
      id={`task-${task.id}`}
      data-open={open}
      data-task-card-shell=""
      style={flipReady && flipHeight != null ? { height: flipHeight } : undefined}
      className="task-card-flip-shell group/card relative min-w-0 rounded-[22px]"
    >
      <div
        className="task-card-flip-stage h-full w-full"
        style={flipReady && flipHeight != null ? { height: flipHeight } : undefined}
      >
        <div className="task-card-flip-inner h-full w-full" data-flipped={open ? "true" : "false"}>
          <div
            className="task-card-face task-card-face--back rounded-[22px] shadow-[0_0_0_1px_var(--border-strong)]"
            aria-hidden={!open}
          >
            <div
              ref={backRef}
              onClick={(e) => {
                if ((e.target as HTMLElement).closest("button, a, input, select, textarea, [role='option'], [role='listbox']")) return;
                onToggleOpen(task.id);
              }}
              className={`relative flex h-full min-w-0 cursor-pointer flex-col overflow-y-auto ${faceClip} bg-[var(--bg-surface)]/85 ${edgeBack} ${
                compact ? "p-3.5" : "p-4"
              }`}
            >
              <span
                aria-hidden
                className="pointer-events-none absolute inset-0 overflow-hidden rounded-[22px]"
              >
                <span
                  className="absolute -left-10 -bottom-10 size-28 rounded-full opacity-20 blur-2xl"
                  style={{ backgroundColor: palette.accent }}
                />
              </span>
              <div className="relative z-10 mb-2.5 flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
                <div className="min-w-0">
                  <p className="text-[9.5px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                    Detalles & hilo
                  </p>
                  <p className="truncate text-xs font-extrabold text-[var(--text-primary)]">
                    {task.title}
                  </p>
                </div>
                <span className="shrink-0 text-[9.5px] font-semibold text-[var(--text-muted)]">
                  Clic para volver
                </span>
              </div>
              <div className="relative z-10 space-y-2">{backDetails}</div>
            </div>
          </div>

                {/* CARA FRONTAL — Liquid Glass (clic en cualquier lado no-botón para girar) */}
                <div
                  ref={frontRef}
                  aria-hidden={open}
              onClick={(e) => {
                if ((e.target as HTMLElement).closest("button, a, input, select, textarea, [role='option'], [role='listbox']")) return;
                onToggleOpen(task.id);
              }}
              onPointerEnter={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                e.currentTarget.style.setProperty("--gl-x", `${e.clientX - rect.left}px`);
                e.currentTarget.style.setProperty("--gl-y", `${e.clientY - rect.top}px`);
              }}
              onPointerMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                e.currentTarget.style.setProperty("--gl-x", `${e.clientX - rect.left}px`);
                e.currentTarget.style.setProperty("--gl-y", `${e.clientY - rect.top}px`);
              }}
              style={flipReady ? { height: shellHeight } : undefined}
              className={`task-card-face task-card-face--front relative flex min-w-0 cursor-pointer flex-col ${faceClip} bg-[var(--bg-surface)]/75 ${edgeFront} transition-[box-shadow] duration-200 group-hover/card:shadow-[0_0_0_1px_var(--border-strong),0_14px_34px_-16px_rgba(0,0,0,0.42),inset_0_1px_0_rgba(255,255,255,0.28)] ${
                flipReady ? "h-full" : ""
              } ${compact ? "p-3.5 space-y-2" : "p-4 space-y-3"}`}
            >
          {/* Halo líquido sutil con color del cliente / prioridad */}
          <span
            aria-hidden
            className="pointer-events-none absolute -right-10 -top-10 z-0 size-28 rounded-full opacity-25 blur-2xl transition-opacity duration-300 group-hover/card:opacity-40"
            style={{ backgroundColor: palette.accent }}
          />
      {/* Top header: Client + badges + rotating ImpactRail arrow button */}
      <div className="relative z-10 flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
          {unread && (
            <span
              title="Sin leer"
              className="w-2 h-2 rounded-full shrink-0 shadow-[0_0_6px_currentColor]"
              style={{ backgroundColor: "var(--ui-accent-ink)", color: "var(--ui-accent-ink)" }}
            />
          )}
          <span
            className="keep-light inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold truncate"
            style={{
              backgroundColor: client ? palette.bg : "var(--ui-accent-soft)",
              color: client ? palette.textOnPastel : "var(--ui-accent-ink)",
            }}
          >
            <span
              className="size-1.5 rounded-full shrink-0"
              style={{ backgroundColor: palette.accent }}
            />
            <span className="truncate">{client?.name ?? "Interna"}</span>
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
      </div>

      {/* Time/Category metadata + Title */}
      <div className="space-y-1">
        <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
          <span>{task.category}</span>
          {timeLabel && (
            <span className="inline-flex items-center gap-1 font-mono normal-case text-[10.5px]">
              · <Clock className="w-2.5 h-2.5" /> {timeLabel}
            </span>
          )}
        </div>
        <h3 className="text-[14.5px] font-extrabold text-[var(--text-primary,#141413)] leading-snug break-words tracking-tight">
          {task.title}
        </h3>
      </div>

      {/* Subtasks quick-checks */}
      {task.subtasks.length > 0 && (
        <div className="space-y-1">
          {task.subtasks.slice(0, 2).map((subtask) => (
            <button
              key={subtask.id}
              type="button"
              onClick={() => onToggleSubtask(task.id, subtask.id)}
              className="w-full flex items-center gap-2 text-left text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <motion.span
                animate={{ scale: subtask.done ? [1, 1.2, 1] : 1 }}
                transition={MOTION_SPRINGS.tactile}
                className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                  subtask.done
                    ? "bg-[var(--text-primary)] border-[var(--text-primary)] text-[var(--bg-surface)]"
                    : "border-[var(--border-strong)]"
                }`}
              >
                {subtask.done && <Check className="w-2.5 h-2.5 stroke-[3]" />}
              </motion.span>
              <span className={subtask.done ? "line-through opacity-55" : ""}>{subtask.title}</span>
            </button>
          ))}
        </div>
      )}

      {/* Segmented / fluid progress bar + percentage */}
      <div className="flex items-center gap-2.5">
        <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--bg-muted)]">
          <motion.div
            initial={enterIndex == null ? false : { width: 0 }}
            animate={{ width: `${pct}%` }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="h-full rounded-full"
            style={{ backgroundColor: palette.accent }}
          />
        </div>
        <span className="text-[10.5px] font-extrabold font-mono tabular-nums text-[var(--text-secondary)] shrink-0">
          {pct}%
        </span>
      </div>

      <div className={`relative z-10 space-y-2 ${flipReady ? "mt-auto" : ""}`}>
        {/* Sculpted bottom pill bar: Avatars + Take + Status pill */}
        <div className="relative flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 border-t border-[var(--border-subtle)]/55 pt-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <AvatarStack members={taskMembers} max={3} size="xs" />
            <TakeTaskButton taskId={task.id} assigneeIds={task.assigneeIds} size="compact" />
          </div>
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {(!hasPublication(task) || task.status === "finalizada") && (
              <TaskStatusSelect
                taskTitle={task.title}
                value={task.status}
                onChange={(status, el) => {
                  onStatus(task.id, status);
                  sparkleOnCompletion(el, status);
                }}
              />
            )}
            <button
              type="button"
              aria-expanded={open}
              onClick={() => onToggleOpen(task.id)}
              title={open ? "Ocultar hilo" : "Comentar / Ver detalles"}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-muted)]/55 hover:border-[var(--border-strong)] px-2 py-1 text-[10px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
            >
              <MessageSquare className="w-3 h-3" />
              {readIds.length > 0 && (
                <span className="inline-flex items-center gap-0.5 tabular-nums">
                  <Eye className="w-2.5 h-2.5 opacity-70" />
                  {readIds.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {publicationStages && (
          <div className="grid grid-cols-2 gap-1.5">
            <StageSelect
              stage="production"
              task={task}
              members={members}
              patch={(patch) => updateTaskFields(task.id, patch)}
            />
            <StageSelect
              stage="publication"
              task={task}
              members={members}
              patch={(patch) => updateTaskFields(task.id, patch)}
            />
          </div>
        )}
      </div>

          {/* Reflejo especular: capa superior para que llegue al borde inferior */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 z-20 rounded-[22px] opacity-0 mix-blend-soft-light transition-opacity duration-300 group-hover/card:opacity-100"
            style={{
              background:
                "radial-gradient(260px circle at var(--gl-x, 50%) var(--gl-y, 50%), rgba(255,255,255,0.28), transparent 65%)",
            }}
          />
              </div>
        </div>
      </div>
    </div>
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
          : "h-full min-h-0 snap-start lg:w-[300px] xl:w-[320px] 2xl:w-[336px]"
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
            ? "px-3 pt-2 pb-3 overflow-x-hidden"
            : "task-column-scroller min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain px-3 pt-2 pb-3"
        }
        aria-label={meta.label}
      >
        {(() => {
          const openIndex = openTaskId
            ? tasks.findIndex((t) => t.id === openTaskId)
            : -1;
          const siblingStyle = (index: number): React.CSSProperties | undefined => {
            if (openIndex < 0 || index === openIndex) return undefined;
            if (index > openIndex) {
              return {
                transform: "translateY(14px)",
                opacity: 0.45,
                transition:
                  "transform 340ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms ease",
              };
            }
            return {
              opacity: 0.55,
              transition:
                "transform 340ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms ease",
            };
          };
          const renderCard = (task: TaskItem, index: number) => {
            const readIds = taskReads[task.id] ?? [];
            return (
              <div
                style={
                  siblingStyle(index) ?? {
                    transform: "translateY(0px)",
                    opacity: 1,
                    transition:
                      "transform 340ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms ease",
                  }
                }
              >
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
              </div>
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
