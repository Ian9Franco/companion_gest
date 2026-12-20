"use client";

import React, { useMemo, useState } from "react";
import { Check, Link2, Search } from "lucide-react";
import { useAppStore } from "@/lib/store";

interface DriveLinkExistingPanelProps {
  /** Referencia segura de Drive (`<spaceId>/<itemId>`), nunca URL firmada. */
  driveRef: string;
  /** Nombre legible del archivo o carpeta. */
  itemName: string;
  /** Callback opcional al vincular correctamente. */
  onLinked?: (taskTitle: string) => void;
}

/**
 * Permite vincular un archivo o carpeta de Drive directamente a una Tarea o
 * entrada de Planificador ya existente, reutilizando `task.driveRefs`.
 */
export function DriveLinkExistingPanel({
  driveRef,
  itemName,
  onLinked,
}: DriveLinkExistingPanelProps) {
  const { tasks, clients, updateTaskFields } = useAppStore();
  const [query, setQuery] = useState("");
  const [justLinkedId, setJustLinkedId] = useState<string | null>(null);

  const clientNameById = useMemo(
    () => new Map(clients.map((c) => [c.id, c.name])),
    [clients],
  );

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tasks
      .filter(
        (t) =>
          t.status !== "descartada" &&
          t.status !== "finalizada" &&
          (!q ||
            t.title.toLowerCase().includes(q) ||
            (clientNameById.get(t.clientId) ?? "").toLowerCase().includes(q)),
      )
      .slice(0, 6);
  }, [tasks, clientNameById, query]);

  const linkToTask = (taskId: string, title: string, currentRefs: string[] = []) => {
    if (currentRefs.includes(driveRef)) return;
    updateTaskFields(taskId, { driveRefs: [...currentRefs, driveRef] });
    setJustLinkedId(taskId);
    onLinked?.(title);
    window.setTimeout(() => setJustLinkedId((cur) => (cur === taskId ? null : cur)), 1500);
  };

  return (
    <div className="w-full space-y-2 border-t border-[var(--border-subtle)] pt-2.5 mt-1">
      <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5">
        <Search className="size-3.5 shrink-0 text-[var(--text-muted)]" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Vincular “${itemName}” a tarea o publicación existente…`}
          className="w-full bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
        />
      </div>

      <div className="max-h-40 overflow-y-auto space-y-1">
        {matches.map((task) => {
          const alreadyLinked =
            (task.driveRefs ?? []).includes(driveRef) || justLinkedId === task.id;
          const clientName = clientNameById.get(task.clientId) ?? "Interna";
          const kind = task.itemType === "publication" ? "Planificador" : "Tarea";
          return (
            <button
              key={task.id}
              type="button"
              disabled={alreadyLinked}
              onClick={() => linkToTask(task.id, task.title, task.driveRefs)}
              className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs transition-colors ${
                alreadyLinked
                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 cursor-default"
                  : "hover:bg-[var(--bg-muted)] text-[var(--text-primary)] cursor-pointer"
              }`}
            >
              <span className="min-w-0 truncate">
                <span className="font-bold">{task.title}</span>
                <span className="ml-1.5 text-[10px] text-[var(--text-muted)]">
                  {kind} · {clientName}
                </span>
              </span>
              {alreadyLinked ? (
                <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-bold">
                  <Check className="size-3" /> Vinculado
                </span>
              ) : (
                <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-bold text-[var(--text-secondary)]">
                  <Link2 className="size-3" /> Vincular
                </span>
              )}
            </button>
          );
        })}
        {matches.length === 0 && (
          <p className="px-2 py-2 text-center text-[11px] text-[var(--text-muted)]">
            Sin tareas ni publicaciones coincidentes.
          </p>
        )}
      </div>
    </div>
  );
}
