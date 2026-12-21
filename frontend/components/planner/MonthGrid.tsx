"use client";
import {
  isPlannerEntryComplete,
  plannerEntryRowClass,
  plannerEntryRowTone,
  publicationOf,
  publishing,
} from "@/lib/taskWorkflow";

import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Plus } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { CLIENT_PALETTES, TASK_STATUS_META, TaskItem } from "@/lib/types";
import { edgeLightProps } from "@/components/ui/EdgeLight";
import { canDeleteTask } from "@/lib/taskPermissions";
import type { SimpleDate } from "./PlannerView";
import {
  PlannerTaskHoverCard,
  type HoveredPlannerItem,
} from "./PlannerTaskHoverCard";

interface MonthGridProps {
  clientId: string;
  tasks: TaskItem[];
  month: number;
  year: number;
  today: SimpleDate | null;
  selectedDay: number | null;
  selectedId: string;
  onSelect: (id: string) => void;
  onSelectDay: (day: number) => void;
}

const HEADERS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

/**
 * Vista Mensual estilo Schedule editorial:
 * - Celdas estrictamente contenidas (`min-w-0 max-w-full overflow-hidden`) sin desbordes.
 * - Contraste y colorimetría 100% guiados por tokens del flavor y theme activo.
 * - Hover zoom sobre cada pieza + tarjeta flotante ampliada (`PlannerTaskHoverCard`).
 */
export function MonthGrid({
  clientId,
  tasks,
  month,
  year,
  today,
  selectedDay,
  selectedId,
  onSelect,
  onSelectDay,
}: MonthGridProps) {
  const {
    clients,
    members,
    currentUser,
    moveTaskToDayOfMonth,
    duplicateTask,
    deleteTask,
    addTask,
  } = useAppStore();
  const [dragId, setDragId] = useState<string | null>(null);
  const [overDay, setOverDay] = useState<number | null>(null);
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
    const clearHover = () => setHovered(null);
    window.addEventListener("scroll", clearHover, true);
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      window.removeEventListener("scroll", clearHover, true);
    };
  }, []);

  const firstDayJs = new Date(year, month, 1).getDay();
  const leadingEmpty = firstDayJs === 0 ? 6 : firstDayJs - 1;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: (number | null)[] = [
    ...Array.from({ length: leadingEmpty }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const handleAddOnDay = (day: number) => {
    const jsDay = new Date(year, month, day).getDay();
    const dayIndex = jsDay === 0 ? 6 : jsDay - 1;
    addTask({
      clientId,
      itemType: "publication",
      title: `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}-`,
      description: "",
      status: "borrador",
      priority: "media",
      category: "Gestión de Redes",
      contentType: "Otro",
      platforms: [],
      platformStatuses: {},
      notes: "",
      internalNotes: "",
      planYear: year,
      planMonth: month,
      planDay: day,
      dayIndex,
      durationDays: 1,
      startTime: "10:00",
      endTime: "11:00",
      dueDate: `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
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
    <div className="rounded-2xl ui-panel p-2.5 sm:p-4 shadow-[var(--shadow-card)] min-w-0 max-w-full overflow-hidden">
      {/* Encabezado de días + leyenda de estados */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-[var(--border-subtle)] px-1">
        <span className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Calendario mensual · Pasá el cursor sobre una pieza para ampliarla
        </span>
        <div className="hidden md:flex items-center gap-2.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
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
            <span className="size-2 rounded-xs border border-dashed border-[#0EA5E9]" />
            Borrador
          </span>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 sm:gap-2 pb-2">
        {HEADERS.map((h) => (
          <div
            key={h}
            className="text-center text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]"
          >
            {h}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1 sm:gap-2 min-w-0">
        {cells.map((day, idx) => {
          if (!day) {
            return (
              <div
                key={`empty-${idx}`}
                className="rounded-xl bg-[var(--bg-canvas-alt)]/45 border border-transparent min-h-16 sm:min-h-[118px]"
              />
            );
          }

          const isToday = Boolean(
            today && day === today.day && month === today.month && year === today.year,
          );
          const isSelectedDay = selectedDay === day;
          const dayTasks = tasks
            .filter((t) => t.planDay === day)
            .sort((a, b) => (a.startTime || "23:59").localeCompare(b.startTime || "23:59"));
          const isOver = overDay === day;

          return (
            <motion.div
              key={day}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, delay: Math.min(idx, 14) * 0.006, ease: [0.22, 1, 0.36, 1] }}
              onClick={() => onSelectDay(day)}
              onDragOver={(e) => {
                e.preventDefault();
                setOverDay(day);
              }}
              onDragLeave={() => setOverDay(null)}
              onDrop={(e) => {
                e.preventDefault();
                if (dragId) moveTaskToDayOfMonth(dragId, day);
                setDragId(null);
                setOverDay(null);
              }}
              className={`group min-w-0 max-w-full min-h-16 sm:min-h-[120px] rounded-xl p-1.5 sm:p-2 border cursor-pointer flex flex-col justify-between overflow-hidden [contain:layout_style] [content-visibility:auto] [contain-intrinsic-size:auto_120px] transition-[border-color,background-color,box-shadow] duration-200 ${
                isOver
                  ? "bg-[var(--ui-accent-soft)] border-[var(--ui-accent-ink)] border-dashed ring-2 ring-[var(--ui-accent-ink)]/30 shadow-[var(--ui-shadow-hover)]"
                  : isSelectedDay
                    ? "ring-2 ring-[var(--ui-accent-ink)] border-transparent bg-[var(--ui-accent-soft)]"
                    : isToday
                      ? "bg-[var(--ui-accent-soft)]/70 border-[var(--ui-accent-border)]"
                      : "bg-[var(--planner-cell)] border-[var(--border-subtle)] hover:border-[var(--ui-accent-border)]"
              }`}
            >
              <div className="flex items-center justify-between gap-0.5 min-w-0">
                <div className="flex items-center gap-1 min-w-0">
                  <span
                    className={`w-5 h-5 sm:w-6 sm:h-6 rounded-md sm:rounded-lg flex items-center justify-center text-[11px] sm:text-xs font-extrabold tabular-nums shrink-0 ${
                      isToday ? "ui-accent" : "text-[var(--text-primary)]"
                    }`}
                  >
                    {day}
                  </span>
                  {isToday && (
                    <span className="hidden xl:inline text-[10px] font-extrabold text-[var(--ui-accent-ink)] truncate">
                      Hoy
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleAddOnDay(day);
                  }}
                  title={`Nueva entrada (borrador) el día ${day}`}
                  className="opacity-100 [@media(hover:hover)_and_(pointer:fine)]:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 w-5 h-5 sm:w-6 sm:h-6 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:bg-[var(--ui-accent)] hover:text-[var(--ui-on-accent)] text-[var(--text-primary)] flex items-center justify-center transition-opacity cursor-pointer shrink-0"
                >
                  <Plus className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                </button>
              </div>

              {/* Mobile (< 640px): puntos limpios sin texto truncado */}
              <div className="flex sm:hidden items-center justify-between gap-1 pt-0.5 min-w-0">
                {dayTasks.length > 0 && (
                  <div className="flex items-center gap-1 min-w-0 overflow-hidden">
                    {dayTasks.slice(0, 3).map((task) => {
                      const isInternalNote = task.tags?.includes("nota_interna");
                      const statusMeta = TASK_STATUS_META[task.status];
                      return (
                        <span
                          key={task.id}
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{
                            backgroundColor: isInternalNote ? "#D97706" : statusMeta.dot,
                          }}
                        />
                      );
                    })}
                    {dayTasks.length > 3 && (
                      <span className="text-[9px] font-extrabold text-[var(--ui-accent-ink)] tabular-nums">
                        +{dayTasks.length - 3}
                      </span>
                    )}
                  </div>
                )}
                {dayTasks.length > 0 && (
                  <span className="text-[9px] font-bold text-[var(--text-secondary)] tabular-nums shrink-0">
                    {dayTasks.length}
                  </span>
                )}
              </div>

              {/* Tablet & Desktop (sm+): bloques tipo Schedule con hover zoom + preview */}
              <div className="hidden sm:flex sm:flex-col gap-1 min-w-0 w-full mt-1">
                {dayTasks.slice(0, 2).map((task) => {
                  const client = clients.find((c) => c.id === task.clientId);
                  const palette = client
                    ? CLIENT_PALETTES[client.palette]
                    : CLIENT_PALETTES.amber;
                  const isInternalNote = task.tags?.includes("nota_interna");
                  const statusMeta = TASK_STATUS_META[task.status];
                  const isSelected = task.id === selectedId;
                  const isInProgress = task.status === "en_progreso";
                  const isDraft = task.status === "borrador";

                  return (
                    <button
                      key={task.id}
                      type="button"
                      data-open={isSelected}
                      draggable
                      onDragStart={() => {
                        setHovered(null);
                        setDragId(task.id);
                      }}
                      onDragEnd={() => {
                        setDragId(null);
                        setOverDay(null);
                      }}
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
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelect(task.id);
                      }}
                      className={`ui-edge-light flex items-center gap-1.5 relative w-full min-w-0 max-w-full overflow-hidden text-left rounded-lg px-1.5 py-1 text-[10px] font-bold border cursor-grab active:cursor-grabbing motion-safe:transition-transform duration-150 ease-out motion-safe:hover:scale-[1.03] hover:z-20 ${
                        isInProgress
                          ? "ui-action border-transparent shadow-xs"
                          : isInternalNote
                            ? "keep-light bg-[#FEF3C7] text-[#78350F] border-[#F59E0B]/40"
                            : isDraft
                              ? "bg-[var(--bg-surface)] text-[var(--text-primary)] border-dashed border-[#0EA5E9]"
                              : "ui-selectable-surface bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-subtle)]"
                      } ${isSelected ? "ring-1 ring-[var(--ui-accent-ink)]" : ""} ${dragId === task.id ? "opacity-45 scale-[0.97]" : ""}`}
                    >
                      <span
                        className="size-1.5 rounded-full shrink-0"
                        style={{
                          backgroundColor: isInternalNote
                            ? "#D97706"
                            : task.status === "completada"
                              ? "#16A34A"
                              : palette.accent,
                        }}
                      />
                      <span
                        className={`truncate min-w-0 flex-1 ${
                          isPlannerEntryComplete(task) ? "line-through opacity-60" : ""
                        }`}
                      >
                        {task.startTime ? `${task.startTime} ` : ""}
                        {task.title}
                      </span>
                      {!isInternalNote && (
                        <span
                          className="hidden xl:inline-block size-1.5 rounded-full shrink-0"
                          title={publishing[publicationOf(task)].label}
                          style={{ backgroundColor: statusMeta.dot }}
                        />
                      )}
                    </button>
                  );
                })}
                {dayTasks.length > 2 && (
                  <p className="text-[10px] font-extrabold text-[var(--ui-accent-ink)] pl-0.5 truncate">
                    +{dayTasks.length - 2} más (ver día)
                  </p>
                )}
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
