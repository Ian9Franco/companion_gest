"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, Check } from "lucide-react";
import { useAppStore } from "@/lib/store";
import type { TaskItem } from "@/lib/types";

interface TaskToPlannerButtonProps {
  task: TaskItem;
  className?: string;
}

export function TaskToPlannerButton({
  task,
  className = "",
}: TaskToPlannerButtonProps) {
  const router = useRouter();
  const { addTask } = useAppStore();
  const [createdId, setCreatedId] = useState<string | null>(null);

  const handleSend = () => {
    const newId = addTask({
      clientId: task.clientId,
      itemType: "publication",
      title: task.title,
      description: task.description,
      notes: task.description,
      internalNotes: `Creada desde tarea ${task.id}`,
      status: "borrador",
      priority: task.priority,
      category: task.category || "Redes",
      contentType: task.contentType || "Diseño",
      platforms: [],
      platformStatuses: {},
      planYear: task.planYear,
      planMonth: task.planMonth,
      planDay: task.planDay,
      dayIndex: task.dayIndex ?? 0,
      durationDays: 1,
      startTime: task.startTime || "10:00",
      endTime: task.endTime || "11:00",
      dueDate: task.dueDate,
      subtasks: [],
      tags: [...(task.tags ?? [])],
      assigneeIds: [...(task.assigneeIds ?? [])],
      adPlan: {
        isAd: false,
        platforms: {},
        sourceTaskId: task.id,
      },
    });
    if (newId) {
      setCreatedId(newId);
    }
  };

  if (createdId) {
    return (
      <button
        type="button"
        onClick={() =>
          router.push(
            `/planner?client=${encodeURIComponent(task.clientId || "all")}&task=${encodeURIComponent(
              createdId
            )}&year=${task.planYear}&month=${task.planMonth}&day=${task.planDay}`
          )
        }
        className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-800 dark:text-emerald-200 cursor-pointer ${className}`}
      >
        <Check className="size-3.5" />
        <span>Ver en Planificador</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleSend}
      className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer transition-colors ${className}`}
    >
      <CalendarPlus className="size-3.5" />
      <span>Enviar a Planificador</span>
    </button>
  );
}
