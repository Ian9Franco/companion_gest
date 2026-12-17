"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  Clock,
} from "lucide-react";
import { useAppStore } from "@/lib/store";
import {
  CLIENT_PALETTES,
  TASK_STATUS_META,
  type TaskItem,
} from "@/lib/types";
import { AvatarStack } from "@/components/ui/AvatarStack";
import { MOTION_SPRINGS, POPOVER_VARIANTS } from "@/lib/motion/presets";
import { sparkleOnCompletion } from "@/lib/seasonalEvents";
import { trackButtonEdge } from "@/lib/trackButtonEdge";

const MONTH_SHORT_ES = [
  "ene", "feb", "mar", "abr", "may", "jun",
  "jul", "ago", "sep", "oct", "nov", "dic",
];

function isTaskForToday(task: TaskItem, now: Date): boolean {
  const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate(),
  ).padStart(2, "0")}`;
  if (task.dueDate?.slice(0, 10) === iso) return true;
  const daysFromStart = Math.round(
    (Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) -
      Date.UTC(task.planYear, task.planMonth, task.planDay)) /
      86_400_000,
  );
  return (
    task.planDay > 0 &&
    daysFromStart >= 0 &&
    daysFromStart < Math.max(1, task.durationDays || 1)
  );
}

/**
 * Dynamic Island ubicada en el header junto al buscador:
 * - Usa 100% los tokens del flavor y theme activo (`--ui-accent`, `--ui-accent-soft`, `--bg-surface`).
 * - Pequeña/compacta cuando el usuario no tiene tareas asignadas hoy.
 * - Se expande horizontalmente en el espacio del header cuando hay tareas del día, y despliega un popover al hacer clic.
 */
export function TodayDynamicIsland() {
  const { tasks, clients, members, currentUser, updateTaskStatus } = useAppStore();
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const tick = window.setInterval(() => {
      if (document.visibilityState === "visible") setNow(new Date());
    }, 30_000);
    return () => window.clearInterval(tick);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const archivedIds = useMemo(
    () => new Set(clients.filter((c) => c.archivedAt).map((c) => c.id)),
    [clients],
  );

  const myTodayTasks = useMemo(() => {
    if (!currentUser) return [] as TaskItem[];
    return tasks
      .filter(
        (t) =>
          t.status !== "finalizada" &&
          t.status !== "descartada" &&
          (!t.clientId || !archivedIds.has(t.clientId)) &&
          t.assigneeIds.includes(currentUser.id) &&
          isTaskForToday(t, now),
      )
      .sort((a, b) => (a.startTime || "23:59").localeCompare(b.startTime || "23:59"));
  }, [tasks, archivedIds, currentUser, now]);

  if (!currentUser) return null;

  const hasTasks = myTodayTasks.length > 0;
  const doneCount = myTodayTasks.filter((t) => t.status === "completada").length;
  const nextTask =
    myTodayTasks.find((t) => t.status !== "completada") ?? myTodayTasks[0];
  const nextClient = nextTask
    ? clients.find((c) => c.id === nextTask.clientId)
    : undefined;
  const nextAssignees = nextTask
    ? members.filter((m) => nextTask.assigneeIds.includes(m.id))
    : [];

  const dateLabel = `${now.getDate()} ${MONTH_SHORT_ES[now.getMonth()]}`;
  const timeLabel = `${String(now.getHours()).padStart(2, "0")}:${String(
    now.getMinutes(),
  ).padStart(2, "0")}`;

  return (
    <motion.div
      ref={containerRef}
      layout
      transition={MOTION_SPRINGS.gentle}
      className={`relative min-w-0 ${
        hasTasks
          ? "hidden md:flex md:flex-1 md:max-w-md xl:max-w-lg"
          : "hidden md:inline-flex shrink-0"
      }`}
    >
      <motion.button
        layout
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onPointerMove={trackButtonEdge}
        transition={MOTION_SPRINGS.gentle}
        title={
          hasTasks
            ? `Tus tareas de hoy (${doneCount}/${myTodayTasks.length} completadas)`
            : "Sin tareas asignadas para hoy"
        }
        className={`ui-edge-light ui-selectable-surface group flex min-h-10 items-center rounded-2xl border transition-colors cursor-pointer overflow-hidden ${
          hasTasks
            ? "w-full justify-between gap-2 bg-[var(--bg-surface)] border-[var(--ui-accent-border)] px-2.5 py-1 shadow-[var(--ui-shadow-card)]"
            : "w-auto gap-2 bg-[var(--bg-surface)] border-[var(--border-subtle)] px-3 py-1.5"
        }`}
      >
        {!hasTasks ? (
          /* Estado compacto cuando NO hay tareas hoy */
          <div className="relative z-10 flex items-center gap-2 text-xs">
            <span className="size-2 rounded-full bg-[var(--ui-accent)] shrink-0" />
            <span className="font-bold text-[var(--text-primary)] whitespace-nowrap">
              Hoy {dateLabel}
            </span>
            <span className="text-[11px] font-medium text-[var(--text-muted)] whitespace-nowrap">
              · Libre
            </span>
          </div>
        ) : (
          /* Estado expandido cuando SÍ hay tareas asignadas hoy */
          <>
            <div className="relative z-10 flex items-center gap-2 min-w-0 flex-1">
              <span className="ui-accent inline-flex items-center gap-1 rounded-xl px-2 py-1 text-[10.5px] font-extrabold tabular-nums shrink-0">
                <CalendarDays className="w-3 h-3" />
                <span>
                  {doneCount}/{myTodayTasks.length}
                </span>
              </span>

              <div className="flex items-center gap-2 min-w-0 flex-1 rounded-xl ui-accent-soft border border-[var(--ui-accent-border)] px-2.5 py-1">
                {nextAssignees.length > 0 && (
                  <AvatarStack members={nextAssignees} max={2} size="xs" />
                )}
                {nextTask?.startTime && (
                  <span className="text-[10.5px] font-mono font-bold text-[var(--ui-accent-ink)] shrink-0">
                    {nextTask.startTime}
                  </span>
                )}
                <span
                  className={`text-xs font-extrabold text-[var(--text-primary)] truncate ${
                    nextTask?.status === "completada" ? "line-through opacity-60" : ""
                  }`}
                >
                  {nextTask?.title}
                </span>
                {nextClient && (
                  <span className="hidden xl:inline text-[10.5px] font-semibold text-[var(--text-secondary)] truncate shrink-0 max-w-[110px]">
                    · {nextClient.name}
                  </span>
                )}
              </div>
            </div>

            <div className="relative z-10 flex items-center gap-1.5 shrink-0">
              <span className="hidden lg:inline-flex items-center gap-1 rounded-lg bg-[var(--bg-canvas-alt)] px-1.5 py-0.5 text-[10px] font-mono font-bold text-[var(--text-secondary)] tabular-nums">
                <Clock className="w-2.5 h-2.5 text-[var(--ui-accent-ink)]" />
                {timeLabel}
              </span>
              <motion.span
                animate={{ rotate: open ? 180 : 0 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="inline-flex text-[var(--text-secondary)]"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </motion.span>
            </div>
          </>
        )}
      </motion.button>

      {/* Popover flotante de tareas del día */}
      <AnimatePresence>
        {open && (
          <motion.div
            key="topbar-island-popover"
            variants={POPOVER_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="absolute left-0 top-[calc(100%+8px)] w-[min(92vw,24rem)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow-[var(--shadow-float)] z-50 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[var(--border-subtle)]">
              <div>
                <p className="text-xs font-extrabold text-[var(--text-primary)]">
                  Tu agenda de hoy · {dateLabel}
                </p>
                <p className="text-[10.5px] text-[var(--text-muted)]">
                  {hasTasks
                    ? `${doneCount} de ${myTodayTasks.length} tareas completadas`
                    : "No tenés entregas ni tareas programadas hoy"}
                </p>
              </div>
              <Link
                href="/planner?assignee=mine"
                onClick={() => setOpen(false)}
                className="ui-accent-soft inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10.5px] font-bold"
              >
                <span>Planificador</span>
                <ArrowUpRight className="w-3 h-3" />
              </Link>
            </div>

            {!hasTasks ? (
              <div className="rounded-xl bg-[var(--bg-canvas-alt)]/60 px-3 py-3 text-xs text-[var(--text-secondary)] flex items-center justify-between gap-2">
                <span>Día despejado por ahora.</span>
                <Link
                  href="/tasks?assignee=mine"
                  onClick={() => setOpen(false)}
                  className="font-bold text-[var(--ui-accent-ink)] hover:underline"
                >
                  Ver backlog →
                </Link>
              </div>
            ) : (
              <ul className="space-y-1.5 max-h-64 overflow-y-auto pr-0.5">
                {myTodayTasks.map((task) => {
                  const client = clients.find((c) => c.id === task.clientId);
                  const palette = client
                    ? CLIENT_PALETTES[client.palette] ?? CLIENT_PALETTES.amber
                    : CLIENT_PALETTES.amber;
                  const isDone = task.status === "completada";

                  return (
                    <li
                      key={task.id}
                      onPointerMove={trackButtonEdge}
                      className="ui-edge-light ui-selectable-surface flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas-alt)]/40 px-2.5 py-2"
                    >
                      <div className="relative z-10 flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            const next = isDone ? "en_progreso" : "completada";
                            updateTaskStatus(task.id, next);
                            sparkleOnCompletion(e.currentTarget, next);
                          }}
                          title={isDone ? "Reabrir tarea" : "Completar tarea"}
                          className={`grid size-5 shrink-0 place-items-center rounded-full border transition-colors cursor-pointer ${
                            isDone
                              ? "ui-accent border-transparent"
                              : "border-[var(--border-strong)]/40 bg-[var(--bg-surface)] hover:border-[var(--ui-accent-ink)]"
                          }`}
                        >
                          {isDone && <Check className="w-3 h-3 stroke-[3]" />}
                        </button>
                        <div className="min-w-0">
                          <p
                            className={`text-xs font-bold text-[var(--text-primary)] truncate ${
                              isDone ? "line-through opacity-55" : ""
                            }`}
                          >
                            {task.title}
                          </p>
                          <p className="text-[10px] text-[var(--text-muted)] truncate flex items-center gap-1">
                            <span
                              className="size-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: palette.accent }}
                            />
                            <span>{client?.name ?? "Interna"}</span>
                            {task.startTime && (
                              <span className="font-mono">· {task.startTime}</span>
                            )}
                            <span>· {TASK_STATUS_META[task.status].label}</span>
                          </p>
                        </div>
                      </div>

                      <Link
                        href={`/tasks?task=${encodeURIComponent(task.id)}`}
                        onClick={() => setOpen(false)}
                        title="Abrir en Tareas"
                        className="relative z-10 grid size-6 shrink-0 place-items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        <ArrowUpRight className="w-3 h-3" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
