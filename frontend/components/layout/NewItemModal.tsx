"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { ACTIVE_FLAVOR } from "@/lib/flavors";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import {
  CONTENT_TYPES,
  ContentType,
  TASK_STATUS_META,
  TaskPriority,
  TaskStatus,
} from "@/lib/types";

const DAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

export function NewItemModal() {
  const { isNewModalOpen, setNewModalOpen, clients, members, currentUser, addTask } =
    useAppStore();
  const [title, setTitle] = useState("");
  const [clientId, setClientId] = useState(clients[0]?.id ?? "c1");
  const [category, setCategory] = useState(ACTIVE_FLAVOR.services[0]);
  const [contentType, setContentType] = useState<ContentType>("Diseño");
  const [status, setStatus] = useState<TaskStatus>("a_planificar");
  const [priority, setPriority] = useState<TaskPriority>("alta");
  const [assigneeIds, setAssigneeIds] = useState<string[]>(() =>
    currentUser?.id ? [currentUser.id] : []
  );
  const [dayIndex, setDayIndex] = useState(3);
  const [startTime, setStartTime] = useState("10:00");
  const [endTime, setEndTime] = useState("11:30");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const chosen = new Set(assigneeIds);
    if (currentUser?.id) chosen.add(currentUser.id);
    addTask({
      clientId,
      title: title.trim(),
      description: "",
      status,
      priority,
      category,
      contentType,
      platforms: ["IG"],
      notes: "",
      internalNotes: "",
      planYear: 2026,
      planMonth: 11,
      planDay: 11,
      dayIndex,
      durationDays: 1,
      startTime,
      endTime,
      dueDate: "2026-12-11",
      assigneeIds: [...chosen],
      tags: [contentType],
      subtasks: [],
    });
    setTitle("");
    setNewModalOpen(false);
  };

  return (
    <AnimatePresence>
      {isNewModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[80] bg-black/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3 sm:p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
          onClick={() => setNewModalOpen(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={MOTION_SPRINGS.gentle}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[min(92dvh,100%)] overflow-y-auto rounded-[24px] bg-[#FAF8F3] border border-[#E6E2D8] p-5 sm:p-6 shadow-[var(--shadow-float)]"
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-editorial text-xl font-bold text-[#141413]">
                Programar nueva tarea
              </h2>
              <button
                type="button"
                onClick={() => setNewModalOpen(false)}
                className="min-w-10 min-h-10 w-10 h-10 rounded-full bg-white border border-[#E6E2D8] flex items-center justify-center text-[#5C5A55] hover:text-[#141413] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#5C5A55] mb-1">
                  Título de la tarea o publicación
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej. Flyer promo fin de semana / Deploy landing"
                  className="w-full rounded-xl bg-white border border-[#E6E2D8] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#5C5A55] mb-1">
                    Cliente
                  </label>
                  <select
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    className="w-full rounded-xl bg-white border border-[#E6E2D8] px-3 py-2 text-sm focus:outline-none focus:border-[#141413]"
                  >
                    {clients.filter((c) => !c.archivedAt).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5C5A55] mb-1">
                    Servicio ({ACTIVE_FLAVOR.agencyName})
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl bg-white border border-[#E6E2D8] px-3 py-2 text-sm focus:outline-none focus:border-[#141413]"
                  >
                    {ACTIVE_FLAVOR.services.map((srv) => (
                      <option key={srv} value={srv}>
                        {srv}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#5C5A55] mb-1">
                    Asignar a
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {members.map((member) => {
                      const checked = assigneeIds.includes(member.id) || member.id === currentUser?.id;
                      return (
                        <label key={member.id} className="inline-flex items-center gap-1 rounded-full bg-white border border-[#E6E2D8] px-2 py-1 text-[11px] font-semibold">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={member.id === currentUser?.id}
                            onChange={() =>
                              setAssigneeIds((current) =>
                                current.includes(member.id)
                                  ? current.filter((id) => id !== member.id)
                                  : [...current, member.id]
                              )
                            }
                          />
                          {member.name}
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5C5A55] mb-1">
                    Estado inicial
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as TaskStatus)}
                    className="w-full rounded-xl bg-white border border-[#E6E2D8] px-3 py-2 text-sm focus:outline-none focus:border-[#141413]"
                  >
                    {(Object.keys(TASK_STATUS_META) as TaskStatus[])
                      .filter((st) => st !== "finalizada")
                      .map((st) => (
                      <option key={st} value={st}>
                        {TASK_STATUS_META[st].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#5C5A55] mb-1">
                    Día
                  </label>
                  <select
                    value={dayIndex}
                    onChange={(e) => setDayIndex(Number(e.target.value))}
                    className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-sm focus:outline-none focus:border-[#141413]"
                  >
                    {DAYS.map((d, idx) => (
                      <option key={d} value={idx}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5C5A55] mb-1">
                    Inicio
                  </label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-sm tabular-nums focus:outline-none focus:border-[#141413]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5C5A55] mb-1">
                    Fin
                  </label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-sm tabular-nums focus:outline-none focus:border-[#141413]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#5C5A55] mb-1">
                    Tipo de contenido
                  </label>
                  <select
                    value={contentType}
                    onChange={(e) => setContentType(e.target.value as ContentType)}
                    className="w-full rounded-xl bg-white border border-[#E6E2D8] px-3 py-2 text-sm focus:outline-none focus:border-[#141413]"
                  >
                    {CONTENT_TYPES.map((ct) => (
                      <option key={ct} value={ct}>
                        {ct}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5C5A55] mb-1">
                    Prioridad
                  </label>
                  <div className="flex gap-1.5">
                    {(["alta", "media", "normal"] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPriority(p)}
                        className={`flex-1 rounded-lg py-2 text-xs font-semibold capitalize border cursor-pointer transition-colors ${
                          priority === p
                            ? "bg-[#141413] text-white border-[#141413]"
                            : "bg-white text-[#5C5A55] border-[#E6E2D8]"
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNewModalOpen(false)}
                  className="rounded-full px-4 py-2 text-xs font-semibold text-[#5C5A55] hover:bg-[#F2EFE9] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-full px-5 py-2 text-xs font-semibold bg-[#141413] text-white hover:bg-[#2A2A28] cursor-pointer"
                >
                  Guardar y notificar
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
