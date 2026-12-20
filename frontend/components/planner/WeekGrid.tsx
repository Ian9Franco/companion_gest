"use client";
import {
  isPlannerEntryComplete,
  plannerEntryRowClass,
  plannerEntryRowTone,
  productionLabel,
  publicationOf,
  publishing,
} from "@/lib/taskWorkflow";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Clock, Plus, Video } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { CLIENT_PALETTES, TASK_STATUS_META, TaskItem } from "@/lib/types";
import { edgeLightProps } from "@/components/ui/EdgeLight";
import { AvatarStack } from "@/components/ui/AvatarStack";
import type { SimpleDate } from "./PlannerView";
import { canDeleteTask } from "@/lib/taskPermissions";
import {
  PlannerTaskHoverCard,
  type HoveredPlannerItem,
} from "./PlannerTaskHoverCard";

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
 * Grilla semanal estilo Schedule editorial:
 * - Responsive real (1 col en móvil, 2 en tablet, 7 columnas sin desbordes en desktop `lg+`).
 * - 100% tokens de theme/flavor (mañana, tarde, noche y Palo Alto / Fanger / Companion).
 * - Hover zoom + tarjeta flotante ampliada (`PlannerTaskHoverCard`) para ver el detalle completo sin recortes.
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
  const [hovered, setHovered] = useState<HoveredPlannerItem | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  const scheduleHide = () => {
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => setHovered(null), 130);
  };

  const cancelHide = () => {
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  };

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setClockLabel(
        `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`,
      );
    };
    const boot = window.setTimeout(updateClock, 0);
    const interval = window.setInterval(updateClock, 30_000);
    const clearHover = () => setHovered(null);
    window.addEventListener("scroll", clearHover, true);
    return () => {
      window.clearTimeout(boot);
      window.clearInterval(interval);
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      window.removeEventListener("scroll", clearHover, true);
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
        today && today.year === y && today.month === m && today.day === day,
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
    setHovered(null);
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

  const hoveredClient = hovered
    ? clients.find((c) => c.id === hovered.task.clientId)
    : undefined;
  const hoveredAssignees = hovered
    ? members.filter((m) => hovered.task.assigneeIds.includes(m.id))
    : [];

  return (
    <div className="ui-panel rounded-2xl p-3 sm:p-4 shadow-[var(--shadow-card)] space-y-3 min-w-0 max-w-full overflow-hidden">
      {/* Encabezado estilo Schedule: rango + leyenda de estados + navegación < Hoy > */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2.5 border-b border-[var(--border-subtle)]">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="text-sm font-extrabold text-[var(--text-primary)] capitalize">
            {rangeLabel}
          </span>
          <span className="rounded-md bg-[var(--bg-canvas-alt)] border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-mono font-bold text-[var(--text-secondary)]">
            Semana {isoWeek}
          </span>
          {containsToday && clockLabel && (
            <span className="ui-accent inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-mono font-extrabold tabular-nums">
              <Clock className="w-2.5 h-2.5" />
              {clockLabel}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Leyenda minimalista inspirada en Schedule */}
          <div className="hidden xl:flex items-center gap-2.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1">
              <span className="size-2 rounded-xs border border-[var(--border-strong)]/45 bg-[var(--bg-surface)]" />
              Planificada
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="size-2 rounded-xs bg-[var(--ui-action-bg)]" />
              En progreso
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="size-2 rounded-full bg-[#16A34A]" />
              Completada
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="size-2 rounded-xs border border-dashed border-[#0EA5E9] bg-[#0EA5E9]/15" />
              Borrador
            </span>
          </div>

          <div className="inline-flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
            <button
              type="button"
              onClick={() => shiftWeek(-7)}
              aria-label="Semana anterior"
              className="w-7 h-7 rounded-lg hover:bg-[var(--ui-hover)] text-[var(--text-primary)] flex items-center justify-center cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onGoToday}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors ${
                containsToday
                  ? "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  : "ui-accent-soft"
              }`}
            >
              Hoy
            </button>
            <button
              type="button"
              onClick={() => shiftWeek(7)}
              aria-label="Semana siguiente"
              className="w-7 h-7 rounded-lg hover:bg-[var(--ui-hover)] text-[var(--text-primary)] flex items-center justify-center cursor-pointer transition-colors"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Grilla responsive de 7 días sin desbordes */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2 min-w-0">
        {columns.map((col, idx) => {
          const dayTasks = tasks
            .filter(
              (t) =>
                t.planYear === col.year &&
                t.planMonth === col.month &&
                t.planDay === col.day,
            )
            .sort((a, b) => (a.startTime || "23:59").localeCompare(b.startTime || "23:59"));
          const isOver = overCol === idx;

          return (
            <motion.div
              key={`${col.year}-${col.month}-${col.day}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: idx * 0.025, ease: [0.22, 1, 0.36, 1] }}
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
              className={`min-w-0 max-w-full rounded-xl border flex flex-col overflow-hidden [contain:layout_style] transition-colors duration-200 ${
                isOver
                  ? "bg-[var(--ui-accent-soft)] border-[var(--ui-accent-ink)] border-dashed ring-2 ring-[var(--ui-accent-ink)]/30 shadow-[var(--ui-shadow-hover)]"
                  : col.isToday
                    ? "bg-[var(--ui-accent-soft)]/55 border-[var(--ui-accent-border)]"
                    : "bg-[var(--planner-cell)] border-[var(--border-subtle)]"
              }`}
            >
              {/* Cabecera de columna */}
              <div
                className={`flex items-center justify-between gap-1.5 px-2.5 py-2 border-b ${
                  col.isToday
                    ? "border-[var(--ui-accent-border)] bg-[var(--ui-accent-soft)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-canvas-alt)]/55"
                }`}
              >
                <div className="min-w-0 flex items-baseline gap-1.5">
                  <span
                    className={`text-[10px] font-extrabold tracking-wider uppercase ${
                      col.isToday
                        ? "text-[var(--ui-accent-ink)]"
                        : "text-[var(--text-muted)]"
                    }`}
                  >
                    {col.label}
                  </span>
                  <span className="text-xs font-extrabold tabular-nums text-[var(--text-primary)]">
                    {col.dateStr}
                  </span>
                  {col.isToday && (
                    <span className="ui-accent rounded px-1 py-0.2 text-[8.5px] font-extrabold uppercase">
                      Hoy
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleAddOnWeekCol(col)}
                  title={`Agregar el ${col.label} ${col.dateStr}`}
                  className="w-6 h-6 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--ui-accent-ink)] text-[var(--text-primary)] flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>

              {/* Piezas del día */}
              <div className="p-1.5 space-y-1.5 flex-1 min-h-[120px] lg:min-h-[260px] min-w-0">
                {dayTasks.map((task) => {
                  const client = clients.find((c) => c.id === task.clientId);
                  const palette = client
                    ? CLIENT_PALETTES[client.palette]
                    : CLIENT_PALETTES.amber;
                  const isInternalNote = task.tags?.includes("nota_interna");
                  const statusMeta = TASK_STATUS_META[task.status];
                  const taskMembers = members.filter((m) =>
                    task.assigneeIds.includes(m.id),
                  );
                  const isSelected = task.id === selectedId;
                  const isInProgress = task.status === "en_progreso";
                  const isDraft = task.status === "borrador";
                  const rowToneClass = plannerEntryRowClass(plannerEntryRowTone(task));
                  const entryComplete = isPlannerEntryComplete(task);

                  return (
                    <div
                      key={task.id}
                      data-open={isSelected}
                      draggable
                      onDragStart={() => {
                        setHovered(null);
                        setDragId(task.id);
                      }}
                      onDragEnd={() => {
                        setDragId(null);
                        setOverCol(null);
                      }}
                      onClick={() => onSelect(task.id)}
                      {...edgeLightProps()}
                      onMouseEnter={(e) => {
                        if (dragId) return;
                        cancelHide();
                        setHovered({
                          task,
                          rect: e.currentTarget.getBoundingClientRect(),
                        });
                      }}
                      onMouseLeave={scheduleHide}
                      className={`ui-edge-light week-planner-card group relative w-full min-w-0 max-w-full overflow-hidden text-left rounded-xl p-2 border cursor-grab active:cursor-grabbing [contain:layout_style] motion-safe:transition-[transform,box-shadow,border-color,background-color,opacity] motion-safe:duration-200 motion-safe:ease-out motion-safe:hover:scale-[1.025] motion-safe:hover:-translate-y-0.5 hover:z-20 ${
                        isInProgress
                          ? "ui-action border-transparent shadow-xs"
                          : isDraft
                            ? "bg-[var(--bg-surface)] text-[var(--text-primary)] border-dashed border-[#0EA5E9]"
                            : rowToneClass ||
                              "ui-selectable-surface bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-subtle)]"
                      } ${
                        isSelected
                          ? "ring-2 ring-[var(--ui-accent-ink)]"
                          : ""
                      } ${dragId === task.id ? "opacity-45 scale-[0.97] ring-2 ring-dashed ring-[var(--ui-accent-ink)]" : ""} ${task.status === "descartada" ? "opacity-55" : ""}`}
                    >
                      {/* Fila superior: Hora / Tipo + punto de cliente */}
                      <div className="relative z-10 flex items-center justify-between gap-1 min-w-0 mb-1">
                        <span
                          className={`inline-flex items-center gap-1 text-[9.5px] font-mono font-bold truncate ${
                            isInProgress
                              ? "opacity-90"
                              : "text-[var(--text-muted)]"
                          }`}
                        >
                          <span
                            className="size-2 rounded-full shrink-0"
                            style={{ backgroundColor: palette.accent }}
                          />
                          <span className="truncate">
                            {task.startTime
                              ? `${task.startTime}${task.endTime ? `–${task.endTime}` : ""}`
                              : task.contentType}
                          </span>
                        </span>

                        <span
                          className={`rounded px-1 py-0.2 text-[9px] font-extrabold shrink-0 max-w-[74px] truncate ${
                            isInProgress
                              ? "bg-white/18 text-current"
                              : "bg-[var(--bg-canvas-alt)] text-[var(--text-secondary)]"
                          }`}
                        >
                          {task.contentType}
                        </span>
                      </div>

                      {/* Título contenido sin desbordar */}
                      <p
                        className={`relative z-10 text-[11.5px] font-extrabold leading-snug line-clamp-2 break-words [overflow-wrap:anywhere] ${
                          entryComplete ? "planner-entry-strike" : ""
                        }`}
                      >
                        {task.title}
                      </p>

                      {/* Pie compacto: Avatares + estado */}
                      <div className="relative z-10 mt-2 flex items-center justify-between gap-1 min-w-0">
                        <div className="min-w-0 shrink-0">
                          {taskMembers.length > 0 ? (
                            <AvatarStack members={taskMembers} max={2} size="xs" />
                          ) : (
                            <span
                              className={`text-[9px] font-semibold truncate block max-w-[68px] ${
                                isInProgress ? "opacity-80" : "text-[var(--text-muted)]"
                              }`}
                            >
                              {client?.name ?? "Sin asig."}
                            </span>
                          )}
                        </div>

                        {task.hasMeeting ? (
                          <span className="inline-flex items-center gap-0.5 rounded bg-[#16A34A] text-white px-1.5 py-0.5 text-[9px] font-bold shrink-0">
                            <Video className="w-2.5 h-2.5" /> Meet
                          </span>
                        ) : (
                          <span
                            className="keep-light inline-flex items-center gap-1 rounded px-1.5 py-0.2 text-[9px] font-bold truncate max-w-[92px]"
                            style={
                              isInternalNote
                                ? { backgroundColor: statusMeta.bg, color: statusMeta.fg }
                                : {
                                    backgroundColor: publishing[publicationOf(task)].bg,
                                    color: publishing[publicationOf(task)].fg,
                                  }
                            }
                          >
                            {isInternalNote
                              ? statusMeta.label
                              : publishing[publicationOf(task)].label}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          );
        })}
      </div>

      <PlannerTaskHoverCard
        hovered={hovered}
        client={hoveredClient}
        assignees={hoveredAssignees}
        canDelete={hovered ? canDeleteTask(hovered.task, currentUser) : false}
        onMouseEnterCard={cancelHide}
        onMouseLeaveCard={scheduleHide}
        onOpenTask={(id) => {
          setHovered(null);
          onSelect(id);
        }}
        onDuplicate={(id) => {
          setHovered(null);
          duplicateTask(id);
        }}
        onDelete={(id) => {
          setHovered(null);
          deleteTask(id);
        }}
      />
    </div>
  );
}
