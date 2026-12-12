"use client";

import React from "react";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { CLIENT_PALETTES, TaskItem } from "@/lib/types";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import { AvatarStack } from "@/components/ui/AvatarStack";
import { ResourceChip } from "@/components/ui/ResourceChip";

const GANTT_DAYS = [
  { label: "Lun", num: "08" },
  { label: "Mar", num: "09" },
  { label: "Mié", num: "10" },
  { label: "Jue", num: "11", isToday: true },
  { label: "Vie", num: "12" },
  { label: "Sáb", num: "13" },
  { label: "Dom", num: "14" },
];

interface GanttTimelineProps {
  tasks: TaskItem[];
  selectedId: string;
  onSelect: (id: string) => void;
}

/**
 * Vista Timeline / Gantt de Cápsulas (referencia Project Tasks):
 * Barras muy redondeadas con sombra de color difusa (colored glow),
 * avatares, chips de herramientas y línea vertical de hora actual.
 */
export function GanttTimeline({
  tasks,
  selectedId,
  onSelect,
}: GanttTimelineProps) {
  const { clients, members, resources, moveTaskDay } = useAppStore();

  return (
    <div className="rounded-[24px] bg-white border border-[#E6E2D8] p-5 overflow-x-auto shadow-[var(--shadow-card)]">
      <div className="min-w-[720px] relative">
        {/* Cabecera de días */}
        <div className="grid grid-cols-7 text-center pb-4 border-b border-[#E6E2D8]">
          {GANTT_DAYS.map((d) => (
            <div key={d.label} className="flex flex-col items-center">
              <span
                className={`text-xs font-semibold ${
                  d.isToday ? "text-[#3B82F6]" : "text-[#9A968E]"
                }`}
              >
                {d.label}
              </span>
              <span
                className={`text-sm font-extrabold tabular-nums mt-0.5 ${
                  d.isToday ? "text-[#3B82F6]" : "text-[#141413]"
                }`}
              >
                {d.num}
              </span>
            </div>
          ))}
        </div>

        {/* Línea vertical coral de tiempo real (posicionado en Jueves) */}
        <div
          className="pointer-events-none absolute top-14 bottom-2 w-px bg-[#F43F5E]/65 z-20"
          style={{ left: "48%" }}
        >
          <span className="absolute -top-6 -translate-x-1/2 rounded-full bg-[#FFE4E6] text-[#E11D48] px-2.5 py-0.5 text-[10px] font-bold tabular-nums shadow-xs">
            09:42
          </span>
        </div>

        {/* Carriles de cápsulas */}
        <div className="relative py-6 space-y-5">
          {/* Líneas de grilla vertical */}
          <div className="pointer-events-none absolute inset-0 grid grid-cols-7">
            {GANTT_DAYS.map((d) => (
              <div
                key={d.label}
                className={`border-r border-[#E6E2D8]/50 last:border-r-0 ${
                  d.isToday ? "bg-[#C3D7F7]/15" : ""
                }`}
              />
            ))}
          </div>

          {tasks.map((task) => {
            const client = clients.find((c) => c.id === task.clientId);
            const palette = client
              ? CLIENT_PALETTES[client.palette]
              : CLIENT_PALETTES.lavender;
            const taskMembers = members.filter((m) =>
              task.assigneeIds.includes(m.id)
            );
            const taskResources = resources.filter((r) => r.taskId === task.id);
            const isSelected = task.id === selectedId;

            const leftPct = (task.dayIndex / 7) * 100;
            const widthPct = Math.min(
              ((task.durationDays || 2) / 7) * 100,
              100 - leftPct
            );

            return (
              <div key={task.id} className="relative h-12 flex items-center z-10">
                <motion.div
                  layout
                  transition={MOTION_SPRINGS.tactile}
                  whileHover={{ y: -2, scale: 1.01 }}
                  onClick={() => onSelect(task.id)}
                  style={{
                    left: `${leftPct}%`,
                    width: `${Math.max(widthPct, 28)}%`,
                    backgroundColor: palette.accent,
                    boxShadow: `0 10px 24px -6px ${palette.glow}`,
                  }}
                  className={`absolute h-11 rounded-full px-2.5 flex items-center justify-between gap-2 text-white cursor-pointer select-none ${
                    isSelected ? "ring-2 ring-[#141413] ring-offset-2" : ""
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <AvatarStack members={taskMembers} max={2} size="sm" />
                    <span className="text-xs font-bold truncate">
                      {task.title}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {taskResources.slice(0, 2).map((res) => (
                      <ResourceChip
                        key={res.id}
                        kind={res.kind}
                        compact
                        title={res.title}
                      />
                    ))}

                    {/* Controles rápidos para mover día */}
                    <button
                      type="button"
                      title="Mover un día atrás"
                      onClick={(e) => {
                        e.stopPropagation();
                        moveTaskDay(task.id, task.dayIndex - 1);
                      }}
                      className="w-6 h-6 rounded-full bg-white/20 hover:bg-white/35 flex items-center justify-center cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Mover un día adelante"
                      onClick={(e) => {
                        e.stopPropagation();
                        moveTaskDay(task.id, task.dayIndex + 1);
                      }}
                      className="w-6 h-6 rounded-full bg-white/20 hover:bg-white/35 flex items-center justify-center cursor-pointer"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </motion.div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
