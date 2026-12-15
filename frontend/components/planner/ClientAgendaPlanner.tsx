"use client";

import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeftRight, Copy, GripVertical, Plus, StickyNote, Trash2 } from "lucide-react";
import { useAppStore } from "@/lib/store";
import {
  CLIENT_PALETTES,
  CONTENT_TYPES,
  ContentType,
  PLATFORM_STATUS_META,
  PlatformPublishStatus,
  PUBLISH_PLATFORMS,
  PublishPlatform,
  TASK_STATUS_META,
  TaskItem,
  TaskStatus,
} from "@/lib/types";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";
import { trackButtonEdge } from "@/lib/trackButtonEdge";
import type { SimpleDate } from "./PlannerView";
import {
  filterPlannerMonthTasks,
  filterPlannerScopedTasks,
  type PlannerTaskScopeInput,
} from "@/lib/plannerTaskScope";

interface ClientAgendaPlannerProps {
  clientId: string;
  month: number;
  year: number;
  today: SimpleDate | null;
  focusTodayTick: number;
  plannerScope: PlannerTaskScopeInput;
  selectedId: string;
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
  today,
  focusTodayTick,
  plannerScope,
  selectedId,
  onSelectTask,
}: ClientAgendaPlannerProps) {
  const {
    clients,
    members,
    currentUser,
    activeFlavor,
    tasks: storeTasks,
    updateTaskFields,
    updateTaskStatus,
    duplicateTask,
    deleteTask,
    addTask,
    moveTaskToDayOfMonth,
  } = useAppStore();

  const tasks = useMemo(
    () => filterPlannerMonthTasks(filterPlannerScopedTasks(storeTasks, plannerScope), month, year),
    [storeTasks, plannerScope, month, year]
  );

  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [overDay, setOverDay] = useState<number | null>(null);
  const [agendaFilter, setAgendaFilter] = useState<AgendaFilter>("all");

  // Posiciona automáticamente la vista en el día actual al entrar o al tocar "Hoy"
  useEffect(() => {
    if (!today || today.year !== year || today.month !== month) return;
    const timer = window.setTimeout(() => {
      const el = document.getElementById(`agenda-day-${today.day}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [today, year, month, focusTodayTick]);

  // Auto-scroll suave en la columna de agenda (o main) al arrastrar cerca de los bordes
  const handleContainerDragOver = (e: React.DragEvent) => {
    if (!draggedId) return;
    const scroller =
      document.getElementById("planner-agenda-scroll") ??
      document.getElementById("main-scroll-container");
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

  const cyclePlatformStatus = (task: TaskItem, platform: PublishPlatform) => {
    const map = { ...(task.platformStatuses ?? {}) };
    const current: PlatformPublishStatus | undefined =
      map[platform] ?? (task.platforms.includes(platform) ? "pendiente" : undefined);

    if (!current) {
      map[platform] = "pendiente";
    } else if (current === "pendiente") {
      map[platform] = "programado";
    } else if (current === "programado") {
      map[platform] = "publicado";
    } else {
      delete map[platform];
    }

    const nextPlatforms = (Object.keys(map) as PublishPlatform[]).filter((k) => Boolean(map[k]));
    updateTaskFields(task.id, {
      platforms: nextPlatforms,
      platformStatuses: map,
    });
  };

  const handleQuickAddOnDay = (day: number) => {
    const jsDay = new Date(year, month, day).getDay();
    const dayIndex = jsDay === 0 ? 6 : jsDay - 1;
    const taskId = addTask({
      clientId,
      itemType: "publication",
      title: "Borrador sin título",
      description: "",
      status: "borrador",
      priority: "media",
      category: activeFlavor.services[0] ?? "Gestión de Redes",
      contentType: "Flyer",
      platforms: ["IG"],
      platformStatuses: { IG: "pendiente" },
      pubCount: 0,
      disCount: 0,
      vidCount: 0,
      progress: 0,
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
    onSelectTask(taskId);
  };

  /** Crea una nota interna (instructivo/fix) que NO entra en el PDF y se puede tildar para tachar */
  const handleAddInternalNoteOnDay = (day: number) => {
    const jsDay = new Date(year, month, day).getDay();
    const dayIndex = jsDay === 0 ? 6 : jsDay - 1;
    const taskId = addTask({
      clientId,
      itemType: "publication",
      title: "Instructivo / fix interno...",
      description: "",
      status: "planificada",
      priority: "media",
      category: "Nota interna",
      contentType: "Otro",
      platforms: [],
      platformStatuses: {},
      pubCount: 0,
      disCount: 0,
      vidCount: 0,
      progress: 0,
      notes: "",
      internalNotes: "",
      planYear: year,
      planMonth: month,
      planDay: day,
      dayIndex,
      durationDays: 1,
      startTime: "10:00",
      endTime: "10:30",
      dueDate: `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
      assigneeIds: [],
      tags: ["nota_interna"],
      localPaths: [],
      subtasks: [],
    });
    onSelectTask(taskId);
  };

  return (
    <div className="flex flex-col gap-2.5 lg:h-full lg:min-h-0" onDragOver={handleContainerDragOver}>
      {/* Barra compacta de filtro rápido */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 bg-white border border-[#E6E2D8] rounded-xl px-3 py-1.5">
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
        <div className="flex flex-wrap items-center gap-3 text-[10px] font-bold text-[#5C5A55]">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#EF4444]" /> A realizar
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#F97316]" /> Programado
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#22C55E]" /> Publicado
          </span>
          <span className="hidden md:inline text-[#9A968E] font-medium">
            · Clic en cada red para rotar estado
          </span>
        </div>
      </div>

      {/* Lista compacta de días (scroll en columna del planificador vía #planner-agenda-scroll del padre) */}
      <div
        id="planner-agenda-scroll"
        className="rounded-2xl bg-white border border-[#E6E2D8] shadow-[var(--shadow-card)] lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-y-contain"
      >
        <div className="divide-y divide-[#E6E2D8]">
        {days.map((day, index) => {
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
          const isToday = Boolean(
            today && today.year === year && today.month === month && today.day === day
          );

          return (
            <motion.div
              key={day}
              id={`agenda-day-${day}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, delay: Math.min(index, 8) * 0.014, ease: [0.22, 1, 0.36, 1] }}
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
                isOver
                  ? "bg-[#FCE694]/45"
                  : isToday
                  ? "bg-[#F6C8E4]/20 ring-1 ring-inset ring-[#EC4899]/50"
                  : "hover:bg-[var(--bg-canvas)]/50"
              }`}
            >
              <div className="flex items-center justify-between gap-2 min-h-[30px]">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold tabular-nums w-[76px] justify-center shrink-0 ${
                      isToday
                        ? "bg-[#EC4899] text-white shadow-2xs"
                        : "bg-[var(--bg-canvas-alt)] text-[#141413]"
                    }`}
                  >
                    <span className={`uppercase text-[9.5px] ${isToday ? "text-white/90" : "text-[#5C5A55]"}`}>
                      {weekday}
                    </span>
                    <span className="font-mono">
                      {String(day).padStart(2, "0")}/
                      {String(month + 1).padStart(2, "0")}
                    </span>
                  </span>
                  {isToday && (
                    <motion.span
                      animate={{ scale: [1, 1.14, 1] }}
                      transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
                      className="keep-light rounded-full bg-[#F6C8E4] text-[#4A1533] px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wider"
                    >
                      Hoy
                    </motion.span>
                  )}
                  {visibleTasks.length === 0 && (
                    <span className="text-[11px] text-[#9A968E]">—</span>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleAddInternalNoteOnDay(day)}
                    title="Agregar nota interna / instructivo / fix (no sale en PDF)"
                    className="inline-flex items-center gap-1 rounded-md hover:bg-[#FEF3C7] text-[#5C5A55] hover:text-[#92400E] px-2 py-0.5 text-[11px] font-bold transition-colors cursor-pointer"
                  >
                    <StickyNote className="w-3 h-3" />
                    <span className="hidden sm:inline">Nota interna</span>
                  </button>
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
                    const isInternalNote = task.tags?.includes("nota_interna");

                    const isSelected = task.id === selectedId;

                    if (isInternalNote) {
                      return (
                        <div
                          key={task.id}
                          data-open={isSelected}
                          draggable
                          onDragStart={() => setDraggedId(task.id)}
                          onDragEnd={() => {
                            setDraggedId(null);
                            setOverDay(null);
                          }}
                          onClick={() => onSelectTask(task.id)}
                          onPointerMove={isSelected ? trackButtonEdge : undefined}
                          className={`relative rounded-xl [--task-detail-radius:0.75rem] px-2.5 py-2 flex flex-wrap items-center gap-2 border border-[#D97706]/35 border-l-[3px] border-l-[#D97706] bg-[var(--bg-canvas)] max-w-full transition-colors hover:border-[#D97706]/65 task-detail-card ${
                            isSelected ? "ui-edge-light" : ""
                          }`}
                        >
                          <span className="cursor-grab active:cursor-grabbing text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                            <GripVertical className="w-3.5 h-3.5" />
                          </span>

                          <span
                            title="Nota interna · No se incluye en el informe PDF"
                            className="keep-light inline-flex items-center gap-1 rounded-md bg-[#FEF3C7] text-[#78350F] border border-[#F59E0B]/45 px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wider shrink-0"
                          >
                            <StickyNote className="w-2.5 h-2.5" />
                            Nota interna
                          </span>

                          <input
                            type="text"
                            value={task.title}
                            onChange={(e) =>
                              updateTaskFields(task.id, { title: e.target.value })
                            }
                            placeholder="Instructivo / fix interno..."
                            className="min-w-[140px] flex-1 bg-transparent text-xs font-bold text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:bg-[var(--bg-surface)] rounded-md px-2 py-1 transition-colors"
                          />

                          <select
                            value={task.status}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) =>
                              updateTaskStatus(task.id, e.target.value as TaskStatus)
                            }
                            style={{
                              backgroundColor: statusMeta.bg,
                              color: statusMeta.fg,
                            }}
                            className="keep-light rounded-md px-2 py-1 text-[10px] font-extrabold border border-black/10 focus:outline-none cursor-pointer shrink-0"
                          >
                            <option value="planificada">Pendiente</option>
                            <option value="en_progreso">En curso</option>
                            <option value="completada">Listo</option>
                            <option value="descartada">Descartada</option>
                          </select>

                          {creator && (
                            <span
                              title={`Creado por ${creator.name}`}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-primary)] shrink-0"
                            >
                              <ProfileAvatar
                                icon={creator.icon}
                                color={creator.color}
                                avatarUrl={creator.avatarUrl}
                                size="xs"
                              />
                              <span className="hidden md:inline">{creator.name}</span>
                            </span>
                          )}

                          <div className="flex items-center gap-1 ml-auto shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateTaskFields(task.id, {
                                  tags: (task.tags ?? []).filter((t) => t !== "nota_interna"),
                                  itemType: "publication",
                                });
                              }}
                              title="Convertir a publicación del planificador (PDF)"
                              className="inline-flex items-center gap-1 h-7 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--text-primary)] px-2.5 text-[10.5px] font-bold text-[var(--text-primary)] transition-colors cursor-pointer"
                            >
                              <ArrowLeftRight className="w-3 h-3" />
                              <span className="hidden md:inline">A publicación</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                duplicateTask(task.id);
                              }}
                              title="Duplicar nota interna"
                              className="w-7 h-7 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--text-primary)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  deleteTask(task.id);
                                }}
                                title="Eliminar nota interna"
                                className="w-7 h-7 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:bg-[#EF4444]/15 hover:border-[#EF4444]/45 text-[#EF4444] flex items-center justify-center transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    }

                    const allCountsZero =
                      (task.pubCount ?? 0) === 0 &&
                      (task.disCount ?? 0) === 0 &&
                      (task.vidCount ?? 0) === 0;

                    return (
                      <div
                        key={task.id}
                        data-open={isSelected}
                        draggable
                        onDragStart={() => setDraggedId(task.id)}
                        onDragEnd={() => {
                          setDraggedId(null);
                          setOverDay(null);
                        }}
                        onClick={() => onSelectTask(task.id)}
                        onPointerMove={isSelected ? trackButtonEdge : undefined}
                        title={
                          allCountsZero
                            ? "Atención: Publicaciones, Diseños y Videos están todos en 0"
                            : undefined
                        }
                        className={`relative rounded-xl [--task-detail-radius:0.75rem] px-2.5 py-2 sm:py-1.5 flex flex-wrap items-center gap-2 border max-w-full transition-colors task-detail-card ${
                          isSelected ? "ui-edge-light" : ""
                        } ${
                          allCountsZero
                            ? isDraft
                              ? "border-dashed border-[#EF4444]/65 bg-[#EF4444]/10"
                              : "border-[#EF4444]/55 bg-[#EF4444]/10"
                            : isDraft
                            ? "border-dashed border-[#0EA5E9] bg-[#E0F2FE]/45"
                            : "border-[#E6E2D8] bg-[var(--bg-canvas)]"
                        }`}
                      >
                        <span className="cursor-grab active:cursor-grabbing text-[#9A968E] hover:text-[#141413]">
                          <GripVertical className="w-3.5 h-3.5" />
                        </span>

                        {!clientId && (
                          <span
                            title={
                              task.clientId
                                ? `Cliente: ${clients.find((c) => c.id === task.clientId)?.name ?? "Cliente"}`
                                : "Tarea interna de la agencia / personal (sin cliente asignado)"
                            }
                            className="keep-light rounded-md px-1.5 py-0.5 text-[10px] font-bold shrink-0"
                            style={{
                              backgroundColor: task.clientId
                                ? CLIENT_PALETTES[
                                    clients.find((c) => c.id === task.clientId)?.palette ?? "amber"
                                  ].bg
                                : "#F2EFE9",
                              color: "#141413",
                            }}
                          >
                            {clients.find((c) => c.id === task.clientId)?.name ?? "Interna"}
                          </span>
                        )}

                        <input
                          type="text"
                          value={task.title}
                          onChange={(e) =>
                            updateTaskFields(task.id, { title: e.target.value })
                          }
                          className="min-w-0 w-full sm:w-auto sm:min-w-[10rem] sm:flex-1 basis-full sm:basis-auto bg-transparent text-xs font-bold text-[#141413] focus:outline-none focus:bg-white rounded px-1.5 py-0.5"
                        />

                        <div className="flex max-w-full shrink-0 flex-wrap gap-0.5">
                          {PUBLISH_PLATFORMS.map((pl) => {
                            const st: PlatformPublishStatus | undefined =
                              task.platformStatuses?.[pl.id] ??
                              (task.platforms.includes(pl.id) ? "pendiente" : undefined);
                            const meta = st ? PLATFORM_STATUS_META[st] : null;
                            return (
                              <button
                                key={pl.id}
                                type="button"
                                title={
                                  meta
                                    ? `${pl.label}: ${meta.label} (clic para cambiar)`
                                    : `${pl.label}: Inactivo (clic para activar)`
                                }
                                onClick={(e) => {
                                  e.stopPropagation();
                                  cyclePlatformStatus(task, pl.id);
                                }}
                                style={
                                  meta
                                    ? {
                                        backgroundColor: meta.bg,
                                        color: meta.fg,
                                        borderColor: meta.border,
                                      }
                                    : undefined
                                }
                                className={`rounded px-1.5 py-0.5 text-[9.5px] font-extrabold border cursor-pointer transition-colors ${
                                  meta
                                    ? ""
                                    : "bg-white/80 text-[#9A968E] border-transparent hover:text-[#141413]"
                                }`}
                              >
                                {pl.id}
                              </button>
                            );
                          })}
                        </div>

                        {activeFlavor.features.productionCounters && (
                          <div
                            className="inline-flex max-w-full shrink-0 flex-wrap items-center gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {(
                              [
                                { key: "pubCount", label: "P", title: "Publicaciones" },
                                { key: "disCount", label: "D", title: "Diseños" },
                                { key: "vidCount", label: "V", title: "Videos" },
                              ] as const
                            ).map(({ key, label, title }) => (
                              <label
                                key={key}
                                title={title}
                                className="inline-flex items-center gap-0.5 rounded-md bg-white border border-[#E6E2D8] px-1 py-0.5 text-[9.5px] font-bold text-[#5C5A55]"
                              >
                                <span>{label}</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={99}
                                  value={task[key] ?? 0}
                                  onChange={(e) =>
                                    updateTaskFields(task.id, {
                                      [key]: Math.max(0, Number(e.target.value) || 0),
                                    })
                                  }
                                  className="w-6 bg-transparent text-center font-mono text-[10px] font-extrabold text-[#141413] focus:outline-none"
                                />
                              </label>
                            ))}
                          </div>
                        )}

                        <select
                          value={task.contentType}
                          onChange={(e) =>
                            updateTaskFields(task.id, {
                              contentType: e.target.value as ContentType,
                            })
                          }
                          className="max-w-full shrink-0 rounded-md bg-white border border-[#E6E2D8] px-1.5 py-0.5 text-[11px] font-bold cursor-pointer focus:outline-none"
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
                          className="max-w-full shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-bold cursor-pointer focus:outline-none"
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
                          className="min-w-0 w-full sm:w-36 rounded-md bg-white border border-[#E6E2D8] px-2 py-0.5 text-[11px] focus:outline-none"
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
                          className="min-w-0 w-full sm:w-36 rounded-md bg-white border border-[#E6E2D8] px-2 py-0.5 text-[11px] focus:outline-none"
                        />

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateTaskFields(task.id, {
                              tags: Array.from(new Set([...(task.tags ?? []), "nota_interna"])),
                              pubCount: 0,
                              disCount: 0,
                              vidCount: 0,
                              platforms: [],
                              platformStatuses: {},
                            });
                          }}
                          title="Convertir a Nota interna (no sale en PDF)"
                          className="w-6 h-6 rounded-md bg-white border border-[#E6E2D8] hover:bg-[#FEF3C7] text-[#92400E] flex items-center justify-center cursor-pointer shrink-0"
                        >
                          <StickyNote className="w-3 h-3" />
                        </button>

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
            </motion.div>
          );
        })}
        </div>
      </div>
    </div>
  );
}
