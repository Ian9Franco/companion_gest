"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { Copy, Plus, Trash2, Video } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { CLIENT_PALETTES, TASK_STATUS_META, TaskItem } from "@/lib/types";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import { AvatarStack } from "@/components/ui/AvatarStack";

const WEEK_COLUMNS = [
  { label: "LUN", date: "08/12" },
  { label: "MAR", date: "09/12" },
  { label: "MIÉ", date: "10/12" },
  { label: "JUE", date: "11/12", isToday: true },
  { label: "VIE", date: "12/12" },
  { label: "SÁB", date: "13/12" },
  { label: "DOM", date: "14/12" },
];

interface WeekGridProps {
  clientId: string;
  month: number;
  year: number;
  tasks: TaskItem[];
  selectedId: string;
  onSelect: (id: string) => void;
}

/**
 * Grilla semanal con Drag & Drop entre columnas, botón "+" por día
 * y borrado exclusivo del creador.
 */
export function WeekGrid({
  clientId,
  month,
  year,
  tasks,
  selectedId,
  onSelect,
}: WeekGridProps) {
  const {
    clients,
    members,
    currentUser,
    moveTaskDay,
    duplicateTask,
    deleteTask,
    addTask,
  } = useAppStore();
  const [dragId, setDragId] = useState<string | null>(null);
  const [overCol, setOverCol] = useState<number | null>(null);

  const handleAddOnWeekCol = (dayIdx: number) => {
    const planDay = Math.min(28, 8 + dayIdx);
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
      planDay,
      dayIndex: dayIdx,
      durationDays: 1,
      startTime: "10:00",
      endTime: "11:00",
      dueDate: `${year}-${String(month + 1).padStart(2, "0")}-${String(planDay).padStart(2, "0")}`,
      assigneeIds: [currentUser?.id ?? "m1"],
      tags: [],
      localPaths: [],
      subtasks: [],
    });
  };

  return (
    <div className="rounded-2xl bg-white border border-[#E6E2D8] p-4 overflow-x-auto shadow-[var(--shadow-card)]">
      <div className="min-w-[780px] relative">
        <div className="grid grid-cols-7 gap-2.5 pb-3 border-b border-[#E6E2D8]">
          {WEEK_COLUMNS.map((col, idx) => (
            <div
              key={col.label}
              className={`rounded-xl py-2 px-2 flex items-center justify-between transition-colors ${
                col.isToday
                  ? "bg-[#141413] text-[#FAF8F3]"
                  : "bg-[#FAF8F3] text-[#5C5A55]"
              }`}
            >
              <div>
                <div className="text-[10px] font-bold tracking-wider uppercase opacity-80">
                  {col.label}
                </div>
                <div className="text-xs font-extrabold tabular-nums mt-0.5">
                  {col.date}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleAddOnWeekCol(idx)}
                title={`Agregar el ${col.label}`}
                className="w-6 h-6 rounded-md bg-white/15 hover:bg-white/30 flex items-center justify-center cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        <div className="relative flex items-center gap-2 my-3">
          <span className="rounded-md bg-[#F6C8E4] px-2.5 py-0.5 text-[10px] font-bold text-[#141413] tabular-nums shrink-0">
            09:42
          </span>
          <div className="flex-1 border-t border-dashed border-[#EC4899]" />
        </div>

        <div className="grid grid-cols-7 gap-2.5 min-h-[380px]">
          {WEEK_COLUMNS.map((col, dayIdx) => {
            const dayTasks = tasks
              .filter((t) => t.dayIndex === dayIdx)
              .sort((a, b) => a.startTime.localeCompare(b.startTime));
            const isOver = overCol === dayIdx;

            return (
              <div
                key={col.label}
                onDragOver={(e) => {
                  e.preventDefault();
                  setOverCol(dayIdx);
                }}
                onDragLeave={() => setOverCol(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragId) moveTaskDay(dragId, dayIdx);
                  setDragId(null);
                  setOverCol(null);
                }}
                className={`rounded-xl p-1.5 space-y-2.5 transition-colors ${
                  isOver
                    ? "bg-[#FCE694]/45 ring-2 ring-dashed ring-[#141413]"
                    : col.isToday
                    ? "bg-[#FAF8F3]/90"
                    : "bg-[#FAF8F3]/40"
                }`}
              >
                {dayTasks.map((task) => {
                  const client = clients.find((c) => c.id === task.clientId);
                  const palette = client
                    ? CLIENT_PALETTES[client.palette]
                    : CLIENT_PALETTES.amber;
                  const statusMeta = TASK_STATUS_META[task.status];
                  const taskMembers = members.filter((m) =>
                    task.assigneeIds.includes(m.id)
                  );
                  const isSelected = task.id === selectedId;

                  return (
                    <motion.div
                      key={task.id}
                      draggable
                      onDragStart={() => setDragId(task.id)}
                      onDragEnd={() => {
                        setDragId(null);
                        setOverCol(null);
                      }}
                      onClick={() => onSelect(task.id)}
                      whileHover={{ y: -2 }}
                      transition={MOTION_SPRINGS.snappy}
                      className={`pastel-surface group w-full text-left rounded-xl p-3 border transition-shadow cursor-grab active:cursor-grabbing ${
                        isSelected
                          ? "ring-2 ring-[#141413] border-transparent shadow-md"
                          : task.status === "borrador"
                          ? "border-dashed border-[#0EA5E9]"
                          : "border-black/5 hover:shadow-sm"
                      } ${task.status === "descartada" ? "opacity-60" : ""}`}
                      style={{
                        backgroundColor:
                          task.status === "borrador" ? "#E0F2FE" : palette.bg,
                        color:
                          task.status === "borrador"
                            ? "#0369A1"
                            : palette.textOnPastel,
                      }}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="rounded-md bg-white/80 px-1.5 py-0.5 text-[9.5px] font-bold text-[#141413]">
                          {task.contentType}
                        </span>
                        <div className="hidden group-hover:flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              duplicateTask(task.id);
                            }}
                            className="w-5 h-5 rounded bg-white/80 flex items-center justify-center cursor-pointer"
                            title="Duplicar"
                          >
                            <Copy className="w-2.5 h-2.5" />
                          </button>
                          {(!currentUser || task.createdBy === currentUser.id) && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteTask(task.id);
                              }}
                              className="w-5 h-5 rounded bg-white/80 flex items-center justify-center cursor-pointer"
                              title="Eliminar (solo creador)"
                            >
                              <Trash2 className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <p
                        className={`text-xs font-extrabold leading-snug text-[#141413] ${
                          task.status === "descartada" ? "line-through" : ""
                        }`}
                      >
                        {task.title}
                      </p>

                      {task.platforms.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {task.platforms.map((p) => (
                            <span
                              key={p}
                              className="rounded bg-[#141413]/10 px-1 text-[9px] font-bold"
                            >
                              {p}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="mt-2.5 flex items-center justify-between gap-1">
                        <AvatarStack members={taskMembers} max={2} size="xs" />
                        {task.hasMeeting ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#141413] text-white px-2 py-0.5 text-[9.5px] font-semibold">
                            <Video className="w-2.5 h-2.5" /> Unirse
                          </span>
                        ) : (
                          <span
                            className="rounded-md px-1.5 py-0.5 text-[9.5px] font-bold"
                            style={{
                              backgroundColor: statusMeta.bg,
                              color: statusMeta.fg,
                            }}
                          >
                            {statusMeta.label}
                          </span>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
