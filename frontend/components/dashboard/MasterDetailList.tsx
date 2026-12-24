"use client";

import { sparkleOnCompletion } from "@/lib/seasonalEvents";

import React from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, Check, Lock, MessageSquare, UserPlus } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { CLIENT_PALETTES, TASK_STATUS_META, TaskItem } from "@/lib/types";
import { AvatarStack } from "@/components/ui/AvatarStack";
import { ResourceChip } from "@/components/ui/ResourceChip";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";
import { TakeTaskButton } from "@/components/tasks/TakeTaskButton";
import { isTaskUnassigned } from "@/lib/taskAssignees";

import { MOTION_EASING, MOTION_SPRINGS } from "@/lib/motion/presets";

const ACTIVE_TASK_MORPH_LAYOUT = "dashboard-active-task-morph";

interface MasterDetailListProps {
  tasks: TaskItem[];
  selectedId: string;
  onSelect: (id: string) => void;
}

interface TaskPanelsProps {
  tasks: TaskItem[];
  selectedTask: TaskItem | undefined;
  onSelect: (id: string) => void;
  className?: string;
}

export function ActiveTasksListPanel({
  tasks,
  selectedTask,
  onSelect,
  className = "",
}: TaskPanelsProps) {
  const { clients } = useAppStore();

  if (tasks.length === 0) {
    return (
      <div
        className={`rounded-[22px] bg-white border border-[#E6E2D8] p-8 text-center h-full flex flex-col justify-center ${className}`}
      >
        <p className="font-editorial text-lg font-bold text-[#141413]">
          Sin tareas para este filtro
        </p>
        <p className="text-xs text-[#5C5A55] mt-1">
          Prueba cambiar entre &quot;Mis tareas&quot; y &quot;Todo el equipo&quot; o crea una tarea nueva.
        </p>
      </div>
    );
  }

  return (
    <div className={`relative z-10 space-y-2 min-w-0 ${className}`}>
      <div className="space-y-1.5 lg:pr-3">
        {tasks.slice(0, 6).map((task, idx, list) => {
          const isFirst = idx === 0;
          const isLast = idx === list.length - 1;
          const client = clients.find((c) => c.id === task.clientId);
          const palette = client
            ? CLIENT_PALETTES[client.palette]
            : CLIENT_PALETTES.rose;
          const statusMeta = TASK_STATUS_META[task.status];
          const isSelected = selectedTask?.id === task.id;
          const unassigned = isTaskUnassigned(task.assigneeIds);

          return (
            <button
              key={task.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelect(task.id)}
              className={`relative w-full text-left px-3.5 py-2.5 flex items-center gap-3 cursor-pointer transition-colors ${
                isSelected
                  ? "z-10"
                  : "rounded-2xl bg-[var(--bg-canvas-alt)]/75 hover:bg-[var(--bg-canvas-alt)]"
              }`}
              style={
                isSelected
                  ? {
                      color: palette.textOnPastel,
                    }
                  : undefined
              }
            >
              {isSelected && (
                <motion.span
                  layoutId={ACTIVE_TASK_MORPH_LAYOUT}
                  transition={MOTION_SPRINGS.snappy}
                  aria-hidden="true"
                  className="pastel-surface pointer-events-none absolute inset-y-0 left-0 right-0 rounded-2xl lg:-right-9 lg:rounded-r-none"
                  style={{ backgroundColor: palette.bg }}
                >
                  {/* Concave liquid fillets (desktop): alineados al borde del panel (right-6 = 24px de solape sobre el radio de 24px del panel) */}
                  {!isFirst && (
                    <span
                      className="hidden lg:block pointer-events-none absolute -top-4 right-6 size-4"
                      style={{
                        background: `radial-gradient(circle at 0 0, transparent 15.5px, ${palette.bg} 16px)`,
                      }}
                    />
                  )}
                  {!isLast && (
                    <span
                      className="hidden lg:block pointer-events-none absolute -bottom-4 right-6 size-4"
                      style={{
                        background: `radial-gradient(circle at 0 100%, transparent 15.5px, ${palette.bg} 16px)`,
                      }}
                    />
                  )}
                </motion.span>
              )}
              <span
                className="relative z-10 w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 transition-colors duration-200"
                style={{
                  backgroundColor: isSelected ? "rgba(255,255,255,0.88)" : palette.bg,
                  color: "#141413",
                }}
              >
                {client?.name.slice(0, 2).toUpperCase() ?? "CL"}
              </span>

              <div className="relative z-10 min-w-0 flex-1">
                <p
                  className={`text-[13px] font-bold truncate transition-colors duration-200 ${
                    isSelected ? "" : "text-[var(--text-primary)]"
                  }`}
                >
                  {task.title}
                </p>
                <p
                  className={`text-[11px] truncate transition-colors duration-200 ${
                    isSelected ? "opacity-80" : "text-[var(--text-secondary)]"
                  }`}
                >
                  {client?.name ?? "Interna"}
                </p>
              </div>

              <div className="relative z-10 flex items-center shrink-0">
                {unassigned ? (
                  <span className="rounded-full bg-[var(--ui-action-bg)] text-[var(--ui-action-text)] px-2.5 py-0.5 text-[10px] font-bold">
                    Sin asignar
                  </span>
                ) : (
                  <span
                    className="rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                    style={
                      isSelected
                        ? { backgroundColor: "rgba(255,255,255,0.75)", color: "#141413" }
                        : { backgroundColor: statusMeta.bg, color: statusMeta.fg }
                    }
                  >
                    {statusMeta.label}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function TaskInspectorPanel({
  selectedTask,
  className = "",
}: {
  selectedTask: TaskItem | undefined;
  className?: string;
}) {
  const {
    clients,
    members,
    resources,
    currentUser,
    toggleSubtask,
    assignTaskTo,
    updateTaskStatus,
  } = useAppStore();

  const selectedClient = clients.find((c) => c.id === selectedTask?.clientId);
  const selectedPalette = selectedClient
    ? CLIENT_PALETTES[selectedClient.palette]
    : CLIENT_PALETTES.rose;

  if (!selectedTask) {
    return null;
  }

  return (
    <div className={`flex min-h-0 ${className}`}>
      <motion.div
        animate={{
          backgroundColor: selectedPalette.bg,
          color: selectedPalette.textOnPastel,
        }}
        transition={MOTION_SPRINGS.snappy}
        className="pastel-surface relative w-full min-w-0 max-w-full rounded-[24px] p-4 sm:p-5 lg:pl-7 flex flex-col justify-between min-h-[260px] h-full overflow-hidden"
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={selectedTask.id}
            initial={{ opacity: 0, y: 6, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -5, scale: 0.99 }}
            transition={{ duration: 0.18, ease: MOTION_EASING.editorial }}
            className="flex flex-1 flex-col justify-between min-h-0"
          >
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider opacity-90">
                  {selectedClient?.name ?? "Cliente"} ·{" "}
                  {TASK_STATUS_META[selectedTask.status].label}
                </span>
                <h4 className="font-editorial text-lg font-bold leading-snug mt-0.5">
                  {selectedTask.title}
                </h4>
              </div>
              <span className="keep-light rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-bold text-[#141413] tabular-nums shrink-0">
                {selectedTask.startTime} – {selectedTask.endTime}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5 mt-3">
              {selectedTask.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-black/10 px-2.5 py-0.5 text-[11px] font-semibold"
                >
                  {tag}
                </span>
              ))}
            </div>

            <p className="text-xs leading-relaxed opacity-85 mt-3">
              {selectedTask.description}
            </p>

            <div className="mt-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider opacity-90 inline-flex items-center gap-1">
                  <UserPlus className="w-3 h-3" />
                  {currentUser && selectedTask.createdBy === currentUser.id
                    ? "Asignado a (clic para asignar/quitar)"
                    : "Asignado a (podés sumar o quitar a quienes agregaste)"}
                </p>
                <TakeTaskButton
                  taskId={selectedTask.id}
                  assigneeIds={selectedTask.assigneeIds}
                  size="compact"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {members.map((m) => {
                  const assigned = selectedTask.assigneeIds.includes(m.id);
                  const isCreator = Boolean(
                    currentUser && selectedTask.createdBy === currentUser.id
                  );
                  const addedByMe = Boolean(
                    currentUser && selectedTask.assignedBy?.[m.id] === currentUser.id
                  );
                  const canRemove = isCreator || addedByMe;
                  const locked = assigned && !canRemove;

                  return (
                    <button
                      key={m.id}
                      type="button"
                      disabled={locked}
                      onClick={() => {
                        if (locked) return;
                        assignTaskTo(selectedTask.id, m.id);
                      }}
                      title={
                        locked
                          ? "Solo el creador de la tarea o quien agregó a este integrante puede quitarlo"
                          : assigned
                          ? `Quitar a ${m.name} de la tarea`
                          : `Agregar a ${m.name} a la tarea`
                      }
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold border transition-colors ${
                        locked
                          ? "bg-[#141413]/90 text-white border-[#141413]/80 cursor-not-allowed"
                          : assigned
                          ? "bg-[#141413] text-white border-[#141413] cursor-pointer hover:bg-[#2A2A28]"
                          : "bg-white/70 text-[#141413] border-black/10 hover:bg-white cursor-pointer"
                      }`}
                    >
                      <ProfileAvatar
                        icon={m.icon}
                        color={m.color}
                        avatarUrl={m.avatarUrl}
                        size="xs"
                      />
                      <span>{m.name}</span>
                      {locked && <Lock className="w-2.5 h-2.5 opacity-65 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedTask.subtasks.length > 0 && (
              <div className="mt-4 space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider opacity-90">
                  Subtareas
                </p>
                {selectedTask.subtasks.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => toggleSubtask(selectedTask.id, sub.id)}
                    className="keep-light w-full flex items-center gap-2.5 rounded-xl bg-white/85 hover:bg-white px-3 py-1.5 text-left transition-colors cursor-pointer"
                  >
                    <span
                      className={`w-4 h-4 rounded-full flex items-center justify-center border transition-colors shrink-0 ${
                        sub.done
                          ? "bg-[#141413] border-[#141413] text-white"
                          : "border-[#141413]/40 bg-white"
                      }`}
                    >
                      {sub.done && (
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      )}
                    </span>
                    <span
                      className={`text-xs font-semibold text-[#141413] ${
                        sub.done ? "line-through opacity-55" : ""
                      }`}
                    >
                      {sub.title}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-black/10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between min-w-0">
            <div className="flex min-w-0 items-center gap-2 overflow-hidden">
              <AvatarStack
                members={members.filter((m) =>
                  selectedTask.assigneeIds.includes(m.id)
                )}
                size="sm"
              />
              <div className="flex items-center gap-1">
                {resources
                  .filter((r) => r.taskId === selectedTask.id)
                  .slice(0, 3)
                  .map((res) => (
                    <ResourceChip
                      key={res.id}
                      kind={res.kind}
                      compact
                      title={res.title}
                    />
                  ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto sm:justify-end">
              <button
                type="button"
                onClick={(event) => {
                  const status = selectedTask.status === "completada" ? "en_progreso" : "completada";
                  updateTaskStatus(selectedTask.id, status);
                  sparkleOnCompletion(event.currentTarget, status);
                }}
                className={`keep-light inline-flex items-center gap-1 rounded-full px-2.5 sm:px-3 py-1.5 text-[10px] sm:text-[11px] font-bold border transition-colors cursor-pointer ${
                  selectedTask.status === "completada"
                    ? "bg-[#DCFCE7] border-[#86EFAC] text-[#14532D]"
                    : "bg-white/90 border-black/10 text-[#141413] hover:bg-white"
                }`}
              >
                <Check className="w-3 h-3 stroke-[2.8]" />
                <span>
                  {selectedTask.status === "completada" ? "Completada" : "Dar por terminada"}
                </span>
              </button>
              <Link
                href={`/planner?client=${encodeURIComponent(
                  selectedTask.clientId || "all"
                )}&year=${selectedTask.planYear}&month=${selectedTask.planMonth}&day=${selectedTask.planDay}&task=${encodeURIComponent(
                  selectedTask.id
                )}`}
                title="Abrir y editar esta tarea en el Planificador"
                className="keep-light inline-flex items-center gap-1 rounded-full bg-white/90 hover:bg-white border border-black/10 text-[#141413] px-2.5 sm:px-3 py-1.5 text-[10px] sm:text-[11px] font-bold transition-colors"
              >
                <CalendarDays className="w-3 h-3" />
                <span>Planificador</span>
              </Link>
              <Link
                href="/team"
                className="inline-flex items-center gap-1 rounded-full bg-[#141413] text-white px-2.5 sm:px-3 py-1.5 text-[10px] sm:text-[11px] font-semibold hover:bg-[#2A2A28] transition-colors whitespace-nowrap"
              >
                <MessageSquare className="w-3 h-3 shrink-0" />
                <span className="sm:hidden">Hilo</span>
                <span className="hidden sm:inline">Hilo equipo</span>
              </Link>
            </div>
          </div>
          </motion.div>
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

export function MasterDetailList({
  tasks,
  selectedId,
  onSelect,
}: MasterDetailListProps) {
  const selectedTask = tasks.find((t) => t.id === selectedId) ?? tasks[0];

  if (tasks.length === 0) {
    return (
      <div className="rounded-[22px] bg-white border border-[#E6E2D8] p-8 text-center">
        <p className="font-editorial text-lg font-bold text-[#141413]">
          Sin tareas para este filtro
        </p>
        <p className="text-xs text-[#5C5A55] mt-1">
          Prueba cambiar entre &quot;Mis tareas&quot; y &quot;Todo el equipo&quot; o crea una tarea nueva.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
      <div className="xl:col-span-6">
        <ActiveTasksListPanel
          tasks={tasks}
          selectedTask={selectedTask}
          onSelect={onSelect}
        />
      </div>
      {selectedTask && (
        <div className="xl:col-span-6 flex">
          <TaskInspectorPanel selectedTask={selectedTask} />
        </div>
      )}
    </div>
  );
}