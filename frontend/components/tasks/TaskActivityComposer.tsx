"use client";

import React, { useRef, useState } from "react";
import { Bold, Calendar, ImagePlus, Link2, List, Loader2, Send, X } from "lucide-react";
import type { TaskAttachment, TaskCommentKind } from "@/lib/tasks/activityTypes";

interface TaskActivityComposerProps {
  taskId: string;
  replyTo?: { id: string; authorName: string; body: string } | null;
  onCancelReply?: () => void;
  onSubmit: (payload: {
    body: string;
    kind: TaskCommentKind;
    replyToId: string | null;
    attachments: TaskAttachment[];
  }) => Promise<boolean>;
}

const COMPOSER_KINDS: { id: TaskCommentKind; label: string }[] = [
  { id: "comment", label: "Comentario" },
  { id: "delivery", label: "Entrega" },
  { id: "changes_requested", label: "Pedir cambios" },
];

export function TaskActivityComposer({
  taskId,
  replyTo,
  onCancelReply,
  onSubmit,
}: TaskActivityComposerProps) {
  const [body, setBody] = useState("");
  const [kind, setKind] = useState<TaskCommentKind>("comment");
  const [attachments, setAttachments] = useState<TaskAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const insertSnippet = (before: string, after = "", placeholder = "") => {
    const el = textareaRef.current;
    if (!el) {
      setBody((prev) => `${prev}${before}${placeholder}${after}`);
      return;
    }
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    const selected = body.slice(start, end) || placeholder;
    const next = `${body.slice(0, start)}${before}${selected}${after}${body.slice(end)}`;
    setBody(next);
    queueMicrotask(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  };

  const insertTodayDate = () => {
    const now = new Date();
    const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
      now.getDate()
    ).padStart(2, "0")}`;
    insertSnippet(iso, "", "");
  };

  const uploadFile = async (file: File) => {
    setError("");
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`/api/tasks/${encodeURIComponent(taskId)}/media`, {
        method: "POST",
        body: form,
      });
      const data = (await res.json()) as {
        ok?: boolean;
        attachment?: TaskAttachment;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.attachment) {
        setError(data.error ?? "No se pudo subir la imagen.");
        return;
      }
      setAttachments((prev) => [...prev, data.attachment!]);
    } catch {
      setError("Error de red al subir la imagen.");
    } finally {
      setUploading(false);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          void uploadFile(file);
          return;
        }
      }
    }
  };

  const handleSend = async () => {
    const clean = body.trim();
    if ((!clean && attachments.length === 0) || submitting || uploading) return;
    setError("");
    setSubmitting(true);
    try {
      const ok = await onSubmit({
        body: clean,
        kind,
        replyToId: replyTo?.id ?? null,
        attachments,
      });
      if (ok) {
        setBody("");
        setAttachments([]);
        setKind("comment");
        onCancelReply?.();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 space-y-2">
      {replyTo && (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px] text-[var(--text-secondary)]">
          <span className="truncate">
            Respondiendo a <strong>{replyTo.authorName}</strong>: {replyTo.body || "Adjunto"}
          </span>
          <button
            type="button"
            onClick={onCancelReply}
            aria-label="Cancelar respuesta"
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1">
          {COMPOSER_KINDS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setKind(item.id)}
              aria-pressed={kind === item.id}
              className={`rounded-lg px-2 py-1 text-[10px] font-bold cursor-pointer transition-colors ${
                kind === item.id
                  ? "bg-[var(--ui-action-bg)] text-[var(--ui-action-text)]"
                  : "bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-0.5 text-[var(--text-secondary)]">
          <button
            type="button"
            onClick={() => insertSnippet("**", "**", "texto")}
            title="Negrita"
            className="rounded-lg p-1.5 hover:bg-[var(--bg-canvas)] cursor-pointer"
          >
            <Bold className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => insertSnippet("\n- ", "", "ítem")}
            title="Lista"
            className="rounded-lg p-1.5 hover:bg-[var(--bg-canvas)] cursor-pointer"
          >
            <List className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => insertSnippet("[", "](https://)", "link")}
            title="Link"
            className="rounded-lg p-1.5 hover:bg-[var(--bg-canvas)] cursor-pointer"
          >
            <Link2 className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={insertTodayDate}
            title="Insertar fecha (AAAA-MM-DD)"
            className="rounded-lg p-1.5 hover:bg-[var(--bg-canvas)] cursor-pointer"
          >
            <Calendar className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            title="Adjuntar imagen (se comprime a WebP)"
            className="rounded-lg p-1.5 hover:bg-[var(--bg-canvas)] cursor-pointer disabled:opacity-50"
          >
            {uploading ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <ImagePlus className="size-3.5" />
            )}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void uploadFile(f);
              e.target.value = "";
            }}
          />
        </div>
      </div>

      <textarea
        ref={textareaRef}
        rows={2}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onPaste={handlePaste}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
            e.preventDefault();
            void handleSend();
          }
        }}
        placeholder="Escribí una nota, entrega o pegá una captura (Ctrl+V)..."
        className="w-full resize-y rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)]"
      />

      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {attachments.map((att, idx) => (
            <div
              key={`${att.url}-${idx}`}
              className="relative group overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={att.url} alt={att.name} className="h-14 w-20 object-cover" />
              <button
                type="button"
                onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                aria-label="Quitar imagen"
                className="absolute top-0.5 right-0.5 rounded-full bg-black/70 p-0.5 text-white cursor-pointer"
              >
                <X className="size-3" />
              </button>
              <span className="block px-1.5 py-0.5 text-[9px] text-[var(--text-muted)] tabular-nums truncate max-w-20">
                {Math.max(1, Math.round(att.sizeBytes / 1024))} KB
              </span>
            </div>
          ))}
        </div>
      )}

      {error && <p className="text-[11px] font-semibold text-rose-500">{error}</p>}

      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] text-[var(--text-muted)]">
          Ctrl+Enter para enviar · WebP automático
        </span>
        <button
          type="button"
          onClick={() => void handleSend()}
          disabled={(!body.trim() && attachments.length === 0) || submitting || uploading}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ui-action-bg)] px-3 py-1.5 text-xs font-bold text-[var(--ui-action-text)] disabled:opacity-40 cursor-pointer"
        >
          {submitting ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
          <span>Enviar</span>
        </button>
      </div>
    </div>
  );
}
