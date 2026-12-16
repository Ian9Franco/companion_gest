"use client";
import { productionLabel, publishing, type PublicationState } from "@/lib/taskWorkflow";

import { DriveLinks } from "@/components/team/DriveLinks";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import {
  CONTENT_TYPES,
  ContentType,
  TASK_STATUS_META,
  TaskPriority,
  TaskStatus,
} from "@/lib/types";

const MONTH_NAMES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

function formatDateInput(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function NewItemModal() {
  const {
    isNewModalOpen,
    newModalInitialDate,
    setNewModalOpen,
    clients,
    members,
    currentUser,
    activeFlavor,
    addTask,
  } = useAppStore();
  const activeClients = clients.filter((c) => !c.archivedAt);
  const [driveRefs,setDriveRefs] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [itemType, setItemType] = useState<"task" | "publication">("task");
  const [clientId, setClientId] = useState<string>("__internal__");
  const [category, setCategory] = useState("");
  const [contentType, setContentType] = useState<ContentType>("Diseño");
  const [publication, setPublication] = useState<PublicationState>("pendiente");
  const [status, setStatus] = useState<TaskStatus>("a_planificar");
  const [priority, setPriority] = useState<TaskPriority>("media");
  const [progress, setProgress] = useState(0);
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [dateStr, setDateStr] = useState("2026-12-13");
  const [startTime, setStartTime] = useState("10:00");
  const [endTime, setEndTime] = useState("11:30");

  useEffect(() => {
    if (!isNewModalOpen) return;
    setPublication("pendiente");
    setDriveRefs([]);
    setAssigneeIds([]);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const timer = window.setTimeout(() => {
      if (newModalInitialDate) {
        setDateStr(
          formatDateInput(
            newModalInitialDate.year,
            newModalInitialDate.month,
            newModalInitialDate.day
          )
        );
      } else {
        const now = new Date();
        setDateStr(formatDateInput(now.getFullYear(), now.getMonth(), now.getDate()));
      }
    }, 0);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) setNewModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isNewModalOpen, newModalInitialDate, setNewModalOpen]);

  const effectiveClientId =
    clientId === "__internal__"
      ? ""
      : activeClients.some((c) => c.id === clientId)
        ? clientId
        : (activeClients[0]?.id ?? "");
  const effectiveCategory = activeFlavor.services.includes(category)
    ? category
    : (activeFlavor.services[0] ?? "Redes");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (!activeFlavor.features.allowInternalTasks && !effectiveClientId) return;
    const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const now = new Date();
    const planYear = match ? Number(match[1]) : now.getFullYear();
    const planMonth = match ? Number(match[2]) - 1 : now.getMonth();
    const planDay = match ? Number(match[3]) : now.getDate();
    const jsDay = new Date(planYear, planMonth, planDay).getDay();
    const computedDayIndex = jsDay === 0 ? 6 : jsDay - 1;
    const dueDate = formatDateInput(planYear, planMonth, planDay);
    addTask({
      clientId: effectiveClientId,
      itemType,
      title: title.trim(),
      ...(driveRefs.length ? {driveRefs} : {}),
      description: "",
      status: itemType==="publication" && status==="planificada" ? "a_planificar" : status,
      ...(itemType==="publication"?{publicationStatus:publication}:{}),
      priority,
      category: effectiveCategory,
      contentType,
      platforms: itemType === "publication" && effectiveClientId ? ["IG"] : [],
      platformStatuses: itemType === "publication" && effectiveClientId ? { IG: publication==="publicada"?"publicado":publication==="programada"?"programado":"pendiente" } : {},
      pubCount: 0,
      disCount: 0,
      vidCount: 0,
      progress,
      notes: "",
      internalNotes: "",
      planYear,
      planMonth,
      planDay,
      dayIndex: computedDayIndex,
      durationDays: 1,
      startTime,
      endTime,
      dueDate,
      assigneeIds: [...assigneeIds],
      tags: [contentType],
      subtasks: [],
    });
    setTitle("");
    setProgress(0);
    setNewModalOpen(false);
  };

  const parsedDateBadge = (() => {
    const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    return `${Number(m[3])} de ${MONTH_NAMES[Number(m[2]) - 1]} ${m[1]}`;
  })();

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
              <div>
                <h2 className="font-editorial text-xl font-bold text-[#141413]">
                  Programar nueva tarea
                </h2>
                {parsedDateBadge && (
                  <p className="text-[11px] font-semibold text-[var(--ui-accent-ink)] mt-0.5">
                    Fecha elegida: {parsedDateBadge}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setNewModalOpen(false)}
                className="min-w-10 min-h-10 w-10 h-10 rounded-full bg-white border border-[#E6E2D8] flex items-center justify-center text-[#5C5A55] hover:text-[#141413] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {/* Selector Tarea operativa vs Publicación (Planificador) */}
              <div className="space-y-1">
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-white border border-[#E6E2D8] p-1">
                  <button
                    type="button"
                    onClick={() => setItemType("task")}
                    className={`rounded-lg py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                      itemType === "task"
                        ? "bg-[#141413] text-white"
                        : "text-[#5C5A55] hover:text-[#141413]"
                    }`}
                  >
                    Tarea operativa
                  </button>
                  <button
                    type="button"
                    onClick={() => setItemType("publication")}
                    className={`rounded-lg py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                      itemType === "publication"
                        ? "bg-[#141413] text-white"
                        : "text-[#5C5A55] hover:text-[#141413]"
                    }`}
                  >
                    Publicación (Planificador)
                  </button>
                </div>
                <p className="text-[10.5px] text-[#5C5A55] px-1">
                  {itemType === "task"
                    ? "Solo aparece en Dashboard y Tareas (no entra en el Planificador ni en el PDF del cliente)."
                    : "Se suma al Planificador mensual, al PDF del cliente y a Comisiones (inicia con P/D/V en 0)."}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#5C5A55] mb-1">
                  {itemType === "task" ? "Título de la tarea" : "Título de la publicación"}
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

              <DriveLinks value={driveRefs} onChange={setDriveRefs} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#5C5A55] mb-1">
                    Cliente
                  </label>
                  <select
                    value={effectiveClientId || "__internal__"}
                    onChange={(e) => setClientId(e.target.value)}
                    className="w-full rounded-xl bg-white border border-[#E6E2D8] px-3 py-2 text-sm focus:outline-none focus:border-[#141413]"
                  >
                    {activeFlavor.features.allowInternalTasks && (
                      <option value="__internal__">Sin cliente (Interna / Personal)</option>
                    )}
                    {activeClients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5C5A55] mb-1">
                    Servicio ({activeFlavor.agencyName})
                  </label>
                  <select
                    value={effectiveCategory}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl bg-white border border-[#E6E2D8] px-3 py-2 text-sm focus:outline-none focus:border-[#141413]"
                  >
                    {activeFlavor.services.map((srv) => (
                      <option key={srv} value={srv}>
                        {srv}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-semibold text-[#5C5A55]">
                      Asignar a
                    </label>
                    {currentUser && (
                      <button
                        type="button"
                        onClick={() =>
                          setAssigneeIds((current) =>
                            current.includes(currentUser.id)
                              ? current.filter((id) => id !== currentUser.id)
                              : [...current, currentUser.id]
                          )
                        }
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold border cursor-pointer transition-colors ${
                          assigneeIds.includes(currentUser.id)
                            ? "bg-[#141413] text-white border-[#141413]"
                            : "bg-white text-[#5C5A55] border-[#E6E2D8] hover:border-[#141413]"
                        }`}
                      >
                        Asignarme
                      </button>
                    )}
                  </div>
                  <p className="text-[10px] text-[#9A968E] mb-1.5">
                    Si no elegís a nadie, la tarea queda sin responsable y podés usar Tomar después.
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {members.map((member) => {
                      const checked = assigneeIds.includes(member.id);
                      return (
                        <label key={member.id} className="inline-flex items-center gap-1 rounded-full bg-white border border-[#E6E2D8] px-2 py-1 text-[11px] font-semibold">
                          <input
                            type="checkbox"
                            checked={checked}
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
                    {itemType==="publication"?"Producción":"Estado inicial"}
                  </label>
                  <select
                    value={itemType==="publication" && status==="planificada"?"a_planificar":status}
                    onChange={(e) => setStatus(e.target.value as TaskStatus)}
                    className="w-full rounded-xl bg-white border border-[#E6E2D8] px-3 py-2 text-sm focus:outline-none focus:border-[#141413]"
                  >
                    {(Object.keys(TASK_STATUS_META) as TaskStatus[])
                      .filter((st) => st !== "finalizada" && (itemType!=="publication" || st!=="planificada"))
                      .map((st) => (
                      <option key={st} value={st}>
                        {itemType==="publication"?productionLabel(st):TASK_STATUS_META[st].label}
                      </option>
                    ))}
                  </select>
                </div>
                {itemType==="publication" && <label className="block text-xs font-semibold">
                  Publicación
                  <select className="ui-field mt-1 w-full rounded-xl px-3 py-2" value={publication}
                    onChange={e=>setPublication(e.target.value as PublicationState)}>
                    {Object.entries(publishing).filter(([id])=>id!=="parcial").map(([id,meta])=>
                      <option key={id} value={id}>{meta.label}</option>)}
                  </select>
                </label>}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#5C5A55] mb-1">
                    Fecha
                  </label>
                  <input
                    type="date"
                    required
                    value={dateStr}
                    onChange={(e) => setDateStr(e.target.value)}
                    className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-sm tabular-nums focus:outline-none focus:border-[#141413]"
                  />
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
                    {(["alta", "media", "baja"] as const).map((p) => (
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

              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-[#5C5A55] mb-1">
                  <span>Avance inicial</span>
                  <span className="font-mono tabular-nums">{progress}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={10}
                  value={progress}
                  onChange={(e) => setProgress(Number(e.target.value))}
                  className="w-full accent-[#141413]"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNewModalOpen(false)}
                  className="rounded-full px-4 py-2 text-xs font-semibold text-[#5C5A55] hover:bg-[var(--ui-hover)] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!activeFlavor.features.allowInternalTasks && !effectiveClientId}
                  className="rounded-full px-5 py-2 text-xs font-semibold bg-[#141413] text-white hover:bg-[#2A2A28] cursor-pointer disabled:opacity-40"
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
