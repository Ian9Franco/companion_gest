"use client";

import React from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, CalendarDays, Check, Lock, MessageSquare, UserPlus } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { CLIENT_PALETTES, TASK_STATUS_META, TaskItem } from "@/lib/types";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { AvatarStack } from "@/components/ui/AvatarStack";
import { ResourceChip } from "@/components/ui/ResourceChip";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";
import { TakeTaskButton } from "@/components/tasks/TakeTaskButton";
import { isTaskUnassigned } from "@/lib/taskAssignees";
import { TaskTypeBadge, taskTypeStripeStyle } from "@/components/tasks/TaskTypeBadge";

interface MasterDetailListProps {
  tasks: TaskItem[];
  selectedId: string;
  onSelect: (id: string) => void;
}

export function MasterDetailList({
  tasks,
  selectedId,
  onSelect,
}: MasterDetailListProps) {
  const {
    clients,
    members,
    resources,
    currentUser,
    toggleSubtask,
    assignTaskTo,
    updateTaskStatus,
  } = useAppStore();

  const selectedTask = tasks.find((t) => t.id === selectedId) ?? tasks[0];
  const selectedClient = clients.find((c) => c.id === selectedTask?.clientId);
  const selectedPalette = selectedClient
    ? CLIENT_PALETTES[selectedClient.palette]
    : CLIENT_PALETTES.rose;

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
      {/* Lista izquierda */}
      <div className="xl:col-span-6 space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm font-bold text-[#141413]">
            Tareas activas ({tasks.length})
          </h3>
          <Link
            href="/tasks"
            className="text-xs font-semibold text-[#5C5A55] hover:text-[#141413] inline-flex items-center gap-0.5"
          >
            Ver tablero <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="space-y-2">
          {tasks.slice(0, 5).map((task) => {
            const client = clients.find((c) => c.id === task.clientId);
            const palette = client
              ? CLIENT_PALETTES[client.palette]
              : CLIENT_PALETTES.amber;
            const statusMeta = TASK_STATUS_META[task.status];
            const isSelected = selectedTask?.id === task.id;
            const doneCount = task.subtasks.filter((s) => s.done).length;
            const pct =
              task.subtasks.length > 0
                ? (doneCount / task.subtasks.length) * 100
                : task.status === "completada"
                ? 100
                : 35;

            return (
              <button
                key={task.id}
                type="button"
                onClick={() => onSelect(task.id)}
<<<<<<< HEAD
                className="relative w-full text-left rounded-full px-3.5 py-2.5 border border-[#E6E2D8] border-l-[3px] bg-white flex items-center gap-3 cursor-pointer transition-shadow hover:shadow-xs overflow-hidden"
                style={taskTypeStripeStyle(task)}
=======
                className={`relative w-full text-left rounded-full px-3.5 py-2.5 border border-[#E6E2D8] bg-white flex items-center gap-3 cursor-pointer transition-shadow hover:shadow-xs overflow-hidden ${
                  isSelected ? "keep-light" : ""
                }`}
>>>>>>> 83a07c4 (Fix Fanger night contrast on pastels and chat avatars)
              >
                {isSelected && (
                  <motion.span
                    layoutId="master-detail-highlight"
                    transition={MOTION_SPRINGS.snappy}
                    className="absolute inset-0 rounded-full"
                    style={{ backgroundColor: palette.bg }}
                  />
                )}

                <span
                  className="relative z-10 w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                  style={{
                    backgroundColor: isSelected ? "#FFFFFF" : palette.bg,
                    color: "#141413",
                  }}
                >
                  {client?.name.slice(0, 2).toUpperCase() ?? "CL"}
                </span>

                <div className="relative z-10 min-w-0 flex-1">
                  <p
                    className={`text-[13px] font-bold truncate ${
                      isSelected ? "text-[#141413]" : "text-[var(--text-primary)]"
                    }`}
                  >
                    {task.title}
                  </p>
                  <p
                    className={`text-[11px] truncate ${
                      isSelected ? "text-[#4A4742]" : "text-[var(--text-secondary)]"
                    }`}
                  >
                    {client?.name} · {task.category}
                  </p>
                </div>

                <div className="relative z-10 flex items-center gap-2 shrink-0">
                  <TaskTypeBadge task={task} className="hidden sm:inline-flex" />
                  {isTaskUnassigned(task.assigneeIds) && (
                    <span className="hidden sm:inline-block rounded-full bg-[#141413] text-white px-2 py-0.5 text-[10px] font-bold">
                      Sin asignar
                    </span>
                  )}
                  <span
                    className="hidden sm:inline-block rounded-full px-2 py-0.5 text-[10px] font-bold"
                    style={{ backgroundColor: statusMeta.bg, color: statusMeta.fg }}
                  >
                    {statusMeta.label}
                  </span>
                  <ProgressRing
                    percent={pct}
                    size={28}
                    strokeWidth={3}
                    color={palette.accent}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tarjeta de detalle derecha acoplada */}
      {selectedTask && (
        <div className="xl:col-span-6 flex">
          <AnimatePresence mode="wait">
            <motion.div
              key={selectedTask.id}
              initial={{ opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -6 }}
              transition={{ duration: 0.18 }}
              className="pastel-surface w-full rounded-[24px] p-5 border border-black/5 flex flex-col justify-between"
              style={{
                backgroundColor: selectedPalette.bg,
                color: selectedPalette.textOnPastel,
              }}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider opacity-70">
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

                {/* Asignar / Reasignar rápido entre integrantes */}
                <div className="mt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider opacity-70 inline-flex items-center gap-1">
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

                {/* Subtareas interactivas */}
                {selectedTask.subtasks.length > 0 && (
                  <div className="mt-4 space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider opacity-70">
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

              {/* Pie */}
              <div className="mt-4 pt-3 border-t border-black/10 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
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

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      updateTaskStatus(
                        selectedTask.id,
                        selectedTask.status === "completada" ? "en_progreso" : "completada"
                      )
                    }
                    className={`keep-light inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold border transition-colors cursor-pointer ${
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
                    className="keep-light inline-flex items-center gap-1 rounded-full bg-white/90 hover:bg-white border border-black/10 text-[#141413] px-3 py-1.5 text-[11px] font-bold transition-colors"
                  >
                    <CalendarDays className="w-3 h-3" />
                    <span>Planificador</span>
                  </Link>
                  <Link
                    href="/team"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#141413] text-white px-3 py-1.5 text-[11px] font-semibold hover:bg-[#2A2A28] transition-colors"
                  >
                    <MessageSquare className="w-3 h-3" />
                    <span>Hilo equipo</span>
                  </Link>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
