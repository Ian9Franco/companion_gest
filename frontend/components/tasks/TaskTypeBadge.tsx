"use client";

import type { TaskItem } from "@/lib/types";
import { getTaskTypeVisual } from "@/lib/taskTypes";

type TaskTypeBadgeProps = {
  task: Pick<TaskItem, "contentType" | "itemType">;
  className?: string;
  size?: "sm" | "md";
};

/**
 * Compact type chip for task rows and cards (content type colors).
 */
export function TaskTypeBadge({ task, className = "", size = "sm" }: TaskTypeBadgeProps) {
  const meta = getTaskTypeVisual(task);
  const pad = size === "md" ? "px-2.5 py-0.5 text-[11px]" : "px-2 py-0.5 text-[10px]";

  return (
    <span
      className={`keep-light inline-flex max-w-full shrink-0 items-center rounded-full font-bold uppercase tracking-wide truncate ${pad} ${className}`}
      style={{ backgroundColor: meta.bg, color: meta.fg }}
      title={meta.label}
    >
      {meta.label}
    </span>
  );
}

/** Left accent stripe color for kanban/list cards. */
export function taskTypeStripeStyle(task: Pick<TaskItem, "contentType" | "itemType">): {
  borderLeftColor: string;
  borderLeftWidth: number;
} {
  const meta = getTaskTypeVisual(task);
  return { borderLeftColor: meta.accent, borderLeftWidth: 3 };
}