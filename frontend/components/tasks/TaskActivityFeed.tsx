"use client";

import React, { useMemo, useState } from "react";
import { Check, Pencil, Reply, ThumbsUp, Trash2, X } from "lucide-react";
import {
  isSystemTaskComment,
  type TaskCommentKind,
  type TaskCommentRecord,
} from "@/lib/tasks/activityTypes";

type ActivityFilter = "all" | "comments" | "changes";

const INITIAL_COMMENTS_BATCH = 15;
const COMMENTS_BATCH_STEP = 15;

interface TaskActivityFeedProps {
  comments: TaskCommentRecord[];
  currentUserId: string;
  loading?: boolean;
  onReply: (comment: TaskCommentRecord) => void;
  onToggleReaction: (commentId: string, emoji: string) => Promise<void>;
  onEdit: (commentId: string, body: string) => Promise<void>;
  onDelete: (commentId: string) => Promise<void>;
}

const KIND_BADGE: Partial<Record<TaskCommentKind, { label: string; cls: string }>> = {
  delivery: {
    label: "Entrega",
    cls: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
  },
  approval: {
    label: "Aprobada",
    cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  },
  changes_requested: {
    label: "Cambios pedidos",
    cls: "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30",
  },
};

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("es-AR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function TaskActivityFeed({
  comments,
  currentUserId,
  loading,
  onReply,
  onToggleReaction,
  onEdit,
  onDelete,
}: TaskActivityFeedProps) {
  const [filter, setFilter] = useState<ActivityFilter>("all");
  const [visibleLimit, setVisibleLimit] = useState(INITIAL_COMMENTS_BATCH);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [zoomUrl, setZoomUrl] = useState<string | null>(null);

  const byId = useMemo(() => new Map(comments.map((c) => [c.id, c])), [comments]);

  const filtered = useMemo(() => {
    if (filter === "comments") return comments.filter((c) => !isSystemTaskComment(c.kind));
    if (filter === "changes") return comments.filter((c) => isSystemTaskComment(c.kind));
    return comments;
  }, [comments, filter]);

  const hiddenCount = Math.max(0, filtered.length - visibleLimit);
  const visible = useMemo(
    () => (hiddenCount > 0 ? filtered.slice(hiddenCount) : filtered),
    [filtered, hiddenCount]
  );

  const jumpTo = (id: string) => {
    const el = document.getElementById(`task-comment-${id}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
          Actividad ({comments.length})
        </h3>
        <div className="flex items-center gap-1">
          {(
            [
              { id: "all", label: "Todos" },
              { id: "comments", label: "Comentarios" },
              { id: "changes", label: "Cambios" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setFilter(f.id);
                setVisibleLimit(INITIAL_COMMENTS_BATCH);
              }}
              aria-pressed={filter === f.id}
              className={`rounded-lg px-2 py-1 text-[10px] font-bold cursor-pointer transition-colors ${
                filter === f.id
                  ? "bg-[var(--ui-action-bg)] text-[var(--ui-action-text)]"
                  : "bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-[240px] flex-1 overflow-y-auto overscroll-y-contain rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3 space-y-2.5">
        {hiddenCount > 0 && (
          <button
            type="button"
            onClick={() => setVisibleLimit((prev) => prev + COMMENTS_BATCH_STEP)}
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-[11px] font-bold text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
          >
            Cargar {Math.min(COMMENTS_BATCH_STEP, hiddenCount)} mensajes anteriores ({hiddenCount} ocultos)
          </button>
        )}
        {loading ? (
          <p className="py-6 text-center text-xs text-[var(--text-muted)]">Cargando actividad...</p>
        ) : visible.length === 0 ? (
          <p className="py-6 text-center text-xs text-[var(--text-muted)]">
            Sin entradas todavía en este filtro.
          </p>
        ) : (
          visible.map((c) => {
            if (isSystemTaskComment(c.kind)) {
              return (
                <div
                  key={c.id}
                  id={`task-comment-${c.id}`}
                  className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-surface)]/60 px-2.5 py-1 text-[11px] text-[var(--text-muted)]"
                >
                  <span className="truncate">
                    <strong className="text-[var(--text-secondary)]">{c.authorName}</strong>{" "}
                    {c.body}
                  </span>
                  <span className="shrink-0 text-[10px] tabular-nums">
                    {formatDateTime(c.createdAt)}
                  </span>
                </div>
              );
            }

            const parent = c.replyToId ? byId.get(c.replyToId) : undefined;
            const badge = KIND_BADGE[c.kind];
            const thumbs = c.reactions["👍"] ?? [];
            const iReacted = thumbs.includes(currentUserId);
            const isOwner = c.authorId === currentUserId;
            const edited = c.updatedAt && c.updatedAt !== c.createdAt;

            return (
              <article
                key={c.id}
                id={`task-comment-${c.id}`}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      {c.authorName}
                    </span>
                    {c.viaAgent && (
                      <span className="rounded-full bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-1.5 py-0.5 text-[9px] font-bold text-[var(--text-muted)]">
                        Agente
                      </span>
                    )}
                    {badge && (
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[9px] font-bold ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    )}
                    <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
                      {formatDateTime(c.createdAt)}
                      {edited ? " · (editado)" : ""}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void onToggleReaction(c.id, "👍")}
                      aria-pressed={iReacted}
                      title="Confirmar / Me gusta"
                      className={`inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-[10px] font-bold cursor-pointer transition-colors ${
                        iReacted
                          ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                          : "text-[var(--text-muted)] hover:bg-[var(--bg-canvas)]"
                      }`}
                    >
                      <ThumbsUp className="size-3" />
                      {thumbs.length > 0 && <span className="tabular-nums">{thumbs.length}</span>}
                    </button>
                    <button
                      type="button"
                      onClick={() => onReply(c)}
                      title="Responder"
                      className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-canvas)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <Reply className="size-3" />
                    </button>
                    {isOwner && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(c.id);
                            setEditDraft(c.body);
                          }}
                          title="Editar"
                          className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-canvas)] cursor-pointer"
                        >
                          <Pencil className="size-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDelete(c.id)}
                          title="Eliminar"
                          className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="size-3" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {parent && (
                  <button
                    type="button"
                    onClick={() => jumpTo(parent.id)}
                    className="block w-full truncate rounded-lg border-l-2 border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2 py-1 text-left text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    ↪ <strong>{parent.authorName}:</strong> {parent.body || "Adjunto"}
                  </button>
                )}

                {editingId === c.id ? (
                  <div className="space-y-1.5">
                    <textarea
                      rows={2}
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none"
                    />
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded-lg px-2 py-1 text-[11px] font-bold text-[var(--text-muted)] cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!editDraft.trim()) return;
                          void onEdit(c.id, editDraft.trim()).then(() => setEditingId(null));
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--ui-action-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--ui-action-text)] cursor-pointer"
                      >
                        <Check className="size-3" /> Guardar
                      </button>
                    </div>
                  </div>
                ) : (
                  c.body && (
                    <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--text-primary)]">
                      {c.body}
                    </p>
                  )
                )}

                {c.attachments.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {c.attachments.map((att, idx) => (
                      <button
                        key={`${att.url}-${idx}`}
                        type="button"
                        onClick={() => setZoomUrl(att.url)}
                        title={`Ver ${att.name}`}
                        className="overflow-hidden rounded-xl border border-[var(--border-subtle)] cursor-zoom-in"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={att.url} alt={att.name} className="h-24 max-w-44 object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>

      {zoomUrl && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setZoomUrl(null)}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
        >
          <button
            type="button"
            onClick={() => setZoomUrl(null)}
            aria-label="Cerrar imagen"
            className="absolute top-4 right-4 rounded-full bg-white/15 p-2 text-white hover:bg-white/25 cursor-pointer"
          >
            <X className="size-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={zoomUrl}
            alt="Vista ampliada"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-[92vw] rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
    </section>
  );
}
