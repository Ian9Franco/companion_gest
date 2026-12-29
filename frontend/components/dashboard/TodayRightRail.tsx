"use client";

import { sparkleOnCompletion } from "@/lib/seasonalEvents";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { CLIENT_PALETTES, TASK_STATUS_META, TaskItem } from "@/lib/types";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import { AvatarStack } from "@/components/ui/AvatarStack";
import { getArgentineHoliday } from "@/lib/argentinaHolidays";

const WEEKDAYS = ["LU", "MA", "MI", "JU", "VI", "SA", "DO"];
const MONTH_NAMES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];
const MONTH_SHORT = [
  "Ene", "Feb", "Mar", "Abr", "May", "Jun",
  "Jul", "Ago", "Sep", "Oct", "Nov", "Dic",
];

interface CalendarDate {
  year: number;
  month: number; // 0..11
  day: number; // 1..31
}

interface CalendarCell extends CalendarDate {
  inMonth: boolean;
}

interface CalendarWeek {
  isoWeek: number;
  days: CalendarCell[];
}

function dateKey(d: CalendarDate): string {
  return `${d.year}-${d.month}-${d.day}`;
}

function calendarDateIso(d: CalendarDate): string {
  return `${d.year}-${String(d.month + 1).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;
}

function sameDate(a: CalendarDate | null, b: CalendarDate | null): boolean {
  if (!a || !b) return false;
  return a.year === b.year && a.month === b.month && a.day === b.day;
}

/** Número de semana ISO 8601 (lunes como primer día de la semana). */
function getIsoWeekNumber(year: number, month: number, day: number): number {
  const utc = new Date(Date.UTC(year, month, day));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  return Math.ceil(((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
}

/** Construye la grilla mensual real (semanas lunes..domingo, cubriendo los 28..31 días). */
function buildCalendarWeeks(year: number, month: number): CalendarWeek[] {
  const firstOfMonth = new Date(year, month, 1);
  const leadingEmpty = (firstOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const prevMonth = month === 0 ? 11 : month - 1;
  const prevYear = month === 0 ? year - 1 : year;
  const daysInPrevMonth = new Date(prevYear, prevMonth + 1, 0).getDate();

  const nextMonth = month === 11 ? 0 : month + 1;
  const nextYear = month === 11 ? year + 1 : year;

  const cells: CalendarCell[] = [];

  for (let i = leadingEmpty - 1; i >= 0; i--) {
    cells.push({
      year: prevYear,
      month: prevMonth,
      day: daysInPrevMonth - i,
      inMonth: false,
    });
  }

  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ year, month, day: d, inMonth: true });
  }

  let nextDay = 1;
  while (cells.length % 7 !== 0) {
    cells.push({ year: nextYear, month: nextMonth, day: nextDay++, inMonth: false });
  }

  const weeks: CalendarWeek[] = [];
  for (let i = 0; i < cells.length; i += 7) {
    const slice = cells.slice(i, i + 7);
    const thu = slice[3];
    weeks.push({
      isoWeek: getIsoWeekNumber(thu.year, thu.month, thu.day),
      days: slice,
    });
  }
  return weeks;
}

/** Devuelve la fecha programada de una tarea (planYear/planMonth/planDay o dueDate YYYY-MM-DD). */
function getTaskCalendarDate(task: TaskItem): CalendarDate | null {
  if (
    Number.isFinite(task.planYear) &&
    task.planYear > 2000 &&
    Number.isFinite(task.planMonth) &&
    task.planMonth >= 0 &&
    task.planMonth <= 11 &&
    Number.isFinite(task.planDay) &&
    task.planDay >= 1 &&
    task.planDay <= 31
  ) {
    return { year: task.planYear, month: task.planMonth, day: task.planDay };
  }
  const isoMatch = task.dueDate?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return {
      year: Number(isoMatch[1]),
      month: Number(isoMatch[2]) - 1,
      day: Number(isoMatch[3]),
    };
  }
  return null;
}

function formatClock(now: Date): string {
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

interface RollingTextProps {
  value: string | number;
  direction?: number;
  className?: string;
}

/**
 * Texto tipo odómetro / rodillo vertical (ej. cambio de mes, año o día seleccionado).
 * Respeta prefers-reduced-motion.
 */
function RollingText({ value, direction = 1, className = "" }: RollingTextProps) {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) {
    return <span className={className}>{value}</span>;
  }
  const travel = direction >= 0 ? "105%" : "-105%";
  const exitTravel = direction >= 0 ? "-105%" : "105%";
  return (
    <span className={`relative inline-flex overflow-hidden align-bottom ${className}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={String(value)}
          initial={{ y: travel, opacity: 0 }}
          animate={{ y: "0%", opacity: 1 }}
          exit={{ y: exitTravel, opacity: 0 }}
          transition={{
            duration: 0.34,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="inline-block will-change-transform"
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

interface RippleOrigin {
  row: number;
  col: number;
  seq: number;
  mode: "day" | "month";
  direction: number;
}

interface TodayRightRailProps {
  tasks?: TaskItem[];
  onSelectTask?: (taskId: string) => void;
  /** Notifica cuando hay texto sin guardar en el alta rápida. */
  onDirtyChange?: (dirty: boolean) => void;
}

/**
 * Mini-Planificador contextual del Dashboard:
 * - Mini-calendario mensual real con cambio de mes/día y puntos de carga.
 * - Botón "Añadir evento" vinculado al día seleccionado + creación rápida inline para ese día.
 * - Filtro del Dashboard y check rápido de estado en cada tarjeta del timeline.
 */
export function TodayRightRail({ tasks: propTasks, onSelectTask, onDirtyChange }: TodayRightRailProps) {
  const {
    tasks: storeTasks,
    clients,
    members,
    currentUser,
    activeFlavor,
    activeClientFilter,
    onlyMyTasks,
    openNewTaskModal,
    addTask,
    updateTaskStatus,
  } = useAppStore();

  const prefersReducedMotion = useReducedMotion();
  const [today, setToday] = useState<CalendarDate | null>(null);
  const [viewYear, setViewYear] = useState(2026);
  const [viewMonth, setViewMonth] = useState(11);
  const [selectedDate, setSelectedDate] = useState<CalendarDate>({
    year: 2026,
    month: 11,
    day: 13,
  });
  const [monthDirection, setMonthDirection] = useState(1);
  const [dayDirection, setDayDirection] = useState(1);
  const [ripple, setRipple] = useState<RippleOrigin | null>(null);
  const rippleSeqRef = useRef(0);
  const gridContainerRef = useRef<HTMLDivElement | null>(null);
  const [clockLabel, setClockLabel] = useState("");
  const [quickTitle, setQuickTitle] = useState("");

  const triggerRipple = (
    mode: "day" | "month",
    row: number,
    col: number,
    direction: number
  ) => {
    rippleSeqRef.current += 1;
    setRipple({ row, col, seq: rippleSeqRef.current, mode, direction });
  };

  useEffect(() => {
    onDirtyChange?.(quickTitle.trim().length > 0);
  }, [quickTitle, onDirtyChange]);

  useEffect(() => {
    return () => {
      onDirtyChange?.(false);
    };
  }, [onDirtyChange]);

  useEffect(() => {
    const syncToNow = (jumpSelection: boolean) => {
      const now = new Date();
      const realToday: CalendarDate = {
        year: now.getFullYear(),
        month: now.getMonth(),
        day: now.getDate(),
      };
      setToday(realToday);
      setClockLabel(formatClock(now));
      if (jumpSelection) {
        setViewYear(realToday.year);
        setViewMonth(realToday.month);
        setSelectedDate(realToday);
      }
    };

    const bootTimer = window.setTimeout(() => syncToNow(true), 0);
    const tick = window.setInterval(() => syncToNow(false), 30_000);
    return () => {
      window.clearTimeout(bootTimer);
      window.clearInterval(tick);
    };
  }, []);

  const weeks = useMemo(
    () => buildCalendarWeeks(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  useEffect(() => {
    if (prefersReducedMotion || !ripple || !gridContainerRef.current) return;
    const nodes =
      gridContainerRef.current.querySelectorAll<HTMLElement>("[data-cal-cell]");
    const totalRows = Math.max(1, weeks.length);

    nodes.forEach((el) => {
      const r = Number(el.dataset.calRow ?? 0);
      const c = Number(el.dataset.calCol ?? 0);

      if (ripple.mode === "month") {
        const colWeight = ripple.direction >= 0 ? c : 6 - c;
        const rowWeight = totalRows - 1 - r;
        const waveIndex = colWeight * 0.85 + rowWeight * 0.55;
        const lift = ripple.direction >= 0 ? 8 : -8;
        el.animate(
          [
            {
              transform: `translate3d(0, ${lift}px, 0) scale(0.8)`,
              opacity: 0.32,
            },
            {
              transform: "translate3d(0, -4.5px, 0) scale(1.13)",
              opacity: 1,
              offset: 0.52,
            },
            {
              transform: "translate3d(0, 0, 0) scale(1)",
              opacity: 1,
            },
          ],
          {
            duration: 440,
            delay: waveIndex * 28,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            fill: "backwards",
          }
        );
      } else {
        const dist = Math.hypot(r - ripple.row, c - ripple.col);
        const falloff = Math.max(0, 1 - dist / 6.2);
        if (falloff <= 0.05) return;
        const amp = 5 * falloff;
        const scalePeak = 1 + 0.14 * falloff;
        el.animate(
          [
            { transform: "translate3d(0, 0, 0) scale(1)" },
            {
              transform: `translate3d(0, -${amp}px, 0) scale(${scalePeak})`,
              offset: 0.42,
            },
            {
              transform: `translate3d(0, ${0.9 * falloff}px, 0) scale(0.985)`,
              offset: 0.74,
            },
            { transform: "translate3d(0, 0, 0) scale(1)" },
          ],
          {
            duration: 420,
            delay: dist * 32,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          }
        );
      }
    });
  }, [ripple, prefersReducedMotion, weeks.length]);

  const sourceTasks = propTasks ?? storeTasks;

  const taskCountByDate = useMemo(() => {
    const counts = new Map<string, number>();
    for (const task of sourceTasks) {
      const d = getTaskCalendarDate(task);
      if (!d) continue;
      const key = dateKey(d);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [sourceTasks]);

  const selectedKey = dateKey(selectedDate);
  const selectedIso = calendarDateIso(selectedDate);
  const selectedHoliday = useMemo(
    () => getArgentineHoliday(selectedIso),
    [selectedIso],
  );
  const selectedDayTasks = useMemo(() => {
    return sourceTasks
      .filter((t) => {
        const d = getTaskCalendarDate(t);
        return d ? dateKey(d) === selectedKey : false;
      })
      .sort((a, b) => (a.startTime || "23:59").localeCompare(b.startTime || "23:59"));
  }, [sourceTasks, selectedKey]);

  const goPrevMonth = () => {
    setMonthDirection(-1);
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
    triggerRipple("month", 2, 6, -1);
  };

  const goNextMonth = () => {
    setMonthDirection(1);
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
    triggerRipple("month", 2, 0, 1);
  };

  const goToday = () => {
    if (!today) return;
    const prevYm = viewYear * 12 + viewMonth;
    const nextYm = today.year * 12 + today.month;
    const dir = nextYm >= prevYm ? 1 : -1;
    const prevDateVal =
      selectedDate.year * 10000 + selectedDate.month * 100 + selectedDate.day;
    const nextDateVal = today.year * 10000 + today.month * 100 + today.day;
    setDayDirection(nextDateVal >= prevDateVal ? 1 : -1);
    if (nextYm !== prevYm) {
      setMonthDirection(dir);
      setViewYear(today.year);
      setViewMonth(today.month);
      triggerRipple("month", 2, dir > 0 ? 0 : 6, dir);
    } else {
      const targetWeeks = buildCalendarWeeks(today.year, today.month);
      let rIdx = 2;
      let cIdx = 3;
      targetWeeks.forEach((w, r) =>
        w.days.forEach((d, c) => {
          if (sameDate(d, today)) {
            rIdx = r;
            cIdx = c;
          }
        })
      );
      triggerRipple("day", rIdx, cIdx, nextDateVal >= prevDateVal ? 1 : -1);
    }
    setSelectedDate(today);
  };

  const handleSelectCell = (cell: CalendarCell, rowIdx: number, colIdx: number) => {
    const prevDateVal =
      selectedDate.year * 10000 + selectedDate.month * 100 + selectedDate.day;
    const nextDateVal = cell.year * 10000 + cell.month * 100 + cell.day;
    const dir = nextDateVal >= prevDateVal ? 1 : -1;
    setDayDirection(dir);
    setSelectedDate({ year: cell.year, month: cell.month, day: cell.day });
    if (!cell.inMonth) {
      const prevYm = viewYear * 12 + viewMonth;
      const nextYm = cell.year * 12 + cell.month;
      const mDir = nextYm >= prevYm ? 1 : -1;
      setMonthDirection(mDir);
      setViewYear(cell.year);
      setViewMonth(cell.month);
      triggerRipple("month", rowIdx, colIdx, mDir);
    } else {
      triggerRipple("day", rowIdx, colIdx, dir);
    }
  };

  const handleQuickCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const title = quickTitle.trim();
    if (!title) return;
    const jsDay = new Date(selectedDate.year, selectedDate.month, selectedDate.day).getDay();
    const dayIndex = jsDay === 0 ? 6 : jsDay - 1;
    const activeClientId =
      activeClientFilter !== "all" &&
      clients.some((c) => c.id === activeClientFilter && !c.archivedAt)
        ? activeClientFilter
        : "";
    addTask({
      clientId: activeClientId,
      itemType: "task",
      title,
      description: "",
      status: "planificada",
      priority: "media",
      category: activeFlavor.services[0] ?? "Gestión de Redes",
      contentType: "Diseño",
      platforms: [],
      platformStatuses: {},
      pubCount: 0,
      disCount: 0,
      vidCount: 0,
      progress: 0,
      notes: "",
      internalNotes: "",
      planYear: selectedDate.year,
      planMonth: selectedDate.month,
      planDay: selectedDate.day,
      dayIndex,
      durationDays: 1,
      startTime: "10:00",
      endTime: "11:00",
      dueDate: `${selectedDate.year}-${String(selectedDate.month + 1).padStart(2, "0")}-${String(selectedDate.day).padStart(2, "0")}`,
      assigneeIds: [],
      tags: [],
      localPaths: [],
      subtasks: [],
    });
    setQuickTitle("");
  };

  const isSelectedToday = sameDate(selectedDate, today);
  const isViewingTodayMonth =
    today !== null && viewYear === today.year && viewMonth === today.month;
  const showTodayButton = today !== null && (!isSelectedToday || !isViewingTodayMonth);

  const selectedHeaderLabel = `${MONTH_SHORT[selectedDate.month]} ${selectedDate.day}`;
  const selectedLongSubtitle = isSelectedToday
    ? `Hoy · ${onlyMyTasks ? "Mis tareas" : "Todo el equipo"}`
    : `${selectedDate.day} de ${MONTH_NAMES[selectedDate.month]} ${selectedDate.year}`;

  return (
    <aside className="rounded-[24px] ui-panel min-w-0 w-full p-3 sm:p-4 flex flex-col gap-4 xl:h-[calc(100dvh-9rem)] xl:max-h-[calc(100dvh-9rem)] xl:overflow-hidden">
      {/* Mini-Calendario real (fijo) */}
      <div className="shrink-0 rounded-[20px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-2.5 sm:p-3">
        <div className="flex items-center justify-between gap-1 mb-3">
          <button
            type="button"
            onClick={goPrevMonth}
            aria-label="Mes anterior"
            className="w-8 h-8 rounded-full hover:bg-[var(--ui-accent-hover)] flex items-center justify-center text-[var(--text-primary)] cursor-pointer transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-editorial text-base font-bold text-[var(--text-primary)] inline-flex items-baseline gap-1.5 whitespace-nowrap">
              <RollingText value={MONTH_NAMES[viewMonth]} direction={monthDirection} />
              <RollingText
                value={viewYear}
                direction={monthDirection}
                className="tabular-nums"
              />
            </span>
            {showTodayButton && (
              <button
                type="button"
                onClick={goToday}
                className="rounded-full border border-[#E6E2D8] bg-[#FAF8F3] hover:border-[#141413] px-2 py-0.5 text-[10px] font-bold text-[#141413] cursor-pointer transition-colors shrink-0"
              >
                Hoy
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={goNextMonth}
            aria-label="Mes siguiente"
            className="w-8 h-8 rounded-full hover:bg-[var(--ui-accent-hover)] flex items-center justify-center text-[var(--text-primary)] cursor-pointer transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-8 gap-0.5 sm:gap-1 text-center text-[10px] font-bold text-[var(--text-muted)] mb-1.5">
          {WEEKDAYS.map((w) => (
            <span key={w}>{w}</span>
          ))}
          <span className="text-[var(--text-muted)]">SEM</span>
        </div>

        <div ref={gridContainerRef} className="space-y-1 overflow-x-clip py-0.5">
          {weeks.map((week, rowIdx) => (
            <div
              key={`row-${rowIdx}`}
              className="grid grid-cols-8 gap-1 items-center text-center"
            >
              {week.days.map((cell, colIdx) => {
                const key = dateKey(cell);
                const active = sameDate(cell, selectedDate);
                const isTodayCell = sameDate(cell, today);
                const count = taskCountByDate.get(key) ?? 0;
                const cellIso = calendarDateIso(cell);
                const arHoliday = getArgentineHoliday(cellIso);
                const taskHint =
                  count > 0
                    ? `${count} ${count === 1 ? "tarea" : "tareas"}`
                    : null;
                const titleParts = [
                  arHoliday ? `🇦🇷 Feriado: ${arHoliday.name}` : null,
                  `${cell.day} ${MONTH_SHORT[cell.month]}`,
                  taskHint,
                ].filter(Boolean);

                return (
                  <div
                    key={key}
                    data-cal-cell="true"
                    data-cal-row={rowIdx}
                    data-cal-col={colIdx}
                    className="will-change-transform flex items-center justify-center"
                  >
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.9 }}
                      onClick={() => handleSelectCell(cell, rowIdx, colIdx)}
                      title={titleParts.join(" · ")}
                      aria-pressed={active}
                      aria-current={isTodayCell ? "date" : undefined}
                      data-showcase-today={isTodayCell ? "true" : undefined}
                      data-outside={!cell.inMonth}
                      data-ar-holiday={arHoliday ? "true" : undefined}
                      className="calendar-day calendar-day-morph relative h-8 w-full max-w-8 mx-auto rounded-full text-xs font-semibold tabular-nums cursor-pointer flex items-center justify-center"
                    >
                      {active && (
                        <motion.span
                          aria-hidden
                          layoutId="dashboard-mini-cal-selected"
                          transition={{
                            type: "spring",
                            stiffness: 460,
                            damping: 32,
                            mass: 0.7,
                          }}
                          className="absolute inset-0 z-0 rounded-full bg-[var(--ui-accent)] shadow-[0_2px_8px_color-mix(in_srgb,var(--ui-accent)_22%,transparent)]"
                        />
                      )}
                      <span className="relative z-10 leading-none">{cell.day}</span>
                      {count > 0 && (
                        <span className="day-marker z-10" aria-hidden="true" />
                      )}
                    </motion.button>
                  </div>
                );
              })}
              <motion.span
                key={`w-${viewYear}-${viewMonth}-${week.isoWeek}-${ripple?.mode === "month" ? ripple.seq : 0}`}
                initial={
                  prefersReducedMotion || ripple?.mode !== "month"
                    ? false
                    : { opacity: 0.3, y: monthDirection >= 0 ? 5 : -5 }
                }
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.32,
                  delay: ripple?.mode === "month" ? rowIdx * 0.035 : 0,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="text-[10px] font-semibold text-[color-mix(in_srgb,var(--accent-brand-alt)_52%,var(--text-muted))] tabular-nums"
              >
                W{week.isoWeek}
              </motion.span>
            </div>
          ))}
        </div>

        <div className="mt-2 flex items-center justify-center gap-1.5 text-[10px] font-semibold text-[var(--text-muted)]">
          <span
            className="size-2.5 rounded-full shrink-0 border border-[color-mix(in_srgb,var(--calendar-ar-holiday-marker)_40%,var(--border-subtle))]"
            style={{ backgroundColor: "var(--calendar-ar-holiday-bg)" }}
            aria-hidden
          />
          <span>Feriado AR</span>
        </div>

        <motion.button
          type="button"
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.98 }}
          transition={MOTION_SPRINGS.snappy}
          onClick={() => openNewTaskModal(selectedDate)}
          className="ui-accent mt-3 w-full rounded-xl py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:brightness-95 transition-[filter] cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Añadir evento · {selectedHeaderLabel}</span>
        </motion.button>
      </div>

      {/* Mini-Planificador del día seleccionado (header y alta rápida fijos, solo scrollean las tareas) */}
      <div className="flex flex-col flex-1 min-h-0 pt-3 border-t border-[#E6E2D8] gap-3">
        <div className="shrink-0 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-sm font-bold text-[#141413] inline-flex items-baseline gap-1">
                <RollingText value={MONTH_SHORT[selectedDate.month]} direction={dayDirection} />
                <RollingText
                  value={selectedDate.day}
                  direction={dayDirection}
                  className="tabular-nums"
                />
              </h3>
              <span className="rounded-full bg-[#F2EFE9] px-2 py-0.5 text-[10px] font-bold text-[#5C5A55] tabular-nums inline-flex items-center">
                <RollingText value={selectedDayTasks.length} direction={dayDirection} />
              </span>
              {selectedHoliday && (
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-bold max-w-full truncate border border-[color-mix(in_srgb,var(--calendar-ar-holiday-marker)_35%,var(--border-subtle))]"
                  style={{
                    backgroundColor: "var(--calendar-ar-holiday-bg)",
                    color: "var(--calendar-ar-holiday-ink)",
                  }}
                  title={selectedHoliday.name}
                >
                  Feriado · {selectedHoliday.name}
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#5C5A55] truncate">{selectedLongSubtitle}</p>
          </div>
          <Link
            href="/planner"
            className="ui-action rounded-full px-3 py-1.5 text-[11px] font-semibold shrink-0"
          >
            Planificador
          </Link>
        </div>

        {/* Alta rápida estilo mini-planificador para el día elegido */}
        <form onSubmit={handleQuickCreate} className="shrink-0 flex gap-1.5">
          <input
            type="text"
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder={`Agregar rápido al ${selectedHeaderLabel}...`}
            className="flex-1 min-w-0 rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#141413]"
          />
          <button
            type="submit"
            disabled={!quickTitle.trim()}
            title={`Crear tarea rápida el ${selectedHeaderLabel}`}
            className="w-8 h-8 rounded-xl bg-[#141413] text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-35"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </form>

        <div className="relative min-w-0 flex-1 min-h-0 space-y-2.5 overflow-y-auto overscroll-contain overflow-x-hidden p-1">
          {isSelectedToday && clockLabel && (
            <div className="flex items-center gap-2 my-1">
              <span className="ui-accent-soft inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold tabular-nums">
                <span className="w-1.5 h-1.5 rounded-full bg-current" />
                {clockLabel}
              </span>
              <div className="flex-1 border-t border-dashed border-[var(--ui-accent-border)]" />
            </div>
          )}

          <AnimatePresence mode="popLayout">
            {selectedDayTasks.length === 0 ? (
              <motion.p
                key="empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="text-xs text-[#9A968E] py-4 text-center"
              >
                Sin tareas {onlyMyTasks ? "tuyas " : ""}programadas para el {selectedHeaderLabel}.
              </motion.p>
            ) : (
              selectedDayTasks.map((task) => {
                const client = clients.find((c) => c.id === task.clientId);
                const palette = client
                  ? CLIENT_PALETTES[client.palette]
                  : CLIENT_PALETTES.amber;
                const taskMembers = members.filter((m) =>
                  task.assigneeIds.includes(m.id)
                );
                const isDone = task.status === "completada";
                const statusMeta = TASK_STATUS_META[task.status];

                return (
                  <motion.div
                    key={task.id}
                    initial={{ opacity: 0.75 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    className="min-w-0"
                  >
                    <div
                      className="pastel-surface relative min-w-0 rounded-2xl p-3 border border-black/10"
                      style={{ backgroundColor: palette.bg }}
                    >
                      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                        <button type="button" onClick={() => onSelectTask?.(task.id)}
                          className={`min-w-0 rounded text-left text-sm font-bold leading-snug [overflow-wrap:anywhere] after:absolute after:inset-0 after:rounded-2xl ${isDone ? "line-through" : ""}`}>
                          {task.title}
                        </button>
                        <button
                          type="button"
                          onClick={(event) => {
                            const status = isDone ? "en_progreso" : "completada";
                            updateTaskStatus(task.id, status);
                            sparkleOnCompletion(event.currentTarget, status);
                          }}
                          aria-label={isDone ? `Reabrir ${task.title}` : `Completar ${task.title}`}
                          title={isDone ? "Reabrir tarea" : "Marcar completada"}
                          className={`relative z-10 size-7 rounded-full border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                            isDone
                              ? "bg-[#141413] border-[#141413] text-white"
                              : "bg-white/80 border-[#141413]/30 text-transparent hover:border-[#141413]"
                          }`}
                        >
                          <Check className="w-3 h-3 stroke-[3]" />
                        </button>
                      </div>
                      <p className="text-[11px] text-[#3C3731] mt-1 [overflow-wrap:anywhere]">
                        {task.startTime ? `${task.startTime} · ` : ""}{client?.name ?? "Interna"} · {statusMeta.label}
                      </p>
                      <div className="mt-2 flex min-w-0 flex-wrap items-center justify-between gap-2">
                        <AvatarStack members={taskMembers} max={3} size="sm" />
                        <span className="min-w-0 text-[10px] font-bold text-[#3C3731] [overflow-wrap:anywhere]">
                          {task.category}
                        </span>
                      </div>
                    </div>
                  </motion.div>
                );
              })
            )}
          </AnimatePresence>
        </div>
      </div>
    </aside>
  );
}
