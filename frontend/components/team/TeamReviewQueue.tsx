"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Check, RotateCcw } from "lucide-react";
import { useAppStore } from "@/lib/store";

export function TeamReviewQueue() {
  const { tasks, clients, updateTaskStatus } = useAppStore();
  const [busyId, setBusyId] = useState<string | null>(null);

  const clientNameById = useMemo(
    () => new Map(clients.filter((c) => !c.archivedAt).map((c) => [c.id, c.name])),
    [clients]
  );

  const reviewTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.status === "en_revision" &&
          (!t.clientId || clientNameById.has(t.clientId))
      ),
    [tasks, clientNameById]
  );

  const logDecision = async (taskId: string, kind: "approval" | "changes_requested", body: string) => {
    try {
      await fetch(`/api/tasks/${encodeURIComponent(taskId)}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, body }),
      });
    } catch {
      /* silencioso */
    }
  };

  const handleApprove = async (taskId: string) => {
    setBusyId(taskId);
    try {
      updateTaskStatus(taskId, "completada");
      await logDecision(taskId, "approval", "Aprobada desde Equipo → Esperando revisión.");
    } finally {
      setBusyId(null);
    }
  };

  const handleRequestChanges = async (taskId: string) => {
    const note = window.prompt("¿Qué cambios necesitás? (nota corta)")?.trim();
    if (!note) return;
    setBusyId(taskId);
    try {
      updateTaskStatus(taskId, "en_progreso");
      await logDecision(taskId, "changes_requested", note);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="rounded-2xl ui-panel p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Esperando revisión ({reviewTasks.length})
        </p>
      </div>

      {reviewTasks.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">
          No hay tareas en revisión ahora mismo.
        </p>
      ) : (
        <ul className="space-y-2">
          {reviewTasks.slice(0, 8).map((task) => {
            const clientName = task.clientId ? clientNameById.get(task.clientId) : "Interna";
            const busy = busyId === task.id;
            return (
              <li
                key={task.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/tasks?task=${encodeURIComponent(task.id)}`}
                    className="block truncate text-xs font-bold text-[var(--text-primary)] hover:underline"
                  >
                    {task.title}
                  </Link>
                  <p className="truncate text-[10px] text-[var(--text-muted)]">{clientName}</p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRequestChanges(task.id)}
                    title="Pedir cambios"
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[10px] font-bold text-amber-800 dark:text-amber-300 cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="size-3" />
                    Cambios
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleApprove(task.id)}
                    title="Aprobar y completar"
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[10px] font-bold text-emerald-800 dark:text-emerald-300 cursor-pointer disabled:opacity-50"
                  >
                    <Check className="size-3" />
                    Aprobar
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
