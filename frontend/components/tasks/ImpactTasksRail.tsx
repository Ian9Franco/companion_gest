"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  Clock,
  Flame,
  MessageSquare,
} from "lucide-react";
import { useAppStore } from "@/lib/store";
import {
  CLIENT_PALETTES,
  TASK_STATUS_META,
  type TaskItem,
  type TaskStatus,
  normalizeTaskPriority,
} from "@/lib/types";
import { AvatarStack } from "@/components/ui/AvatarStack";
import { TakeTaskButton } from "@/components/tasks/TakeTaskButton";
import { STATUS_COLUMNS } from "@/components/tasks/TaskColumn";
import { sparkleOnCompletion } from "@/lib/seasonalEvents";
import { trackButtonEdge } from "@/lib/trackButtonEdge";

type RailFilter = "all" | "hot" | "today" | "in_progress" | "completed";

function isTaskScheduledToday(task: TaskItem, now: Date): boolean {
  const isoToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate(),
  ).padStart(2, "0")}`;
  if (task.dueDate?.slice(0, 10) === isoToday) return true;
  return (
    task.planYear === now.getFullYear() &&
    task.planMonth === now.getMonth() &&
    task.planDay === now.getDate()
  );
}

interface ImpactTasksRailProps {
  tasks: TaskItem[];
  selectedTaskId?: string;
  onSelectTask?: (taskId: string) => void;
  title?: string;
  maxCards?: number;
}

/**
 * Interactive expandable horizontal rail inspired by Framer ImpactRail (a1WBMm)
 * + sculpted "Your Days Tasks" cards.
 * Active card smoothly expands (`flex-grow: 2.15`) with `cubic-bezier(0.22, 1, 0.36, 1)`,
 * rotates the circular `↗` arrow from 45deg -> 0deg, and reveals inline controls.
 */
export function ImpactTasksRail({
  tasks,
  selectedTaskId,
  onSelectTask,
  title = "Tareas del día",
  maxCards = 4,
}: ImpactTasksRailProps) {
  const { clients, members, updateTaskStatus } = useAppStore();
  const reducedMotion = useReducedMotion();
  const [railFilter, setRailFilter] = useState<RailFilter>("all");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const filtered = useMemo(() => {
    const now = new Date();
    return tasks.filter((t) => {
      if (railFilter === "hot") {
        return normalizeTaskPriority(t.priority) === "alta";
      }
      if (railFilter === "today") return isTaskScheduledToday(t, now);
      if (railFilter === "in_progress") return t.status === "en_progreso";
      if (railFilter === "completed") return t.status === "completada";
      return true;
    });
  }, [tasks, railFilter]);

  const railTasks = useMemo(() => filtered.slice(0, maxCards), [filtered, maxCards]);

  const selectedIndex = useMemo(() => {
    if (hoveredIdx !== null && hoveredIdx < railTasks.length) return hoveredIdx;
    const found = railTasks.findIndex((t) => t.id === selectedTaskId);
    return found >= 0 ? found : 0;
  }, [hoveredIdx, railTasks, selectedTaskId]);

  const filterOptions: { id: RailFilter; label: string; hot?: boolean }[] = [
    { id: "all", label: "Todas" },
    { id: "hot", label: "Urgentes", hot: true },
    { id: "today", label: "Para hoy" },
    { id: "in_progress", label: "En progreso" },
    { id: "completed", label: "Completadas" },
  ];

  return (
    <section className="space-y-3.5 min-w-0">
      {/* Header + Filter pills ("Your Days Tasks" style) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <h3 className="font-editorial text-lg sm:text-xl font-bold text-[var(--text-primary)] tracking-tight">
            {title}
          </h3>
          <span className="text-xs font-bold text-[var(--text-muted)] underline decoration-[var(--border-strong)] underline-offset-4 tabular-nums">
            {filtered.length} {filtered.length === 1 ? "tarea" : "tareas"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {filterOptions.map((opt) => {
            const active = railFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setHoveredIdx(null);
                  setRailFilter(opt.id);
                }}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold border transition-all cursor-pointer ${
                  active
                    ? "bg-[var(--text-primary)] text-[var(--bg-surface)] border-[var(--text-primary)] shadow-sm"
                    : "bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                }`}
              >
                {opt.hot && <Flame className="w-3 h-3 text-amber-500" />}
                <span>{opt.label}</span>
              </button>
            );
          })}
          <Link
            href="/tasks"
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] px-3 py-1.5 text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          >
            <span>Tablero</span>
            <ArrowUpRight className="w-3 h-3" />
          </Link>
        </div>
      </div>

      {railTasks.length === 0 ? (
        <div className="rounded-[26px] border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center">
          <p className="font-editorial text-base font-bold text-[var(--text-primary)]">
            Sin tareas en esta vista
          </p>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Probá cambiar el filtro superior o elegir otro cliente.
          </p>
        </div>
      ) : (
        <div
          className="flex flex-col lg:flex-row items-stretch gap-3 w-full min-w-0"
          onMouseLeave={() => setHoveredIdx(null)}
        >
          {railTasks.map((task, idx) => {
            const isActive = idx === selectedIndex;
            const client = clients.find((c) => c.id === task.clientId);
            const palette = client
              ? CLIENT_PALETTES[client.palette] ?? CLIENT_PALETTES.amber
              : CLIENT_PALETTES.amber;
            const assignees = members.filter((m) => task.assigneeIds.includes(m.id));
            const doneSubs = task.subtasks.filter((s) => s.done).length;
            const pct = Math.round(
              task.subtasks.length > 0
                ? (doneSubs / task.subtasks.length) * 100
                : task.status === "completada"
                  ? 100
                  : task.progress ?? (task.status === "en_progreso" ? 60 : 25),
            );
            const timeRange =
              task.startTime && task.endTime
                ? `${task.startTime} – ${task.endTime}`
                : task.dueDate
                  ? task.dueDate.slice(0, 10)
                  : `${String(task.planDay).padStart(2, "0")}/${String(task.planMonth + 1).padStart(2, "0")}`;

            return (
              <motion.article
                key={task.id}
                onMouseEnter={() => setHoveredIdx(idx)}
                onClick={() => {
                  setHoveredIdx(idx);
                  onSelectTask?.(task.id);
                }}
                onPointerMove={trackButtonEdge}
                style={{
                  flexGrow: isActive ? 2.15 : 1,
                  flexShrink: 1,
                  flexBasis: "0%",
                  transition: reducedMotion
                    ? undefined
                    : "flex-grow 520ms cubic-bezier(0.22, 1, 0.36, 1), background-color 240ms ease, border-color 220ms ease",
                  ...(isActive
                    ? {
                        backgroundColor: palette.bg,
                        color: palette.textOnPastel,
                      }
                    : undefined),
                }}
                className={`ui-edge-light group relative isolate min-w-0 overflow-hidden rounded-[26px] p-5 flex flex-col justify-between min-h-[244px] cursor-pointer border ${
                  isActive
                    ? "pastel-surface border-black/10 shadow-[var(--ui-shadow-hover)]"
                    : "ui-selectable-surface bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-subtle)]"
                }`}
              >
                {/* Top bar: Client avatar + Name/Category + Rotating ImpactRail arrow */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="grid size-9 shrink-0 place-items-center rounded-full text-xs font-extrabold border border-black/10"
                      style={{
                        backgroundColor: isActive ? "rgba(20,20,19,0.12)" : palette.bg,
                        color: palette.textOnPastel,
                      }}
                    >
                      {(client?.name ?? "IN").slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p
                        className={`text-xs font-extrabold truncate ${
                          isActive ? "text-[#141413]" : "text-[var(--text-primary)]"
                        }`}
                      >
                        {client?.name ?? "Tarea interna"}
                      </p>
                      <p
                        className={`text-[10.5px] font-medium truncate ${
                          isActive ? "text-[#141413]/70" : "text-[var(--text-muted)]"
                        }`}
                      >
                        {task.category}
                      </p>
                    </div>
                  </div>

                  <Link
                    href={`/tasks?task=${encodeURIComponent(task.id)}`}
                    onClick={(e) => e.stopPropagation()}
                    title="Abrir en tablero de Tareas"
                    className={`grid size-9 shrink-0 place-items-center rounded-full border transition-transform ${
                      isActive
                        ? "bg-[#141413] text-white border-[#141413]"
                        : "bg-[var(--bg-canvas-alt)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--text-primary)]"
                    }`}
                  >
                    <span
                      style={{
                        transform: isActive ? "rotate(0deg)" : "rotate(45deg)",
                        transition: "transform 480ms cubic-bezier(0.22, 1, 0.36, 1)",
                      }}
                      className="inline-flex"
                    >
                      <ArrowUpRight className="w-4 h-4" />
                    </span>
                  </Link>
                </div>

                {/* Middle: Title + Time & Progress */}
                <div className="my-4 space-y-2 min-w-0">
                  <h4
                    className={`font-editorial font-bold leading-tight tracking-tight transition-all duration-500 ${
                      isActive
                        ? "text-xl sm:text-2xl text-[#141413] line-clamp-2"
                        : "text-base sm:text-lg text-[var(--text-primary)] line-clamp-2"
                    }`}
                  >
                    {task.title}
                  </h4>

                  <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-semibold">
                    {assignees.length > 0 && (
                      <AvatarStack members={assignees} max={3} size="xs" />
                    )}
                    <span
                      className={`inline-flex items-center gap-1 font-mono ${
                        isActive ? "text-[#141413]/80" : "text-[var(--text-secondary)]"
                      }`}
                    >
                      <Clock className="w-3 h-3" />
                      {timeRange}
                    </span>
                    <span
                      className={`font-mono font-extrabold tabular-nums ${
                        isActive ? "text-[#141413]" : "text-[var(--text-muted)]"
                      }`}
                    >
                      · {pct}%
                    </span>
                  </div>

                  {/* Expanded detail description only when active */}
                  {isActive && task.description && (
                    <motion.p
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25 }}
                      className="text-xs text-[#141413]/80 line-clamp-2 pt-0.5 max-w-xl"
                    >
                      {task.description}
                    </motion.p>
                  )}
                </div>

                {/* Bottom sculpted status & quick-actions bar */}
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="flex items-center justify-between gap-2 pt-2"
                >
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <select
                      value={task.status}
                      aria-label={`Estado de ${task.title}`}
                      onChange={(event) => {
                        const nextStatus = event.target.value as TaskStatus;
                        updateTaskStatus(task.id, nextStatus);
                        sparkleOnCompletion(event.currentTarget, nextStatus);
                      }}
                      className={`rounded-full px-3 py-1.5 text-[11px] font-extrabold border focus:outline-none cursor-pointer truncate max-w-[170px] ${
                        isActive
                          ? "bg-white/85 text-[#141413] border-black/10 hover:bg-white"
                          : "bg-[var(--bg-muted)] text-[var(--text-primary)] border-[var(--border-subtle)]"
                      }`}
                    >
                      {[...STATUS_COLUMNS, "finalizada" as TaskStatus].map((st) => (
                        <option key={st} value={st} className="bg-white text-[#141413]">
                          {TASK_STATUS_META[st].label}
                        </option>
                      ))}
                    </select>

                    {isActive && (
                      <TakeTaskButton
                        taskId={task.id}
                        assigneeIds={task.assigneeIds}
                        size="compact"
                      />
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isActive && (
                      <Link
                        href={`/planner?client=${encodeURIComponent(
                          task.clientId || "all",
                        )}&year=${task.planYear}&month=${task.planMonth}&day=${task.planDay}&task=${encodeURIComponent(
                          task.id,
                        )}`}
                        title="Ver en Planificador"
                        className="grid size-8 place-items-center rounded-full bg-white/80 hover:bg-white text-[#141413] border border-black/10 transition-colors"
                      >
                        <CalendarDays className="w-3.5 h-3.5" />
                      </Link>
                    )}
                    <button
                      type="button"
                      title={
                        task.status === "completada"
                          ? "Marcar en progreso"
                          : "Marcar como completada"
                      }
                      onClick={(event) => {
                        const next =
                          task.status === "completada" ? "en_progreso" : "completada";
                        updateTaskStatus(task.id, next);
                        sparkleOnCompletion(event.currentTarget, next);
                      }}
                      className={`grid size-8 place-items-center rounded-full transition-colors cursor-pointer ${
                        task.status === "completada"
                          ? "bg-[#16A34A] text-white"
                          : isActive
                            ? "bg-[#141413] text-white hover:bg-[#272725]"
                            : "bg-[var(--text-primary)] text-[var(--bg-surface)] opacity-90 hover:opacity-100"
                      }`}
                    >
                      {task.status === "completada" ? (
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      ) : (
                        <MessageSquare className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}
    </section>
  );
}
