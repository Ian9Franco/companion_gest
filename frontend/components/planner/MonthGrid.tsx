"use client";
import { productionLabel, publicationOf, publishing } from "@/lib/taskWorkflow";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { Plus } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { TASK_STATUS_META, TaskItem } from "@/lib/types";
import { trackButtonEdge } from "@/lib/trackButtonEdge";
import type { SimpleDate } from "./PlannerView";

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
 * Vista Mensual compacta con Drag & Drop:
 * Si un día tiene muchas tareas, muestra máximo 2 + "+N más" para no estirar la celda;
 * al tocar el día, la barra derecha permite elegir qué tarea editar.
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
  const { currentUser, moveTaskToDayOfMonth, addTask } = useAppStore();
  const [dragId, setDragId] = useState<string | null>(null);
  const [overDay, setOverDay] = useState<number | null>(null);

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
      contentType: "Flyer",
      platforms: ["IG"],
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

  return (
    <div className="rounded-2xl ui-panel p-2 sm:p-4 shadow-[var(--shadow-card)]">
      <div className="grid grid-cols-7 gap-1 sm:gap-2 pb-2 mb-2 border-b border-[#E6E2D8]">
        {HEADERS.map((h) => (
          <div
            key={h}
            className="text-center text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#9A968E]"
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
                className="rounded-xl bg-[var(--bg-canvas-alt)] opacity-40"
              />
            );
          }

          const isToday = Boolean(
            today && day === today.day && month === today.month && year === today.year
          );
          const isSelectedDay = selectedDay === day;
          const dayTasks = tasks.filter((t) => t.planDay === day);
          const isOver = overDay === day;

          return (
            <motion.div
              key={day}
              initial={{ opacity: 0, y: 8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.16, delay: Math.min(idx, 12) * 0.008, ease: [0.22, 1, 0.36, 1] }}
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
              className={`group min-w-0 min-h-16 sm:min-h-[116px] rounded-xl p-1 sm:p-2 border transition-colors cursor-pointer flex flex-col justify-between overflow-hidden ${
                isOver
                  ? "bg-[var(--ui-accent-hover)] border-[var(--ui-accent-ink)] border-dashed"
                  : isSelectedDay
                  ? "ring-2 ring-[var(--ui-accent-ink)] border-transparent bg-[var(--ui-accent-soft)]"
                  : isToday
                  ? "bg-[var(--ui-accent-soft)] border-[var(--ui-accent-border)]"
                  : "bg-[var(--planner-cell)] border-[var(--border-subtle)] hover:border-[var(--ui-accent-border)] hover:bg-[var(--ui-accent-soft)]"
              }`}
            >
              <div className="flex items-center justify-between gap-0.5">
                <div className="flex items-center gap-1 min-w-0">
                  <span
                    className={`w-5 h-5 sm:w-6 sm:h-6 rounded-md sm:rounded-lg flex items-center justify-center text-[11px] sm:text-xs font-bold tabular-nums shrink-0 ${
                      isToday ? "ui-accent" : "text-[var(--text-primary)]"
                    }`}
                  >
                    {day}
                  </span>
                  {isToday && (
                    <span className="hidden xl:inline text-[10px] font-bold text-[var(--ui-accent-ink)]">Hoy</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleAddOnDay(day);
                  }}
                  title={`Nueva entrada (borrador) el día ${day}`}
                  className="opacity-100 [@media(hover:hover)_and_(pointer:fine)]:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 w-5 h-5 sm:w-6 sm:h-6 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:bg-[var(--ui-accent)] hover:text-[var(--ui-on-accent)] flex items-center justify-center transition-opacity cursor-pointer shrink-0"
                >
                  <Plus className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                </button>
              </div>

              {/* Mobile (< 640px): indicadores limpios por punto + contador en lugar de texto truncado ilegible */}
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
                  <span className="text-[9px] font-bold text-[#5C5A55] tabular-nums shrink-0">
                    {dayTasks.length}
                  </span>
                )}
              </div>

              {/* Tablet y Desktop (sm+): píldoras completas con Drag & Drop */}
              <div className="hidden sm:block space-y-1 min-w-0 w-full">
                {dayTasks.slice(0, 2).map((task) => {
                  const isInternalNote = task.tags?.includes("nota_interna");
                  const statusMeta = TASK_STATUS_META[task.status];
                  const isSelected = task.id === selectedId;
                  return (
                    <button
                      key={task.id}
                      type="button"
                      title={isInternalNote ? task.title : task.title+" · Producción: "+productionLabel(task.status)+" · Publicación: "+publishing[publicationOf(task)].label}
                      data-open={isSelected}
                      draggable
                      onDragStart={() => setDragId(task.id)}
                      onDragEnd={() => {
                        setDragId(null);
                        setOverDay(null);
                      }}
                      onPointerMove={isSelected ? trackButtonEdge : undefined}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelect(task.id);
                      }}
                      style={
                        isInternalNote
                          ? { backgroundColor: "#FEF3C7", color: "#78350F" }
                          : { backgroundColor: statusMeta.bg, color: statusMeta.fg }
                      }
                      className={`keep-light block relative w-full max-w-full overflow-hidden text-left truncate rounded-md [--task-detail-radius:0.375rem] px-1.5 py-0.5 text-[10px] font-bold cursor-grab active:cursor-grabbing hover:opacity-85 task-detail-card ${
                        isSelected ? "ui-edge-light ring-1 ring-[var(--ui-control-border)]" : ""
                      } ${isInternalNote ? "border-l-2 border-[#D97706]" : ""}`}
                    >
                      {isInternalNote ? `Nota · ${task.title}` : `${task.contentType} · ${task.title}`}
                    </button>
                  );
                })}
                {dayTasks.length > 2 && (
                  <p className="text-[10px] font-extrabold text-[var(--ui-accent-ink)] pl-0.5">
                    +{dayTasks.length - 2} más (ver lista)
                  </p>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
