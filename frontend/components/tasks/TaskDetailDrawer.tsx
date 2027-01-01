"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Calendar, MailOpen, Tag, Users, X } from "lucide-react";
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
import { TaskSubtasksCard } from "./TaskSubtasksCard";
import { TaskActivityFeed } from "./TaskActivityFeed";
import { TaskActivityComposer } from "./TaskActivityComposer";

interface TaskDetailDrawerProps {
  task: TaskItem | null;
  open: boolean;
  onClose: () => void;
  /** Slots opcionales para Etapa 3 (Enviar a Planificador / Discutir en Chat). */
  extraActions?: React.ReactNode;
}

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

  const [comments, setComments] = useState<TaskCommentRecord[]>([]);
  const [loadedTaskId, setLoadedTaskId] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<TaskCommentRecord | null>(null);
  const loading = Boolean(open && task?.id && loadedTaskId !== task.id);
  const activeReplyTo = replyTo && task?.id && replyTo.taskId === task.id ? replyTo : null;

  useEffect(() => {
    if (!open || !task?.id) return;
    const taskId = task.id;
    let cancelled = false;
    markTaskRead(taskId);
    fetch(`/api/tasks/${encodeURIComponent(taskId)}/comments`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; comments?: TaskCommentRecord[] } | null) => {
        if (cancelled) return;
        if (data?.ok && Array.isArray(data.comments)) {
          setComments(data.comments);
        } else {
          setComments([]);
        }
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
  }, [open, task?.id, markTaskRead]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !task || typeof document === "undefined") return null;

  const client = task.clientId ? clients.find((c) => c.id === task.clientId) : undefined;
  const assignees = members.filter((m) => task.assigneeIds?.includes(m.id));
  const statusMeta = TASK_STATUS_META[task.status];
  const priorityMeta = TASK_PRIORITY_META[task.priority];

  const postSystemEvent = async (kind: TaskCommentKind, body: string) => {
    try {
      const res = await fetch(`/api/tasks/${encodeURIComponent(task.id)}/comments`, {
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
    if (nextStatus === task.status) return;
    const fromLabel = TASK_STATUS_META[task.status]?.label ?? task.status;
    const toLabel = TASK_STATUS_META[nextStatus]?.label ?? nextStatus;
    updateTaskStatus(task.id, nextStatus);
    void postSystemEvent("status_change", `cambió el estado: ${fromLabel} → ${toLabel}`);
  };

  const handleToggleSubtask = (subtaskId: string) => {
    const target = task.subtasks.find((s) => s.id === subtaskId);
    toggleSubtask(task.id, subtaskId);
    const nextSubtasks = task.subtasks.map((s) =>
      s.id === subtaskId ? { ...s, done: !s.done } : s
    );
    updateTaskFields(task.id, {
      progress: computeSubtaskProgress(nextSubtasks, task.progress),
    });
    if (target) {
      void postSystemEvent(
        "subtask",
        target.done ? `reabrió «${target.title}»` : `completó «${target.title}»`
      );
    }
  };

  const handleAddSubtask = (title: string) => {
    const nextSubtasks = [
      ...task.subtasks,
      { id: `st-${crypto.randomUUID().slice(0, 8)}`, title, done: false },
    ];
    updateTaskFields(task.id, {
      subtasks: nextSubtasks,
      progress: computeSubtaskProgress(nextSubtasks, task.progress),
    });
  };

  const handleRemoveSubtask = (subtaskId: string) => {
    const nextSubtasks = task.subtasks.filter((s) => s.id !== subtaskId);
    updateTaskFields(task.id, {
      subtasks: nextSubtasks,
      progress: computeSubtaskProgress(nextSubtasks, task.progress),
    });
  };

  const handleSubmitComment = async (payload: {
    body: string;
    kind: TaskCommentKind;
    replyToId: string | null;
    attachments: TaskAttachment[];
  }) => {
    const res = await fetch(`/api/tasks/${encodeURIComponent(task.id)}/comments`, {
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
    const res = await fetch(`/api/tasks/${encodeURIComponent(task.id)}/comments`, {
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
    const res = await fetch(`/api/tasks/${encodeURIComponent(task.id)}/comments`, {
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
    const res = await fetch(
      `/api/tasks/${encodeURIComponent(task.id)}/comments?commentId=${encodeURIComponent(commentId)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    }
  };

  const dateLabel = task.dueDate
    ? task.dueDate.slice(0, 10)
    : `${task.planYear}-${String(task.planMonth + 1).padStart(2, "0")}-${String(
        task.planDay
      ).padStart(2, "0")}`;

  return createPortal(
    <aside
      data-task-drawer="true"
      aria-label={`Detalle de ${task.title}`}
      className="fixed inset-y-0 right-0 z-[90] flex w-full max-w-[440px] flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] ui-panel shadow-[-12px_0_40px_rgba(0,0,0,0.18)] lg:top-[var(--topbar-h,0px)]"
    >
      {/* Header compacto */}
      <header className="flex shrink-0 items-start justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          <h2 className="font-editorial text-base font-bold leading-snug text-[var(--text-primary)] line-clamp-2">
            {task.title}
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
            onClick={() => markTaskRead(task.id)}
            title="Marcar como leída"
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <MailOpen className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar panel de tarea"
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="size-3.5" />
          </button>
        </div>
      </header>

      {/* Body scrolleable en 1 columna (estilo sidebar Editor del Planificador) */}
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-y-contain p-4">
        {/* Propiedades compactas */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                Estado
              </span>
              <select
                value={task.status}
                onChange={(e) => handleStatusChange(e.target.value as TaskStatus)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs font-bold text-[var(--text-primary)] focus:outline-none"
              >
                {(Object.keys(TASK_STATUS_META) as TaskStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {TASK_STATUS_META[st].label}
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-1">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-[var(--text-muted)]">
                <Calendar className="size-3" /> Fecha
              </span>
              <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs font-bold tabular-nums text-[var(--text-primary)]">
                {dateLabel}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-muted)]">
              <Tag className="size-3" />
              <strong className="text-[var(--text-primary)]">{task.category || "General"}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
              <Users className="size-3" />
              {assignees.length > 0 ? (
                <AvatarStack members={assignees} max={4} size="xs" />
              ) : (
                <span>Sin asignar</span>
              )}
            </span>
          </div>
        </section>

        {/* Brief fijo */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 space-y-1">
          <h3 className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
            Brief / Descripción
          </h3>
          {task.description?.trim() ? (
            <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--text-primary)]">
              {task.description}
            </p>
          ) : (
            <p className="text-xs italic text-[var(--text-muted)]">
              Sin descripción cargada.
            </p>
          )}
        </section>

        {/* Subtareas + progreso automático */}
        <TaskSubtasksCard
          subtasks={task.subtasks ?? []}
          fallbackProgress={task.progress ?? 0}
          onToggle={handleToggleSubtask}
          onAdd={handleAddSubtask}
          onRemove={handleRemoveSubtask}
        />

        {/* Acciones rápidas (Planificador / Chat) */}
        {extraActions && (
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
            {extraActions}
          </section>
        )}

        {/* Actividad */}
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

      {/* Composer fijo al pie de la sidebar */}
      <div className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
        <TaskActivityComposer
          taskId={task.id}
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
    </aside>,
    document.body
  );
}
