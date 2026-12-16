"use client";
import { productionLabel, publicationOf, publishing } from "@/lib/taskWorkflow";

import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Copy, Plus, Trash2, Video } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { CLIENT_PALETTES, TASK_STATUS_META, TaskItem } from "@/lib/types";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import { trackButtonEdge } from "@/lib/trackButtonEdge";
import { AvatarStack } from "@/components/ui/AvatarStack";
import type { SimpleDate } from "./PlannerView";
import { canDeleteTask } from "@/lib/taskPermissions";

const DAY_LABELS = ["LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB", "DOM"];
const MONTH_SHORT = [
  "ene", "feb", "mar", "abr", "may", "jun",
  "jul", "ago", "sep", "oct", "nov", "dic",
];

interface WeekColumn {
  label: string;
  dayIndex: number;
  year: number;
  month: number;
  day: number;
  dateStr: string;
  isToday: boolean;
}

function getMondayOf(anchor: SimpleDate): Date {
  const d = new Date(anchor.year, anchor.month, anchor.day);
  const offset = (d.getDay() + 6) % 7; // 0 = Lunes .. 6 = Domingo
  d.setDate(d.getDate() - offset);
  return d;
}

function getIsoWeekNumber(date: Date): number {
  const utc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  return Math.ceil(((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
}

interface WeekGridProps {
  clientId: string;
  weekAnchor: SimpleDate;
  today: SimpleDate | null;
  onChangeWeekAnchor: (next: SimpleDate) => void;
  onGoToday: () => void;
  tasks: TaskItem[];
  selectedId: string;
  onSelect: (id: string) => void;
}

/**
 * Grilla semanal REAL con Drag & Drop entre días exactos,
 * navegación por semana (< / Hoy / >), reloj actual real y botón "+" por día.
 */
export function WeekGrid({
  clientId,
  weekAnchor,
  today,
  onChangeWeekAnchor,
  onGoToday,
  tasks,
  selectedId,
  onSelect,
}: WeekGridProps) {
  const {
    clients,
    members,
    currentUser,
    activeFlavor,
    moveTaskToDate,
    duplicateTask,
    deleteTask,
    addTask,
  } = useAppStore();
  const [dragId, setDragId] = useState<string | null>(null);
  const [overCol, setOverCol] = useState<number | null>(null);
  const [clockLabel, setClockLabel] = useState("");

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setClockLabel(
        `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`
      );
    };
    const boot = window.setTimeout(updateClock, 0);
    const interval = window.setInterval(updateClock, 30_000);
    return () => {
      window.clearTimeout(boot);
      window.clearInterval(interval);
    };
  }, []);

  const { columns, rangeLabel, isoWeek, containsToday } = useMemo(() => {
    const monday = getMondayOf(weekAnchor);
    const cols: WeekColumn[] = DAY_LABELS.map((label, idx) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + idx);
      const y = d.getFullYear();
      const m = d.getMonth();
      const day = d.getDate();
      const isToday = Boolean(
        today && today.year === y && today.month === m && today.day === day
      );
      return {
        label,
        dayIndex: idx,
        year: y,
        month: m,
        day,
        dateStr: `${String(day).padStart(2, "0")}/${String(m + 1).padStart(2, "0")}`,
        isToday,
      };
    });
    const first = cols[0];
    const last = cols[6];
    const thu = new Date(monday);
    thu.setDate(monday.getDate() + 3);
    const labelRange =
      first.month === last.month
        ? `${first.day} – ${last.day} ${MONTH_SHORT[last.month]} ${last.year}`
        : `${first.day} ${MONTH_SHORT[first.month]} – ${last.day} ${MONTH_SHORT[last.month]} ${last.year}`;
    return {
      columns: cols,
      rangeLabel: labelRange,
      isoWeek: getIsoWeekNumber(thu),
      containsToday: cols.some((c) => c.isToday),
    };
  }, [weekAnchor, today]);

  const shiftWeek = (deltaDays: number) => {
    const monday = getMondayOf(weekAnchor);
    monday.setDate(monday.getDate() + deltaDays);
    onChangeWeekAnchor({
      year: monday.getFullYear(),
      month: monday.getMonth(),
      day: monday.getDate(),
    });
  };

  const handleAddOnWeekCol = (col: WeekColumn) => {
    addTask({
      clientId,
      itemType: "publication",
      title: `${col.year}-${String(col.month + 1).padStart(2, "0")}-${String(col.day).padStart(2, "0")}-`,
      description: "",
      status: "borrador",
      priority: "media",
      category: activeFlavor.services[0] ?? "Gestión de Redes",
      contentType: "Flyer",
      platforms: clientId ? ["IG"] : [],
      platformStatuses: clientId ? { IG: "pendiente" } : {},
      pubCount: clientId ? 1 : 0,
      disCount: 1,
      vidCount: 0,
      progress: 0,
      notes: "",
      internalNotes: "",
      planYear: col.year,
      planMonth: col.month,
      planDay: col.day,
      dayIndex: col.dayIndex,
      durationDays: 1,
      startTime: "10:00",
      endTime: "11:00",
      dueDate: `${col.year}-${String(col.month + 1).padStart(2, "0")}-${String(col.day).padStart(2, "0")}`,
      assigneeIds: [],
      tags: [],
      localPaths: [],
      subtasks: [],
    });
  };

  return (
    <div className="ui-panel rounded-2xl p-3 sm:p-4 overflow-x-auto shadow-[var(--shadow-card)] space-y-3">
      {/* Navegación real de semanas */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-extrabold text-[#141413] capitalize">
            {rangeLabel}
          </span>
          <span className="rounded-md bg-[#FAF8F3] border border-[#E6E2D8] px-2 py-0.5 text-[10px] font-mono font-bold text-[#5C5A55]">
            Semana {isoWeek}
          </span>
        </div>
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => shiftWeek(-7)}
            aria-label="Semana anterior"
            className="w-7 h-7 rounded-lg border border-[#E6E2D8] hover:border-[#141413] flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          {!containsToday && (
            <button
              type="button"
              onClick={onGoToday}
              className="rounded-lg border border-[#E6E2D8] hover:border-[#141413] px-2.5 py-1 text-[11px] font-bold cursor-pointer"
            >
              Esta semana
            </button>
          )}
          <button
            type="button"
            onClick={() => shiftWeek(7)}
            aria-label="Semana siguiente"
            className="w-7 h-7 rounded-lg border border-[#E6E2D8] hover:border-[#141413] flex items-center justify-center cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="min-w-[910px] relative">
        <div className="grid grid-cols-7 gap-2.5 pb-3 border-b border-[#E6E2D8]">
          {columns.map((col, idx) => (
            <motion.div
              key={`${col.year}-${col.month}-${col.day}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, delay: idx * 0.018, ease: [0.22, 1, 0.36, 1] }}
              className={`rounded-xl py-2 px-2 flex items-center justify-between transition-colors ${
                col.isToday
                  ? "ui-accent shadow-xs"
                  : "bg-[var(--bg-canvas-alt)] text-[var(--text-primary)]"
              }`}
            >
              <div>
                <div className="text-[10px] font-bold tracking-wider uppercase opacity-85 flex items-center gap-1">
                  <span>{col.label}</span>
                  {col.isToday && (
                    <span className="rounded bg-current/10 px-1 text-[9px] font-extrabold">Hoy</span>
                  )}
                </div>
                <div className="text-xs font-extrabold tabular-nums mt-0.5">
                  {col.dateStr}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleAddOnWeekCol(col)}
                title={`Agregar el ${col.label} ${col.dateStr}`}
                className={`w-6 h-6 rounded-md flex items-center justify-center cursor-pointer ${
                  col.isToday
                    ? "bg-current/10 hover:bg-current/20"
                    : "bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--ui-accent-ink)] text-[var(--text-primary)]"
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          ))}
        </div>

        {/* Línea de hora actual real (solo visible en la semana actual) */}
        {containsToday && clockLabel && (
          <div className="relative flex items-center gap-2 my-3">
            <span className="ui-accent-soft inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold tabular-nums shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-current" />
              {clockLabel}
            </span>
            <div className="flex-1 border-t border-dashed border-[var(--ui-accent-border)]" />
          </div>
        )}

        <div className="grid grid-cols-7 gap-2.5 min-h-[260px] mt-2">
          {columns.map((col, idx) => {
            const dayTasks = tasks
              .filter(
                (t) =>
                  t.planYear === col.year &&
                  t.planMonth === col.month &&
                  t.planDay === col.day
              )
              .sort((a, b) => (a.startTime || "23:59").localeCompare(b.startTime || "23:59"));
            const isOver = overCol === idx;

            return (
              <motion.div
                key={`${col.year}-${col.month}-${col.day}`}
                initial={{ opacity: 0, y: 28 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.12 + idx * 0.07, ease: [0.22, 1, 0.36, 1] }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setOverCol(idx);
                }}
                onDragLeave={() => setOverCol(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragId) moveTaskToDate(dragId, col.year, col.month, col.day);
                  setDragId(null);
                  setOverCol(null);
                }}
                className={`min-w-0 overflow-hidden rounded-xl p-1.5 space-y-2.5 transition-colors ${
                  isOver
                    ? "bg-[var(--ui-accent-hover)] ring-2 ring-[var(--ui-accent-ink)]"
                    : col.isToday
                    ? "bg-[var(--ui-accent-soft)] ring-1 ring-[var(--ui-accent-border)]"
                    : "bg-[var(--planner-cell)] ring-1 ring-inset ring-[var(--border-subtle)]"
                }`}
              >
                {dayTasks.map((task) => {
                  const client = clients.find((c) => c.id === task.clientId);
                  const palette = client
                    ? CLIENT_PALETTES[client.palette]
                    : CLIENT_PALETTES.amber;
                  const isInternalNote = task.tags?.includes("nota_interna");
                  const statusMeta = TASK_STATUS_META[task.status];
                  const taskMembers = members.filter((m) =>
                    task.assigneeIds.includes(m.id)
                  );
                  const isSelected = task.id === selectedId;

                  return (
                    <motion.div
                      key={task.id}
                      data-open={isSelected}
                      draggable
                      onDragStart={() => setDragId(task.id)}
                      onDragEnd={() => {
                        setDragId(null);
                        setOverCol(null);
                      }}
                      onClick={() => onSelect(task.id)}
                      onPointerMove={trackButtonEdge}
                      whileHover={{ y: -3, scale: 1.01 }}
                      whileTap={{ scale: 0.99 }}
                      transition={MOTION_SPRINGS.snappy}
                      className={`pastel-surface week-planner-card group relative w-full min-w-0 text-left rounded-xl [--task-detail-radius:0.75rem] p-2.5 sm:p-3 border cursor-grab active:cursor-grabbing task-detail-card ui-edge-light ${
                        isSelected
                          ? "border-[color-mix(in_srgb,var(--ui-action-bg)_35%,transparent)]"
                          : task.status === "borrador"
                          ? "border-dashed border-[#0EA5E9]"
                          : "border-black/8"
                      } ${task.status === "descartada" ? "opacity-60" : ""}`}
                      style={{
                        backgroundColor:
                          task.status === "borrador" ? "#E0F2FE" : palette.bg,
                        color:
                          task.status === "borrador"
                            ? "#0369A1"
                            : palette.textOnPastel,
                        "--ui-action-bg":
                          task.status === "borrador" ? "#0EA5E9" : palette.accent,
                      } as React.CSSProperties}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="keep-light rounded-md bg-white/80 px-1.5 py-0.5 text-[9.5px] font-bold text-[#141413]">
                          {task.contentType}
                        </span>
                        <div className="hidden group-hover:flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              duplicateTask(task.id);
                            }}
                            className="w-5 h-5 rounded bg-white/80 flex items-center justify-center cursor-pointer"
                            title="Duplicar"
                          >
                            <Copy className="w-2.5 h-2.5" />
                          </button>
                          {canDeleteTask(task, currentUser) && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteTask(task.id);
                              }}
                              className="w-5 h-5 rounded bg-white/80 flex items-center justify-center cursor-pointer"
                              title="Eliminar (solo creador)"
                            >
                              <Trash2 className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <p
                        className={`text-xs font-extrabold leading-snug break-words [overflow-wrap:anywhere] ${
                          task.status === "descartada" ? "line-through" : ""
                        }`}
                      >
                        {task.title}
                      </p>

                      {task.platforms.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {task.platforms.map((p) => (
                            <span
                              key={p}
                              className="rounded bg-[#141413]/10 px-1 text-[9px] font-bold"
                            >
                              {p}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1">
                        <AvatarStack members={taskMembers} max={2} size="xs" />
                        {!isInternalNote && <span className="keep-light rounded-md px-1.5 py-0.5 text-[9.5px] font-bold"
                          style={{backgroundColor:publishing[publicationOf(task)].bg,color:publishing[publicationOf(task)].fg}}>
                          {publishing[publicationOf(task)].label}
                        </span>}
                        {task.hasMeeting ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#141413] text-white px-2 py-0.5 text-[9.5px] font-semibold">
                            <Video className="w-2.5 h-2.5" /> Unirse
                          </span>
                        ) : (
                          <span
                            className="rounded-md px-1.5 py-0.5 text-[9.5px] font-bold"
                            style={{
                              backgroundColor: statusMeta.bg,
                              color: statusMeta.fg,
                            }}
                          >
                            {isInternalNote ? statusMeta.label : productionLabel(task.status)}
                          </span>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
