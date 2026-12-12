"use client";

import React, { useMemo } from "react";
import { motion } from "framer-motion";
import { Check, UserCheck } from "lucide-react";
import { useAppStore } from "@/lib/store";
import {
  CLIENT_PALETTES,
  TASK_STATUS_META,
  TaskStatus,
} from "@/lib/types";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import { AvatarStack } from "@/components/ui/AvatarStack";
import { ProgressRing } from "@/components/ui/ProgressRing";

const STATUS_COLUMNS: TaskStatus[] = [
  "borrador",
  "a_planificar",
  "planificada",
  "en_progreso",
  "en_revision",
  "completada",
  "descartada",
];

export function TasksView() {
  const {
    tasks,
    clients,
    members,
    currentUser,
    activeClientFilter,
    onlyMyTasks,
    setOnlyMyTasks,
    searchQuery,
    updateTaskStatus,
    toggleSubtask,
  } = useAppStore();

  const archivedClientIds = useMemo(
    () => new Set(clients.filter((client) => client.archivedAt).map((client) => client.id)),
    [clients]
  );

  const filtered = useMemo(() => {
    return tasks.filter((t) => {
      if (archivedClientIds.has(t.clientId)) return false;
      const matchClient =
        activeClientFilter === "all" || t.clientId === activeClientFilter;
      const matchUser =
        !onlyMyTasks ||
        !currentUser ||
        t.assigneeIds.includes(currentUser.id);
      const q = searchQuery.trim().toLowerCase();
      const matchQ = !q || t.title.toLowerCase().includes(q);
      return matchClient && matchUser && matchQ;
    });
  }, [tasks, activeClientFilter, onlyMyTasks, currentUser, searchQuery, archivedClientIds]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-editorial text-2xl md:text-3xl font-bold text-[#141413]">
          Tareas & Publicaciones
        </h1>

        <button
          type="button"
          onClick={() => setOnlyMyTasks(!onlyMyTasks)}
          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold border cursor-pointer transition-colors ${
            onlyMyTasks
              ? "bg-[#141413] text-white border-[#141413]"
              : "bg-white text-[#141413] border-[#E6E2D8]"
          }`}
        >
          <UserCheck className="w-3.5 h-3.5" />
          <span>{onlyMyTasks ? "Viendo: Mis tareas" : "Viendo: Todo el equipo"}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-7 gap-3.5 items-start">
        {STATUS_COLUMNS.map((statusKey) => {
          const meta = TASK_STATUS_META[statusKey];
          const colTasks = filtered.filter((t) => t.status === statusKey && t.status !== "finalizada");

          return (
            <div
              key={statusKey}
              className="min-w-0 rounded-[22px] bg-[#F2EFE9]/75 border border-[#E6E2D8] p-3 space-y-3"
            >
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: meta.dot }}
                  />
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#141413]">
                    {meta.label}
                  </h2>
                </div>
                <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-[#5C5A55] tabular-nums">
                  {colTasks.length}
                </span>
              </div>

              <div className="space-y-2.5">
                {colTasks.map((task) => {
                  const client = clients.find((c) => c.id === task.clientId);
                  const palette = client
                    ? CLIENT_PALETTES[client.palette]
                    : CLIENT_PALETTES.amber;
                  const taskMembers = members.filter((m) =>
                    task.assigneeIds.includes(m.id)
                  );
                  const doneSubs = task.subtasks.filter((s) => s.done).length;
                  const pct =
                    task.subtasks.length > 0
                      ? (doneSubs / task.subtasks.length) * 100
                      : task.status === "completada"
                      ? 100
                      : 20;

                  return (
                    <motion.div
                      key={task.id}
                      layout
                      transition={MOTION_SPRINGS.gentle}
                      className="rounded-[18px] bg-white border border-[#E6E2D8] p-3.5 shadow-xs space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="rounded-full px-2.5 py-0.5 text-[10px] font-bold text-[#141413]"
                          style={{ backgroundColor: palette.bg }}
                        >
                          {client?.name}
                        </span>
                        <ProgressRing
                          percent={pct}
                          size={26}
                          strokeWidth={3}
                          color={palette.accent}
                        />
                      </div>

                      <div>
                        <span className="text-[10px] font-bold text-[#9A968E] uppercase">
                          {task.category}
                        </span>
                        <h3 className="text-sm font-bold text-[#141413] leading-snug">
                          {task.title}
                        </h3>
                      </div>

                      {task.subtasks.length > 0 && (
                        <div className="space-y-1">
                          {task.subtasks.slice(0, 2).map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => toggleSubtask(task.id, s.id)}
                              className="w-full flex items-center gap-2 text-left text-[11px] text-[#5C5A55] hover:text-[#141413] cursor-pointer"
                            >
                              <span
                                className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                                  s.done
                                    ? "bg-[#141413] border-[#141413] text-white"
                                    : "border-[#CFC9BC]"
                                }`}
                              >
                                {s.done && (
                                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                                )}
                              </span>
                              <span
                                className={s.done ? "line-through opacity-60" : ""}
                              >
                                {s.title}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="pt-2 border-t border-[#E6E2D8] flex items-center justify-between gap-2">
                        <AvatarStack members={taskMembers} max={3} size="xs" />
                        <select
                          value={task.status}
                          onChange={(e) =>
                            updateTaskStatus(
                              task.id,
                              e.target.value as TaskStatus
                            )
                          }
                          className="rounded-full bg-[#FAF8F3] border border-[#E6E2D8] px-2 py-1 text-[10px] font-bold text-[#141413] focus:outline-none cursor-pointer"
                        >
                          {[...STATUS_COLUMNS, "finalizada" as TaskStatus].map((st) => (
                            <option key={st} value={st}>
                              {TASK_STATUS_META[st].label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {filtered.some((task) => task.status === "finalizada") && (
        <section className="rounded-[24px] bg-white border border-[#E6E2D8] p-4 space-y-3">
          <h2 className="text-sm font-bold text-[#141413]">Archivadas / Finalizadas</h2>
          <div className="space-y-2">
            {filtered
              .filter((task) => task.status === "finalizada")
              .map((task) => (
                <div key={task.id} className="flex items-center justify-between gap-3 rounded-2xl bg-[#FAF8F3] px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#141413] truncate">{task.title}</p>
                    <p className="text-[11px] text-[#5C5A55]">
                      {clients.find((client) => client.id === task.clientId)?.name ?? "Sin cliente"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateTaskStatus(task.id, "en_progreso")}
                    className="rounded-full bg-[#141413] text-white px-3 py-1.5 text-[11px] font-bold cursor-pointer"
                  >
                    Restaurar
                  </button>
                </div>
              ))}
          </div>
        </section>
      )}
    </div>
  );
}
