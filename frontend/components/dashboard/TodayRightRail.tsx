"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { CLIENT_PALETTES, TaskItem } from "@/lib/types";
import { AvatarStack } from "@/components/ui/AvatarStack";

const WEEKDAYS = ["LU", "MA", "MI", "JU", "VI", "SA", "DO"];
const MINI_DAYS = [
  { d: 30, muted: true },
  { d: 1 }, { d: 2 }, { d: 3 }, { d: 4 }, { d: 5 }, { d: 6 },
  { d: 7 }, { d: 8 }, { d: 9 }, { d: 10 }, { d: 11 }, { d: 12 }, { d: 13 },
  { d: 14 }, { d: 15 }, { d: 16 }, { d: 17 }, { d: 18 }, { d: 19 }, { d: 20 },
  { d: 21 }, { d: 22 }, { d: 23 }, { d: 24 }, { d: 25 }, { d: 26 }, { d: 27 },
];

/**
 * Panel derecho contextual del Dashboard (referencia Intelly):
 * Mini-calendario mensual con semanas + Timeline de hoy con línea de hora actual.
 */
export function TodayRightRail({ tasks: propTasks }: { tasks?: TaskItem[] }) {
  const { tasks: storeTasks, clients, members, setNewModalOpen } = useAppStore();
  const [selectedDay, setSelectedDay] = useState(11);

  const sourceTasks = propTasks ?? storeTasks;
  const todayTasks = sourceTasks
    .filter((t) => t.planDay === selectedDay)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  return (
    <aside className="rounded-[24px] bg-white border border-[#E6E2D8] p-4 space-y-5 shadow-[var(--shadow-card)]">
      {/* Mini-Calendario */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <button
            type="button"
            aria-label="Mes anterior"
            className="w-7 h-7 rounded-full hover:bg-[#F2EFE9] flex items-center justify-center text-[#5C5A55] cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="keep-light rounded-full bg-[#F6C8E4] px-3.5 py-1 text-xs font-bold text-[#141413]">
            Diciembre 2026
          </span>
          <button
            type="button"
            aria-label="Mes siguiente"
            className="w-7 h-7 rounded-full hover:bg-[#F2EFE9] flex items-center justify-center text-[#5C5A55] cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-8 gap-1 text-center text-[10px] font-bold text-[#9A968E] mb-1.5">
          {WEEKDAYS.map((w) => (
            <span key={w}>{w}</span>
          ))}
          <span className="opacity-50">SEM</span>
        </div>

        <div className="space-y-1">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="grid grid-cols-8 gap-1 items-center text-center">
              {MINI_DAYS.slice(row * 7, row * 7 + 7).map((item, idx) => {
                const active = !item.muted && item.d === selectedDay;
                return (
                  <button
                    key={`${row}-${idx}`}
                    type="button"
                    onClick={() => !item.muted && setSelectedDay(item.d)}
                    className={`h-7 w-7 mx-auto rounded-full text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                      item.muted
                        ? "text-[#CFC9BC] cursor-default"
                        : active
                        ? "bg-[#EC4899] text-white font-bold shadow-xs"
                        : "text-[#141413] hover:bg-[#F2EFE9]"
                    }`}
                  >
                    {item.d}
                  </button>
                );
              })}
              <span className="text-[10px] font-semibold text-[#9A968E] tabular-nums">
                W{49 + row}
              </span>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setNewModalOpen(true)}
          className="mt-3 w-full rounded-full bg-[#141413] text-[#FAF8F3] py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#2A2A28] transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Añadir evento</span>
        </button>
      </div>

      {/* Timeline de Hoy */}
      <div className="pt-3 border-t border-[#E6E2D8]">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-bold text-[#141413]">
              Dic {selectedDay}
            </h3>
            <p className="text-[11px] text-[#5C5A55]">Timeline de hoy</p>
          </div>
          <Link
            href="/planner"
            className="rounded-full bg-[#141413] text-white px-3 py-1 text-[11px] font-semibold"
          >
            Semana
          </Link>
        </div>

        <div className="relative space-y-2.5">
          {/* Línea de hora actual con pulso minimalista persistente */}
          <div className="flex items-center gap-2 my-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F6C8E4] px-2.5 py-0.5 text-[10px] font-bold text-[#141413] tabular-nums">
              <span className="w-1.5 h-1.5 rounded-full bg-[#EC4899] animate-pulse" />
              09:42
            </span>
            <div className="flex-1 border-t border-dashed border-[#EC4899]" />
          </div>

          {todayTasks.length === 0 ? (
            <p className="text-xs text-[#9A968E] py-4 text-center">
              Sin tareas programadas para el Dic {selectedDay}.
            </p>
          ) : (
            todayTasks.map((task) => {
            const client = clients.find((c) => c.id === task.clientId);
            const palette = client
              ? CLIENT_PALETTES[client.palette]
              : CLIENT_PALETTES.amber;
            const taskMembers = members.filter((m) =>
              task.assigneeIds.includes(m.id)
            );

            return (
              <div
                key={task.id}
                className="flex items-start gap-2.5"
              >
                <span className="w-10 text-[11px] font-semibold text-[#9A968E] tabular-nums pt-2 shrink-0">
                  {task.startTime}
                </span>
                <div
                  className="pastel-surface flex-1 rounded-2xl p-3 border border-black/5"
                  style={{ backgroundColor: palette.bg }}
                >
                  <p className="text-xs font-bold text-[#141413] leading-snug">
                    {task.title}
                  </p>
                  <p className="text-[11px] text-[#4A4742] mt-0.5">
                    {client?.name} · {task.startTime} - {task.endTime}
                  </p>
                  <div className="mt-2 flex items-center justify-between">
                    <AvatarStack members={taskMembers} max={3} size="sm" />
                    <span className="text-[10px] font-bold text-[#141413]/70">
                      {task.category}
                    </span>
                  </div>
                </div>
              </div>
            );
          })
          )}
        </div>
      </div>
    </aside>
  );
}
