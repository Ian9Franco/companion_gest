"use client";

import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeftRight, Check, Copy, FolderOpen, GripVertical, Plus, StickyNote, Trash2 } from "lucide-react";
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
  ClientPublicationPreset,
} from "@/lib/types";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";
import type { PresencePeer } from "@/lib/supabase/useWorkspacePresence";
import { trackButtonEdge } from "@/lib/trackButtonEdge";
import type { SimpleDate } from "./PlannerView";
import {
  filterPlannerMonthTasks,
  filterPlannerScopedTasks,
  type PlannerTaskScopeInput,
} from "@/lib/plannerTaskScope";
import { looksLikeLocalPath, openLocalPath } from "@/lib/openLocalPath";
import { canDeleteTask } from "@/lib/taskPermissions";
import {
  ensureMinimalPublishLinkSlots,
  presetTaskPatch,
  presetsForWeekday,
  publicationReferenceTitle,
  stripLegacyExampleLinkSlots,
} from "@/lib/publicationPresets";
import {
  getClientPresetsDraft,
  getTaskDraftPatch,
  mergeTaskWithDraft,
  setTaskDraftPatch,
} from "@/lib/plannerDraftCache";
import {
  PublicationPresetPickerModal,
  type PresetPickerMode,
} from "./PublicationPresetPickerModal";

interface ClientAgendaPlannerProps {
  clientId: string;
  month: number;
  year: number;
  today: SimpleDate | null;
  focusTodayTick: number;
  plannerScope: PlannerTaskScopeInput;
  selectedId: string;
  onSelectTask: (id: string) => void;
  taskEditors?: Record<string, PresencePeer>;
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
  taskEditors,
}: ClientAgendaPlannerProps) {
  const {
    clients,
    members,
    currentUser,
    activeFlavor,
    selectedFlavorId,
    tasks: storeTasks,
    duplicateTask,
    deleteTask,
    addTask,
    moveTaskToDayOfMonth,
  } = useAppStore();

  const [plannerDraftTick, setPlannerDraftTick] = useState(0);

  useEffect(() => {
    const onDraft = () => setPlannerDraftTick((n) => n + 1);
    window.addEventListener("companion-planner-draft", onDraft);
    return () => window.removeEventListener("companion-planner-draft", onDraft);
  }, []);

  const patchPlannerTaskDraft = (taskId: string, patch: Partial<TaskItem>) => {
    if (!selectedFlavorId) return;
    setTaskDraftPatch(selectedFlavorId, taskId, patch);
  };

  const tasks = useMemo(() => {
    const filtered = filterPlannerMonthTasks(
      filterPlannerScopedTasks(storeTasks, plannerScope),
      month,
      year
    );
    void plannerDraftTick;
    if (!selectedFlavorId) return filtered;
    return filtered.map((t) =>
      mergeTaskWithDraft(t, getTaskDraftPatch(selectedFlavorId, t.id))
    );
  }, [storeTasks, plannerScope, month, year, selectedFlavorId, plannerDraftTick]);

  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [overDay, setOverDay] = useState<number | null>(null);
  const [copiedNoteId, setCopiedNoteId] = useState<string | null>(null);

  const copyNoteText = (id: string, text: string) => {
    if (!text) return;
    void navigator.clipboard?.writeText(text);
    setCopiedNoteId(id);
    window.setTimeout(() => setCopiedNoteId((c) => (c === id ? null : c)), 1500);
  };
  const [agendaFilter, setAgendaFilter] = useState<AgendaFilter>("all");
  const [presetPicker, setPresetPicker] = useState<{
    day: number;
    mode: PresetPickerMode;
  } | null>(null);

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
    patchPlannerTaskDraft(task.id, {
      platforms: nextPlatforms,
      platformStatuses: map,
    });
  };

  const clientDossier = clients.find((c) => c.id === clientId)?.dossier;
  const cachedPresets =
    clientId && selectedFlavorId ? getClientPresetsDraft(selectedFlavorId, clientId) : null;
  const effectiveSlots = ensureMinimalPublishLinkSlots(
    stripLegacyExampleLinkSlots(
      cachedPresets?.publishLinkSlots ?? clientDossier?.publishLinkSlots ?? []
    )
  );
  const effectivePresets =
    cachedPresets?.publicationPresets ?? clientDossier?.publicationPresets;

  const dayPresetsFor = (day: number) =>
    presetsForWeekday(effectivePresets, new Date(year, month, day).getDay());

  const beginAddWithPresets = (day: number, mode: PresetPickerMode) => {
    const options = dayPresetsFor(day);
    if (options.length > 1) {
      setPresetPicker({ day, mode });
      return;
    }
    if (mode === "draft") {
      createDraftOnDay(day, options[0] ?? null);
    } else {
      createInternalNoteOnDay(day, options[0] ?? null);
    }
  };

  const createDraftOnDay = (day: number, preset: ClientPublicationPreset | null) => {
    const jsDay = new Date(year, month, day).getDay();
    const dayIndex = jsDay === 0 ? 6 : jsDay - 1;
    const slots = effectiveSlots;
    const presetFields = preset
      ? presetTaskPatch(preset, slots, { year, month, day, dayIndex })
      : {};
    const taskId = addTask({
      clientId,
      itemType: "publication",
      title: publicationReferenceTitle({ year, month, day }, preset),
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
      ...presetFields,
    });
    onSelectTask(taskId);
    setPresetPicker(null);
  };

  /** Crea una nota interna (instructivo/fix) que NO entra en el PDF y se puede tildar para tachar */
  const createInternalNoteOnDay = (day: number, preset: ClientPublicationPreset | null) => {
    const jsDay = new Date(year, month, day).getDay();
    const dayIndex = jsDay === 0 ? 6 : jsDay - 1;
    const presetFields = preset
      ? presetTaskPatch(preset, effectiveSlots, {
          year,
          month,
          day,
          dayIndex,
        })
      : {};
    const internalTitle = presetFields.internalNotes
      ? presetFields.internalNotes.split("\n")[0].slice(0, 64)
      : "Instructivo / fix interno...";
    const taskId = addTask({
      clientId,
      itemType: "publication",
      title: internalTitle,
      description: "",
      status: "planificada",
      priority: "media",
      category: "Nota interna",
      contentType: "Otro",
      pubCount: 0,
      disCount: 0,
      vidCount: 0,
      progress: 0,
      notes: presetFields.notes ?? "",
      internalNotes: presetFields.internalNotes ?? "",
      planYear: year,
      planMonth: month,
      planDay: day,
      dayIndex,
      durationDays: 1,
      endTime: "10:30",
      dueDate: `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
      assigneeIds: [],
      localPaths: [],
      subtasks: [],
      ...presetFields,
      platforms: [],
      platformStatuses: {},
      tags: Array.from(new Set(["nota_interna", ...(presetFields.tags ?? [])])),
      startTime: presetFields.startTime ?? "10:00",
    });
    onSelectTask(taskId);
    setPresetPicker(null);
  };

  const openFirstLocalPath = async (task: TaskItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const path = task.localPaths?.[0]?.trim() || task.title.trim();
    if (!path) return;
    const result = await openLocalPath(path);
    if (!result.ok) {
      window.alert(result.message);
    }
  };

  const pickerPresets = presetPicker ? dayPresetsFor(presetPicker.day) : [];

  return (
    <div className="flex flex-col gap-2.5 lg:h-full lg:min-h-0" onDragOver={handleContainerDragOver}>
      <PublicationPresetPickerModal
        open={presetPicker != null}
        day={presetPicker?.day ?? 1}
        month={month}
        year={year}
        mode={presetPicker?.mode ?? "draft"}
        presets={pickerPresets}
        slots={effectiveSlots}
        onClose={() => setPresetPicker(null)}
        onPick={(preset) => {
          if (!presetPicker) return;
          if (presetPicker.mode === "draft") {
            createDraftOnDay(presetPicker.day, preset);
          } else {
            createInternalNoteOnDay(presetPicker.day, preset);
          }
        }}
      />
      {/* Barra compacta de filtro rápido */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 bg-white border border-[#E6E2D8] rounded-xl px-3 py-1.5">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: "all", label: "Todos los días (01–31)" },
              { id: "with_tasks", label: "Solo con contenido" },
              { id: "drafts", label: "Estado: borrador" },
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
            · Clic en cada red para cambiar estado (A realizar → Programado → Publicado)
          </span>
        </div>
      </div>

      {/* Lista compacta de días (scroll en columna del planificador vía #planner-agenda-scroll del padre) */}
      <div
        id="planner-agenda-scroll"
        className="rounded-2xl bg-white border border-[#E6E2D8] shadow-[var(--shadow-card)] lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-y-contain"
      >
        {/* Renglón base fijo para identificar cada columna */}
        <div className="hidden md:grid sticky top-0 z-10 grid-cols-[78px_minmax(0,1fr)_168px] items-center gap-x-2.5 px-3 py-2 bg-[var(--bg-surface)]/95 backdrop-blur-xs border-b border-[var(--border-subtle)] text-[9.5px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
          <span>Fecha</span>
          <div className="flex items-center justify-between gap-2 min-w-0 pr-1">
            <span>Contenido / Título</span>
            <div className="flex items-center gap-2 shrink-0">
              <span>Redes</span>
              {activeFlavor.features.productionCounters && <span>P·D·V</span>}
              <span>Tipo</span>
              <span className="w-[88px] text-center">Estado</span>
              <span>Resp.</span>
            </div>
          </div>
          <span className="text-right">Acciones</span>
        </div>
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
              className={`px-3 py-1.5 grid grid-cols-[78px_minmax(0,1fr)_auto] items-start gap-x-2.5 gap-y-1.5 transition-colors ${
                isOver
                  ? "bg-[#FCE694]/45"
                  : isToday
                  ? "bg-[var(--accent-primary)]/10 ring-1 ring-inset ring-[var(--accent-primary)]/40"
                  : "hover:bg-[var(--bg-canvas)]/50"
              }`}
            >
              {/* Col 1: Badge del día (inline a la izquierda; hoy usa accent del flavor sin pill redundante) */}
              <div className="pt-0.5">
                <span
                  title={isToday ? "Hoy" : undefined}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold tabular-nums w-[76px] justify-center shrink-0 ${
                    isToday
                      ? "bg-[var(--accent-primary)] text-white shadow-2xs"
                      : "bg-[var(--bg-canvas-alt)] text-[var(--text-primary)]"
                  }`}
                >
                  <span className={`uppercase text-[9.5px] ${isToday ? "opacity-85" : "text-[var(--text-secondary)]"}`}>
                    {weekday}
                  </span>
                  <span className="font-mono">
                    {String(day).padStart(2, "0")}/
                    {String(month + 1).padStart(2, "0")}
                  </span>
                </span>
              </div>

              {/* Col 2: Tareas inline en desktop (en mobile bajan a ancho completo) */}
              {visibleTasks.length === 0 ? (
                <div className="pt-1 text-[11px] text-[var(--text-muted)]">—</div>
              ) : (
                <div className="col-span-3 md:col-span-1 order-3 md:order-2 space-y-1 min-w-0">
                  {visibleTasks.map((task) => {
                    const statusMeta = TASK_STATUS_META[task.status];
                    const creator = members.find(
                      (m) => m.id === task.createdBy
                    );
                    const canDelete = canDeleteTask(task, currentUser);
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
                              patchPlannerTaskDraft(task.id, { title: e.target.value })
                            }
                            placeholder="Instructivo / fix interno..."
                            className="min-w-[140px] flex-1 bg-transparent text-xs font-bold text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:bg-[var(--bg-surface)] rounded-md px-2 py-1 transition-colors"
                          />

                          <select
                            value={task.status}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) =>
                              patchPlannerTaskDraft(task.id, {
                                status: e.target.value as TaskStatus,
                              })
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
                                patchPlannerTaskDraft(task.id, {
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

                    const activePlatforms = PUBLISH_PLATFORMS.filter(
                      (pl) =>
                        Boolean(task.platformStatuses?.[pl.id]) ||
                        task.platforms.includes(pl.id)
                    );
                    const assignee =
                      members.find((m) => m.id === task.assigneeIds?.[0]) ?? creator;
                    const hasAnyNotes = Boolean(
                      task.notes?.trim() || task.internalNotes?.trim()
                    );
                    const clientObj = task.clientId
                      ? clients.find((c) => c.id === task.clientId)
                      : undefined;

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
                        className={`group relative rounded-xl [--task-detail-radius:0.75rem] px-3 py-2 flex items-center gap-2.5 border max-w-full transition-colors cursor-pointer task-detail-card ${
                          isSelected
                            ? "ui-edge-light ring-1 ring-[var(--accent-primary)]/40"
                            : "hover:border-[var(--border-strong)]"
                        } ${
                          allCountsZero
                            ? isDraft
                              ? "border-dashed border-[#EF4444]/65 bg-[#EF4444]/10"
                              : "border-[#EF4444]/55 bg-[#EF4444]/10"
                            : isDraft
                            ? "border-dashed border-[#0EA5E9] bg-[#E0F2FE]/45"
                            : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                        }`}
                      >
                        {/* Drag handle */}
                        <span
                          className="cursor-grab active:cursor-grabbing text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
                          title="Arrastrar a otro día"
                        >
                          <GripVertical className="w-3.5 h-3.5" />
                        </span>

                        {/* Cliente (solo en vista "Todos los clientes") */}
                        {!clientId && (
                          <span
                            title={
                              clientObj
                                ? `Cliente: ${clientObj.name}`
                                : "Tarea interna de la agencia"
                            }
                            className="keep-light rounded-md px-2 py-0.5 text-[10px] font-bold shrink-0 max-w-[120px] truncate"
                            style={{
                              backgroundColor: clientObj
                                ? CLIENT_PALETTES[clientObj.palette ?? "amber"].bg
                                : "#F2EFE9",
                              color: "#141413",
                            }}
                          >
                            {clientObj?.name ?? "Interna"}
                          </span>
                        )}

                        {/* Título amplio y legible */}
                        <div className="flex-1 min-w-0 flex items-center gap-2">
                          <span
                            className={`text-[12.5px] font-bold truncate ${
                              task.title?.trim()
                                ? "text-[var(--text-primary)]"
                                : "text-[var(--text-muted)] italic"
                            }`}
                          >
                            {task.title?.trim() || "Sin título (clic para editar)"}
                          </span>
                          {(task.localPaths?.[0] || looksLikeLocalPath(task.title)) && (
                            <button
                              type="button"
                              title="Abrir carpeta en el Explorador"
                              onClick={(e) => void openFirstLocalPath(task, e)}
                              className="inline-flex items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-[var(--text-secondary)] hover:border-[var(--text-primary)] cursor-pointer shrink-0"
                            >
                              <FolderOpen className="w-3 h-3" />
                            </button>
                          )}
                          {hasAnyNotes && (() => {
                            const notePreview =
                              task.internalNotes?.trim() || task.notes?.trim() || "";
                            const fullCopy = [
                              task.notes?.trim(),
                              task.internalNotes?.trim(),
                            ]
                              .filter(Boolean)
                              .join("\n");
                            const isCopied = copiedNoteId === task.id;
                            return (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  copyNoteText(task.id, fullCopy);
                                }}
                                title={`Clic para copiar: ${fullCopy}`}
                                className="hidden sm:inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] shrink-0 max-w-[180px] truncate cursor-pointer transition-colors"
                              >
                                {isCopied ? (
                                  <Check className="w-2.5 h-2.5 text-emerald-500 shrink-0" />
                                ) : (
                                  <StickyNote className="w-2.5 h-2.5 shrink-0" />
                                )}
                                <span className="truncate">
                                  {isCopied ? "Copiado" : notePreview}
                                </span>
                              </button>
                            );
                          })()}
                        </div>

                        {/* Bloque derecho compacto: solo redes activas + P/D/V + Tipo + Estado + Avatar */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          {taskEditors?.[task.id] && (
                            <span
                              title={`${taskEditors[task.id].name} está editando esta pieza ahora`}
                              className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/40 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300 shrink-0"
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                              <span className="hidden sm:inline">
                                {taskEditors[task.id].name}
                              </span>
                            </span>
                          )}
                          {/* Solo redes activas (clic para rotar estado) */}
                          {activePlatforms.length > 0 && (
                            <div className="flex items-center gap-0.5">
                              {activePlatforms.map((pl) => {
                                const st: PlatformPublishStatus =
                                  task.platformStatuses?.[pl.id] ?? "pendiente";
                                const meta = PLATFORM_STATUS_META[st];
                                return (
                                  <button
                                    key={pl.id}
                                    type="button"
                                    title={`${pl.label}: ${meta.label} (clic para rotar)`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      cyclePlatformStatus(task, pl.id);
                                    }}
                                    style={{
                                      backgroundColor: meta.bg,
                                      color: meta.fg,
                                      borderColor: meta.border,
                                    }}
                                    className="keep-light rounded px-1.5 py-0.5 text-[9.5px] font-extrabold border cursor-pointer transition-transform active:scale-95"
                                  >
                                    {pl.id}
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {/* Contadores compactos (solo lectura; se editan en la columna derecha) */}
                          {activeFlavor.features.productionCounters && (
                            <span
                              title={`Publicaciones: ${task.pubCount ?? 0} · Diseños: ${task.disCount ?? 0} · Videos: ${task.vidCount ?? 0} (editar a la derecha)`}
                              className={`hidden md:inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold border ${
                                allCountsZero
                                  ? "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300"
                                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                              }`}
                            >
                              {(task.pubCount ?? 0) > 0 && <span>P{task.pubCount}</span>}
                              {(task.disCount ?? 0) > 0 && <span>D{task.disCount}</span>}
                              {(task.vidCount ?? 0) > 0 && <span>V{task.vidCount}</span>}
                              {allCountsZero && <span>0</span>}
                            </span>
                          )}

                          {/* Tipo (pill compacta) */}
                          <span className="hidden lg:inline-flex rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
                            {task.contentType}
                          </span>

                          {/* Estado rápido (1 clic) */}
                          <select
                            value={task.status}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) =>
                              patchPlannerTaskDraft(task.id, {
                                status: e.target.value as TaskStatus,
                              })
                            }
                            style={{
                              backgroundColor: statusMeta.bg,
                              color: statusMeta.fg,
                            }}
                            className="keep-light rounded-md px-2 py-0.5 text-[10.5px] font-bold cursor-pointer focus:outline-none border border-black/10"
                          >
                            {(Object.keys(TASK_STATUS_META) as TaskStatus[]).map((st) => (
                              <option key={st} value={st}>
                                {TASK_STATUS_META[st].label}
                              </option>
                            ))}
                          </select>

                          {/* Avatar responsable (compacto) */}
                          {assignee && (
                            <span
                              title={`Responsable: ${assignee.name}`}
                              className="inline-flex items-center shrink-0"
                            >
                              <ProfileAvatar
                                icon={assignee.icon}
                                color={assignee.color}
                                avatarUrl={assignee.avatarUrl}
                                size="xs"
                              />
                            </span>
                          )}

                          {/* Acciones rápidas sutiles (visibles en hover o cuando está seleccionada) */}
                          <div
                            className={`flex items-center gap-0.5 transition-opacity ${
                              isSelected
                                ? "opacity-100"
                                : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                duplicateTask(task.id);
                              }}
                              title="Duplicar"
                              className="w-6 h-6 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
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
                                className="w-6 h-6 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:bg-rose-500/15 hover:border-rose-500/40 text-rose-500 flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Col 3: Acciones del día (Nota interna + Entrada) alineadas a la derecha */}
              <div className="col-start-3 order-2 md:order-3 flex items-center justify-end gap-1 pt-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => beginAddWithPresets(day, "internal_note")}
                  title="Agregar nota interna / instructivo / fix (no sale en PDF)"
                  className="inline-flex items-center gap-1 rounded-md hover:bg-[#FEF3C7] text-[var(--text-secondary)] hover:text-[#92400E] px-2 py-0.5 text-[11px] font-bold transition-colors cursor-pointer"
                >
                  <StickyNote className="w-3 h-3" />
                  <span className="hidden sm:inline">Nota interna</span>
                </button>
                <button
                  type="button"
                  onClick={() => beginAddWithPresets(day, "draft")}
                  title={
                    dayPresetsFor(day).length > 1
                      ? "Nueva entrada: elegir preset o vacía"
                      : "Nueva entrada en este día (estado borrador)"
                  }
                  className="inline-flex items-center gap-1 rounded-md hover:bg-[#E0F2FE] text-[var(--text-secondary)] hover:text-[#0369A1] px-2 py-0.5 text-[11px] font-bold transition-colors cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span className="hidden sm:inline">Entrada</span>
                </button>
              </div>
            </motion.div>
          );
        })}
        </div>
      </div>
    </div>
  );
}
