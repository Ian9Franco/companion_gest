"use client";

import React, { useState } from "react";
import { Check, Plus, Trash2 } from "lucide-react";
import type { Subtask } from "@/lib/types";
import { computeSubtaskProgress } from "@/lib/tasks/activityTypes";

interface TaskSubtasksCardProps {
  subtasks: Subtask[];
  fallbackProgress?: number;
  onToggle: (subtaskId: string) => void;
  onAdd?: (title: string) => void;
  onRemove?: (subtaskId: string) => void;
}

export function TaskSubtasksCard({
  subtasks,
  fallbackProgress = 0,
  onToggle,
  onAdd,
  onRemove,
}: TaskSubtasksCardProps) {
  const [draft, setDraft] = useState("");
  const doneCount = subtasks.filter((s) => s.done).length;
  const pct = computeSubtaskProgress(subtasks, fallbackProgress);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || !onAdd) return;
    onAdd(clean);
    setDraft("");
  };

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
            Subtareas
          </h3>
          <span className="rounded-full bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-bold tabular-nums text-[var(--text-muted)]">
            {doneCount}/{subtasks.length}
          </span>
        </div>
        <span className="text-xs font-bold tabular-nums text-[var(--text-primary)]">{pct}%</span>
      </div>

      <div
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-canvas-alt)]"
      >
        <div
          className="h-full rounded-full bg-emerald-500 transition-[width] duration-200"
          style={{ width: `${pct}%` }}
        />
      </div>

      {subtasks.length > 0 ? (
        <ul className="space-y-1.5">
          {subtasks.map((st) => (
            <li
              key={st.id}
              className="group flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-[var(--bg-canvas)] transition-colors"
            >
              <button
                type="button"
                onClick={() => onToggle(st.id)}
                aria-pressed={st.done}
                aria-label={st.done ? `Desmarcar ${st.title}` : `Completar ${st.title}`}
                className={`flex size-4 shrink-0 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                  st.done
                    ? "border-emerald-600 bg-emerald-500 text-white"
                    : "border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-emerald-500"
                }`}
              >
                {st.done && <Check className="size-3" strokeWidth={3} />}
              </button>
              <span
                onClick={() => onToggle(st.id)}
                className={`min-w-0 flex-1 text-xs cursor-pointer ${
                  st.done
                    ? "text-[var(--text-muted)] line-through"
                    : "text-[var(--text-primary)] font-medium"
                }`}
              >
                {st.title}
              </span>
              {onRemove && (
                <button
                  type="button"
                  onClick={() => onRemove(st.id)}
                  aria-label={`Eliminar subtarea ${st.title}`}
                  className="opacity-0 group-hover:opacity-100 rounded-md p-1 text-[var(--text-muted)] hover:text-rose-500 cursor-pointer transition-opacity"
                >
                  <Trash2 className="size-3" />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[11px] text-[var(--text-muted)]">
          Todavía no hay subtareas. Agregá pasos para calcular el progreso automáticamente.
        </p>
      )}

      {onAdd && (
        <form onSubmit={handleAdd} className="flex items-center gap-2 pt-1">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Agregar subtarea..."
            className="min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)]"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            className="inline-flex items-center gap-1 rounded-xl bg-[var(--ui-action-bg)] px-2.5 py-1.5 text-xs font-bold text-[var(--ui-action-text)] disabled:opacity-40 cursor-pointer"
          >
            <Plus className="size-3.5" />
            <span>Sumar</span>
          </button>
        </form>
      )}
    </section>
  );
}
