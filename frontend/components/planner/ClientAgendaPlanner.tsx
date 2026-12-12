"use client";

import React, { useState } from "react";
import { Copy, GripVertical, Plus, Trash2 } from "lucide-react";
import { useAppStore } from "@/lib/store";
import {
  CONTENT_TYPES,
  ContentType,
  PUBLISH_PLATFORMS,
  PublishPlatform,
  TASK_STATUS_META,
  TaskItem,
  TaskStatus,
} from "@/lib/types";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";

interface ClientAgendaPlannerProps {
  clientId: string;
  month: number;
  year: number;
  tasks: TaskItem[];
  onSelectTask: (id: string) => void;
}

type AgendaFilter = "all" | "with_tasks" | "drafts" | "pending";

const WEEKDAY_SHORT = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

/**
 * Agenda Visual compacta por cliente:
 * - Todos los días del mes (01..31) en formato compacto para encontrar rápido
 * - Filtro rápido: Todos | Con contenido | Borradores | Pendientes
 * - Al pulsar "+ Agregar", crea la tarea en estado "Borrador" con color distinto
 */
export function ClientAgendaPlanner({
  clientId,
  month,
  year,
  tasks,
  onSelectTask,
}: ClientAgendaPlannerProps) {
  const {
    members,
    currentUser,
    updateTaskFields,
    updateTaskStatus,
    duplicateTask,
    deleteTask,
    addTask,
    moveTaskToDayOfMonth,
  } = useAppStore();

  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [overDay, setOverDay] = useState<number | null>(null);
  const [agendaFilter, setAgendaFilter] = useState<AgendaFilter>("all");

  // Auto-scroll suave en #main-scroll-container al arrastrar cerca de los bordes
  const handleContainerDragOver = (e: React.DragEvent) => {
    if (!draggedId) return;
    const scroller = document.getElementById("main-scroll-container");
    if (!scroller) return;
    const rect = scroller.getBoundingClientRect();
    const edge = 90;
    if (e.clientY - rect.top < edge) {
      scroller.scrollBy({ top: -18, behavior: "auto" });
    } else if (rect.bottom - e.clientY < edge) {
      scroller.scrollBy({ top: 18, behavior: "auto" });
    }
  };

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  const togglePlatform = (task: TaskItem, platform: PublishPlatform) => {
    const exists = task.platforms.includes(platform);
    const next = exists
      ? task.platforms.filter((p) => p !== platform)
      : [...task.platforms, platform];
    updateTaskFields(task.id, { platforms: next });
  };

  const handleQuickAddOnDay = (day: number) => {
    const jsDay = new Date(year, month, day).getDay();
    const dayIndex = jsDay === 0 ? 6 : jsDay - 1;
    addTask({
      clientId,
      title: "Borrador sin título",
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
      assigneeIds: [currentUser?.id ?? "m1"],
      tags: [],
      localPaths: [],
      subtasks: [],
    });
  };

  return (
    <div className="space-y-2.5" onDragOver={handleContainerDragOver}>
      {/* Barra compacta de filtro rápido */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-[#E6E2D8] rounded-xl px-3 py-1.5">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: "all", label: "Todos los días (01–31)" },
              { id: "with_tasks", label: "Solo con contenido" },
              { id: "drafts", label: "Solo borradores" },
              { id: "pending", label: "Pendientes" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setAgendaFilter(f.id)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors ${
                agendaFilter === f.id
                  ? "bg-[#141413] text-white"
                  : "text-[#5C5A55] hover:bg-[var(--bg-canvas-alt)]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <span className="text-[11px] text-[#9A968E] font-medium">
          Arrastra cualquier fila para moverla de día
        </span>
      </div>

      {/* Lista compacta de días */}
      <div className="rounded-2xl bg-white border border-[#E6E2D8] divide-y divide-[#E6E2D8] overflow-hidden shadow-[var(--shadow-card)]">
        {days.map((day) => {
          const jsDay = new Date(year, month, day).getDay();
          const weekday = WEEKDAY_SHORT[jsDay];
          const allDayTasks = tasks.filter((t) => t.planDay === day);

          const visibleTasks = allDayTasks.filter((t) => {
            if (agendaFilter === "drafts") return t.status === "borrador";
            if (agendaFilter === "pending")
              return t.status !== "completada" && t.status !== "descartada";
            return true;
          });

          if (agendaFilter !== "all" && visibleTasks.length === 0) {
            return null;
          }

          const isOver = overDay === day;

          return (
            <div
              key={day}
              onDragOver={(e) => {
                e.preventDefault();
                setOverDay(day);
              }}
              onDragLeave={() => setOverDay(null)}
              onDrop={(e) => {
                e.preventDefault();
                if (draggedId) moveTaskToDayOfMonth(draggedId, day);
                setDraggedId(null);
                setOverDay(null);
              }}
              className={`px-3 py-1.5 transition-colors ${
                isOver ? "bg-[#FCE694]/45" : "hover:bg-[var(--bg-canvas)]/50"
              }`}
            >
              <div className="flex items-center justify-between gap-2 min-h-[30px]">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-canvas-alt)] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#141413] w-[76px] justify-center shrink-0">
                    <span className="uppercase text-[9.5px] text-[#5C5A55]">
                      {weekday}
                    </span>
                    <span className="font-mono">
                      {String(day).padStart(2, "0")}/
                      {String(month + 1).padStart(2, "0")}
                    </span>
                  </span>
                  {visibleTasks.length === 0 && (
                    <span className="text-[11px] text-[#9A968E]">—</span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleQuickAddOnDay(day)}
                  title="Crear borrador en este día"
                  className="inline-flex items-center gap-1 rounded-md hover:bg-[#E0F2FE] text-[#5C5A55] hover:text-[#0369A1] px-2 py-0.5 text-[11px] font-bold transition-colors cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span className="hidden sm:inline">Borrador</span>
                </button>
              </div>

              {visibleTasks.length > 0 && (
                <div className="mt-1.5 space-y-1 pl-0 sm:pl-[84px] pb-1">
                  {visibleTasks.map((task) => {
                    const statusMeta = TASK_STATUS_META[task.status];
                    const creator = members.find(
                      (m) => m.id === task.createdBy
                    );
                    const canDelete =
                      !currentUser || task.createdBy === currentUser.id;
                    const isDraft = task.status === "borrador";

                    return (
                      <div
                        key={task.id}
                        draggable
                        onDragStart={() => setDraggedId(task.id)}
                        onDragEnd={() => {
                          setDraggedId(null);
                          setOverDay(null);
                        }}
                        onClick={() => onSelectTask(task.id)}
                        className={`rounded-xl px-2.5 py-1.5 flex flex-wrap xl:flex-nowrap items-center gap-2 border ${
                          isDraft
                            ? "border-dashed border-[#0EA5E9] bg-[#E0F2FE]/45"
                            : "border-[#E6E2D8] bg-[var(--bg-canvas)]"
                        }`}
                      >
                        <span className="cursor-grab active:cursor-grabbing text-[#9A968E] hover:text-[#141413]">
                          <GripVertical className="w-3.5 h-3.5" />
                        </span>

                        <input
                          type="text"
                          value={task.title}
                          onChange={(e) =>
                            updateTaskFields(task.id, { title: e.target.value })
                          }
                          className="min-w-[160px] flex-1 bg-transparent text-xs font-bold text-[#141413] focus:outline-none focus:bg-white rounded px-1.5 py-0.5"
                        />

                        <div className="flex flex-wrap gap-0.5">
                          {PUBLISH_PLATFORMS.map((pl) => {
                            const active = task.platforms.includes(pl.id);
                            return (
                              <button
                                key={pl.id}
                                type="button"
                                title={pl.label}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  togglePlatform(task, pl.id);
                                }}
                                className={`rounded px-1 py-0.5 text-[9.5px] font-bold cursor-pointer ${
                                  active
                                    ? "bg-[#141413] text-white"
                                    : "bg-white/80 text-[#9A968E] hover:text-[#141413]"
                                }`}
                              >
                                {pl.id}
                              </button>
                            );
                          })}
                        </div>

                        <select
                          value={task.contentType}
                          onChange={(e) =>
                            updateTaskFields(task.id, {
                              contentType: e.target.value as ContentType,
                            })
                          }
                          className="rounded-md bg-white border border-[#E6E2D8] px-1.5 py-0.5 text-[11px] font-bold cursor-pointer focus:outline-none"
                        >
                          {CONTENT_TYPES.map((ct) => (
                            <option key={ct} value={ct}>
                              {ct}
                            </option>
                          ))}
                        </select>

                        <select
                          value={task.status}
                          onChange={(e) =>
                            updateTaskStatus(
                              task.id,
                              e.target.value as TaskStatus
                            )
                          }
                          style={{
                            backgroundColor: statusMeta.bg,
                            color: statusMeta.fg,
                          }}
                          className="rounded-md px-1.5 py-0.5 text-[11px] font-bold cursor-pointer focus:outline-none"
                        >
                          {(Object.keys(TASK_STATUS_META) as TaskStatus[]).map(
                            (st) => (
                              <option key={st} value={st}>
                                {TASK_STATUS_META[st].label}
                              </option>
                            )
                          )}
                        </select>

                        <span
                          title={`Creado por ${creator?.name ?? "Equipo"}`}
                          className="inline-flex items-center gap-1 rounded-md bg-white border border-[#E6E2D8] px-1.5 py-0.5 text-[10px] font-semibold text-[#5C5A55]"
                        >
                          {creator && (
                            <ProfileAvatar
                              icon={creator.icon}
                              color={creator.color}
                              avatarUrl={creator.avatarUrl}
                              size="xs"
                            />
                          )}
                          <span className="hidden sm:inline">
                            {creator?.name}
                          </span>
                        </span>

                        <input
                          type="text"
                          value={task.notes}
                          placeholder="Nota..."
                          onChange={(e) =>
                            updateTaskFields(task.id, { notes: e.target.value })
                          }
                          className="w-28 rounded-md bg-white border border-[#E6E2D8] px-2 py-0.5 text-[11px] focus:outline-none"
                        />

                        <input
                          type="text"
                          value={task.internalNotes}
                          placeholder="Instructivo..."
                          onChange={(e) =>
                            updateTaskFields(task.id, {
                              internalNotes: e.target.value,
                            })
                          }
                          className="w-28 rounded-md bg-white border border-[#E6E2D8] px-2 py-0.5 text-[11px] focus:outline-none"
                        />

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            duplicateTask(task.id);
                          }}
                          title="Duplicar"
                          className="w-6 h-6 rounded-md bg-white border border-[#E6E2D8] hover:bg-[#C3D7F7] flex items-center justify-center cursor-pointer shrink-0"
                        >
                          <Copy className="w-3 h-3" />
                        </button>

                        {canDelete && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteTask(task.id);
                            }}
                            title="Eliminar (solo creador)"
                            className="w-6 h-6 rounded-md bg-white border border-[#E6E2D8] hover:bg-[#FAD4C0] text-[#7C2D12] flex items-center justify-center cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
