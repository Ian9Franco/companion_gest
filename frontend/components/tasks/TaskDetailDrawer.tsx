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
    <div
      role="dialog"
      aria-modal="true"
      aria-label={task.title}
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-3 backdrop-blur-xs md:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-[26px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
      >
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div className="min-w-0 flex-1 space-y-1">
            <h2 className="font-editorial text-lg font-bold text-[var(--text-primary)] truncate">
              {task.title}
            </h2>
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="keep-light rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                style={{ backgroundColor: statusMeta.bg, color: statusMeta.fg }}
              >
                {statusMeta.label}
              </span>
              <span
                className="keep-light rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                style={{ backgroundColor: priorityMeta.bg, color: priorityMeta.fg }}
              >
                {priorityMeta.label}
              </span>
              {client && (
                <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
                  {client.name}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => markTaskRead(task.id)}
              title="Marcar como leída"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <MailOpen className="size-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar detalle de tarea"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="size-4" />
            </button>
          </div>
        </header>

        {/* Body 2 columnas */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 lg:grid-cols-[minmax(0,2fr)_minmax(250px,1fr)]">
          {/* Izquierda: Brief fijo + Subtareas + Actividad + Composer */}
          <div className="flex min-w-0 flex-col gap-4">
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 space-y-1.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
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

            <TaskSubtasksCard
              subtasks={task.subtasks ?? []}
              fallbackProgress={task.progress ?? 0}
              onToggle={handleToggleSubtask}
              onAdd={handleAddSubtask}
              onRemove={handleRemoveSubtask}
            />

            <TaskActivityFeed
              comments={comments}
              currentUserId={currentUserId ?? ""}
              loading={loading}
              onReply={(c) => setReplyTo(c)}
              onToggleReaction={handleToggleReaction}
              onEdit={handleEditComment}
              onDelete={handleDeleteComment}
            />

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

          {/* Derecha: Propiedades fijas */}
          <aside className="space-y-3">
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 space-y-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                Propiedades
              </h3>

              <label className="block space-y-1">
                <span className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                  Estado
                </span>
                <select
                  value={task.status}
                  onChange={(e) => handleStatusChange(e.target.value as TaskStatus)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-bold text-[var(--text-primary)] focus:outline-none"
                >
                  {(Object.keys(TASK_STATUS_META) as TaskStatus[]).map((st) => (
                    <option key={st} value={st}>
                      {TASK_STATUS_META[st].label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)] font-semibold">
                  <Calendar className="size-3.5" /> Fecha
                </span>
                <span className="font-bold tabular-nums text-[var(--text-primary)]">
                  {dateLabel}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)] font-semibold">
                  <Tag className="size-3.5" /> Servicio
                </span>
                <span className="font-bold text-[var(--text-primary)]">
                  {task.category || "General"}
                </span>
              </div>

              <div className="space-y-1.5 pt-1 border-t border-[var(--border-subtle)]">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase text-[var(--text-muted)]">
                  <Users className="size-3.5" /> Asignados
                </span>
                {assignees.length > 0 ? (
                  <AvatarStack members={assignees} max={5} size="sm" />
                ) : (
                  <p className="text-[11px] text-[var(--text-muted)]">Sin asignar</p>
                )}
              </div>
            </section>

            {extraActions && (
              <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 space-y-2">
                {extraActions}
              </section>
            )}
          </aside>
        </div>
      </div>
    </div>,
    document.body
  );
}
