"use client";

import React from "react";
import {
  TASK_PRIORITIES,
  TASK_PRIORITY_META,
  TaskPriority,
  normalizeTaskPriority,
} from "@/lib/types";
import { useAppStore } from "@/lib/store";

/**
 * Chip compacto de prioridad (Alta / Media / Baja).
 * Si `editable` está activo, permite cambiar la prioridad en 1 clic ciclando o desde selector.
 */
export function TaskPriorityBadge({
  priority,
  taskId,
  editable = false,
  className = "",
}: {
  priority: TaskPriority | string | undefined;
  taskId?: string;
  editable?: boolean;
  className?: string;
}) {
  const { updateTaskFields } = useAppStore();
  const normalized = normalizeTaskPriority(priority);
  const meta = TASK_PRIORITY_META[normalized];

  if (editable && taskId) {
    const nextPriority = () => {
      const idx = TASK_PRIORITIES.indexOf(normalized);
      const next = TASK_PRIORITIES[(idx + 1) % TASK_PRIORITIES.length];
      updateTaskFields(taskId, { priority: next });
    };
    return (
      <button
        type="button"
        onClick={nextPriority}
        title={`Prioridad ${meta.label} — clic para cambiar`}
        aria-label={`Prioridad ${meta.label}, cambiar prioridad`}
        className={`keep-light inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold cursor-pointer transition-opacity hover:opacity-85 ${className}`}
        style={{ backgroundColor: meta.bg, color: meta.fg }}
      >
        <span
          className="w-1.5 h-1.5 rounded-full shrink-0"
          style={{ backgroundColor: meta.dot }}
        />
        <span>{meta.label}</span>
      </button>
    );
  }

  return (
    <span
      className={`keep-light inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${className}`}
      style={{ backgroundColor: meta.bg, color: meta.fg }}
      title={`Prioridad ${meta.label}`}
    >
      <span
        className="w-1.5 h-1.5 rounded-full shrink-0"
        style={{ backgroundColor: meta.dot }}
      />
      <span>{meta.label}</span>
    </span>
  );
}
