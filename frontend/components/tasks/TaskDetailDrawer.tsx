"use client";

import React, { useEffect, useState } from "react";
import { Calendar, ChevronDown, ChevronUp, MailOpen, Tag, Users, X } from "lucide-react";
import { useAppStore } from "@/lib/store";
import {
  TASK_PRIORITY_META,
  TASK_STATUS_META,
  type TaskItem,
  type TaskStatus,
} from "@/lib/types";
import {
  computeSubtaskProgress,
  type TaskAttachment,
  type TaskCommentKind,
  type TaskCommentRecord,
} from "@/lib/tasks/activityTypes";
import { AvatarStack } from "@/components/ui/AvatarStack";
import { FluidDrawer } from "@/components/ui/FluidDrawer";
import { TaskSubtasksCard } from "./TaskSubtasksCard";
import { TaskActivityFeed } from "./TaskActivityFeed";
import { TaskActivityComposer } from "./TaskActivityComposer";

interface TaskDetailDrawerProps {
  task: TaskItem | null;
  open: boolean;
  onClose: () => void;
  /** Slots opcionales para acciones rápidas (Enviar a Planificador / Compartir en Equipo). */
  extraActions?: React.ReactNode;
}

/**
 * Sidebar WorkHub de tarea reutilizando `FluidDrawer` (misma física squishy en sólido
 * y líquida en Liquid Glass que Historial, Notificaciones y Nueva tarea).
 * Da prioridad vertical al hilo de Actividad con lazy load y composer fijo al pie.
 */
export function TaskDetailDrawer({
  task,
  open,
  onClose,
  extraActions,
}: TaskDetailDrawerProps) {
  const {
    clients,
    members,
    currentUserId,
    updateTaskStatus,
    updateTaskFields,
    toggleSubtask,
    markTaskRead,
  } = useAppStore();

  const [cachedTask, setCachedTask] = useState<TaskItem | null>(task);
  if (task && task !== cachedTask) {
    setCachedTask(task);
  }
  const activeTask = task ?? cachedTask;

  const [comments, setComments] = useState<TaskCommentRecord[]>([]);
  const [loadedTaskId, setLoadedTaskId] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<TaskCommentRecord | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);

  const loading = Boolean(open && activeTask?.id && loadedTaskId !== activeTask.id);
  const activeReplyTo =
    replyTo && activeTask?.id && replyTo.taskId === activeTask.id ? replyTo : null;

  useEffect(() => {
    if (!open || !activeTask?.id) return;
    const taskId = activeTask.id;
    let cancelled = false;
    markTaskRead(taskId);
    fetch(`/api/tasks/${encodeURIComponent(taskId)}/comments`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; comments?: TaskCommentRecord[] } | null) => {
        if (cancelled) return;
        setComments(data?.ok && Array.isArray(data.comments) ? data.comments : []);
        setLoadedTaskId(taskId);
      })
      .catch(() => {
        if (!cancelled) {
          setComments([]);
          setLoadedTaskId(taskId);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, activeTask?.id, markTaskRead]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const client = activeTask?.clientId
    ? clients.find((c) => c.id === activeTask.clientId)
    : undefined;
  const assignees = activeTask
    ? members.filter((m) => activeTask.assigneeIds?.includes(m.id))
    : [];
  const statusMeta = activeTask ? TASK_STATUS_META[activeTask.status] : null;
  const priorityMeta = activeTask ? TASK_PRIORITY_META[activeTask.priority] : null;

  const postSystemEvent = async (kind: TaskCommentKind, body: string) => {
    if (!activeTask) return;
    try {
      const res = await fetch(`/api/tasks/${encodeURIComponent(activeTask.id)}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, body }),
      });
      const data = (await res.json()) as { ok?: boolean; comment?: TaskCommentRecord };
      if (res.ok && data.ok && data.comment) {
        setComments((prev) => [...prev, data.comment!]);
      }
    } catch {
      /* silencioso */
    }
  };

  const handleStatusChange = (nextStatus: TaskStatus) => {
    if (!activeTask || nextStatus === activeTask.status) return;
    const fromLabel = TASK_STATUS_META[activeTask.status]?.label ?? activeTask.status;
    const toLabel = TASK_STATUS_META[nextStatus]?.label ?? nextStatus;
    updateTaskStatus(activeTask.id, nextStatus);
    void postSystemEvent("status_change", `cambió el estado: ${fromLabel} → ${toLabel}`);
  };

  const handleToggleSubtask = (subtaskId: string) => {
    if (!activeTask) return;
    const target = activeTask.subtasks.find((s) => s.id === subtaskId);
    toggleSubtask(activeTask.id, subtaskId);
    const nextSubtasks = activeTask.subtasks.map((s) =>
      s.id === subtaskId ? { ...s, done: !s.done } : s
    );
    updateTaskFields(activeTask.id, {
      progress: computeSubtaskProgress(nextSubtasks, activeTask.progress),
    });
    if (target) {
      void postSystemEvent(
        "subtask",
        target.done ? `reabrió «${target.title}»` : `completó «${target.title}»`
      );
    }
  };

  const handleAddSubtask = (title: string) => {
    if (!activeTask) return;
    const nextSubtasks = [
      ...activeTask.subtasks,
      { id: `st-${crypto.randomUUID().slice(0, 8)}`, title, done: false },
    ];
    updateTaskFields(activeTask.id, {
      subtasks: nextSubtasks,
      progress: computeSubtaskProgress(nextSubtasks, activeTask.progress),
    });
  };

  const handleRemoveSubtask = (subtaskId: string) => {
    if (!activeTask) return;
    const nextSubtasks = activeTask.subtasks.filter((s) => s.id !== subtaskId);
    updateTaskFields(activeTask.id, {
      subtasks: nextSubtasks,
      progress: computeSubtaskProgress(nextSubtasks, activeTask.progress),
    });
  };

  const handleSubmitComment = async (payload: {
    body: string;
    kind: TaskCommentKind;
    replyToId: string | null;
    attachments: TaskAttachment[];
  }) => {
    if (!activeTask) return false;
    const res = await fetch(`/api/tasks/${encodeURIComponent(activeTask.id)}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { ok?: boolean; comment?: TaskCommentRecord };
    if (res.ok && data.ok && data.comment) {
      setComments((prev) => [...prev, data.comment!]);
      return true;
    }
    return false;
  };

  const handleToggleReaction = async (commentId: string, emoji: string) => {
    if (!activeTask) return;
    const res = await fetch(`/api/tasks/${encodeURIComponent(activeTask.id)}/comments`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ commentId, toggleReaction: emoji }),
    });
    const data = (await res.json()) as { ok?: boolean; comment?: TaskCommentRecord };
    if (res.ok && data.ok && data.comment) {
      setComments((prev) => prev.map((c) => (c.id === commentId ? data.comment! : c)));
    }
  };

  const handleEditComment = async (commentId: string, body: string) => {
    if (!activeTask) return;
    const res = await fetch(`/api/tasks/${encodeURIComponent(activeTask.id)}/comments`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ commentId, body }),
    });
    const data = (await res.json()) as { ok?: boolean; comment?: TaskCommentRecord };
    if (res.ok && data.ok && data.comment) {
      setComments((prev) => prev.map((c) => (c.id === commentId ? data.comment! : c)));
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!activeTask) return;
    const res = await fetch(
      `/api/tasks/${encodeURIComponent(activeTask.id)}/comments?commentId=${encodeURIComponent(commentId)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    }
  };

  const dateLabel = activeTask
    ? activeTask.dueDate
      ? activeTask.dueDate.slice(0, 10)
      : `${activeTask.planYear}-${String(activeTask.planMonth + 1).padStart(2, "0")}-${String(
          activeTask.planDay
        ).padStart(2, "0")}`
    : "";

  const subtasksDone = activeTask?.subtasks.filter((s) => s.done).length ?? 0;
  const subtasksTotal = activeTask?.subtasks.length ?? 0;

  return (
    <FluidDrawer
      open={Boolean(open && activeTask)}
      onClose={onClose}
      ariaLabel={activeTask ? `Detalle de ${activeTask.title}` : "Detalle de tarea"}
      closeAriaLabel="Cerrar panel de tarea"
      maxWidthClassName="sm:max-w-[44rem] lg:max-w-[46rem]"
      modal={false}
      pushLayout={true}
      zIndexClassName="z-[90]"
      dataAttributes={{ "data-task-drawer": "true" }}
      panelClassName="flex flex-col overflow-hidden"
    >
      {activeTask && statusMeta && priorityMeta ? (
        <div className="flex h-full min-h-0 flex-col">
          {/* Header compacto con alto contraste en todos los themes y Liquid Glass */}
          <header className="flex shrink-0 items-start justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
            <div className="min-w-0 flex-1 space-y-1.5">
              <h2 className="font-editorial text-base font-bold leading-snug text-[var(--text-primary)] line-clamp-2">
                {activeTask.title}
              </h2>
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className="keep-light rounded-full px-2 py-0.5 text-[10px] font-bold"
                  style={{ backgroundColor: statusMeta.bg, color: statusMeta.fg }}
                >
                  {statusMeta.label}
                </span>
                <span
                  className="keep-light rounded-full px-2 py-0.5 text-[10px] font-bold"
                  style={{ backgroundColor: priorityMeta.bg, color: priorityMeta.fg }}
                >
                  {priorityMeta.label}
                </span>
                {client && (
                  <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
                    {client.name}
                  </span>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => markTaskRead(activeTask.id)}
                title="Marcar como leída"
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
              >
                <MailOpen className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar panel de tarea"
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </header>

          {/* Barra compacta de propiedades + toggle de detalles (da más espacio a Actividad) */}
          <div className="shrink-0 space-y-2 border-b border-[var(--border-subtle)] px-4 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <select
                aria-label="Cambiar estado de la tarea"
                value={activeTask.status}
                onChange={(e) => handleStatusChange(e.target.value as TaskStatus)}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs font-bold text-[var(--text-primary)] focus:outline-none"
              >
                {(Object.keys(TASK_STATUS_META) as TaskStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {TASK_STATUS_META[st].label}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-2 text-[11px] font-semibold text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Calendar className="size-3" /> {dateLabel}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Tag className="size-3" /> {activeTask.category || "General"}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users className="size-3" />
                  {assignees.length > 0 ? (
                    <AvatarStack members={assignees} max={3} size="xs" />
                  ) : (
                    "—"
                  )}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setDetailsOpen((v) => !v)}
              aria-expanded={detailsOpen}
              className="flex w-full items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3 py-1.5 text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
            >
              <span>
                Brief, subtareas ({subtasksDone}/{subtasksTotal}) y acciones
              </span>
              {detailsOpen ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
            </button>

            {detailsOpen && (
              <div className="space-y-2.5 pt-1">
                {activeTask.description?.trim() ? (
                  <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5">
                    <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--text-primary)]">
                      {activeTask.description}
                    </p>
                  </section>
                ) : (
                  <p className="text-[11px] italic text-[var(--text-muted)] px-1">
                    Sin brief cargado.
                  </p>
                )}

                <TaskSubtasksCard
                  subtasks={activeTask.subtasks ?? []}
                  fallbackProgress={activeTask.progress ?? 0}
                  onToggle={handleToggleSubtask}
                  onAdd={handleAddSubtask}
                  onRemove={handleRemoveSubtask}
                />

                {extraActions && (
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5">
                    {extraActions}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Actividad ocupa todo el espacio vertical libre */}
          <div className="flex min-h-0 flex-1 flex-col p-4 pb-2">
            <TaskActivityFeed
              comments={comments}
              currentUserId={currentUserId ?? ""}
              loading={loading}
              onReply={(c) => setReplyTo(c)}
              onToggleReaction={handleToggleReaction}
              onEdit={handleEditComment}
              onDelete={handleDeleteComment}
            />
          </div>

          {/* Composer fijo al pie */}
          <div className="shrink-0 border-t border-[var(--border-subtle)] p-3">
            <TaskActivityComposer
              taskId={activeTask.id}
              replyTo={
                activeReplyTo
                  ? {
                      id: activeReplyTo.id,
                      authorName: activeReplyTo.authorName,
                      body: activeReplyTo.body,
                    }
                  : null
              }
              onCancelReply={() => setReplyTo(null)}
              onSubmit={handleSubmitComment}
            />
          </div>
        </div>
      ) : null}
    </FluidDrawer>
  );
}
