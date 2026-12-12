"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Printer, X } from "lucide-react";
import { ACTIVE_FLAVOR } from "@/lib/flavors";
import { Client, PUBLISH_PLATFORMS, TASK_STATUS_META, TaskItem } from "@/lib/types";
import { MOTION_SPRINGS } from "@/lib/motion/presets";

interface MonthlyReportModalProps {
  open: boolean;
  onClose: () => void;
  client?: Client;
  monthLabel: string;
  year: number;
  tasks: TaskItem[];
}

/**
 * Generador de Informe Mensual listo para exportar/imprimir como PDF
 * para enviar al cliente al cierre de mes (conteo por tipo de contenido y plataforma).
 */
export function MonthlyReportModal({
  open,
  onClose,
  client,
  monthLabel,
  year,
  tasks,
}: MonthlyReportModalProps) {
  if (!open || !client) return null;

  const activeTasks = tasks.filter((t) => t.status !== "descartada");
  const videosCount = activeTasks.filter((t) => t.contentType === "Video").length;
  const designCount = activeTasks.filter(
    (t) =>
      t.contentType === "Flyer" ||
      t.contentType === "Diseño" ||
      t.contentType === "Carrusel"
  ).length;
  const mailWebCount = activeTasks.filter(
    (t) => t.contentType === "Mailing" || t.contentType === "Web"
  ).length;
  const completedCount = activeTasks.filter(
    (t) => t.status === "completada"
  ).length;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4 print:p-0 print:bg-white print:static"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          transition={MOTION_SPRINGS.gentle}
          onClick={(e) => e.stopPropagation()}
          id="monthly-pdf-report"
          className="keep-light w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white text-[#141413] border border-[#E6E2D8] p-6 md:p-8 shadow-[var(--shadow-float)] print:shadow-none print:border-0 print:max-h-none"
        >
          {/* Barra superior (oculta al imprimir) */}
          <div className="flex items-center justify-between pb-4 mb-5 border-b border-[#E6E2D8] print:hidden">
            <span className="text-xs font-bold uppercase tracking-wider text-[#5C5A55]">
              Vista previa de Informe Mensual PDF
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#141413] text-white px-4 py-2 text-xs font-bold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Guardar / Imprimir PDF</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-xl border border-[#E6E2D8] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Cuerpo del informe */}
          <div className="space-y-6">
            <div className="flex items-start justify-between gap-4 border-b border-[#E6E2D8] pb-4">
              <div className="flex items-center gap-3">
                <img
                  src={ACTIVE_FLAVOR.logoLightBg}
                  alt={ACTIVE_FLAVOR.agencyName}
                  className="h-11 w-auto rounded-lg object-contain"
                />
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-widest text-[#9A968E]">
                    {ACTIVE_FLAVOR.agencyName} · Informe Mensual de Entregables
                  </p>
                  <h2 className="font-editorial text-2xl font-bold mt-0.5">
                    {client.name}
                  </h2>
                  <p className="text-xs text-[#5C5A55]">
                    Período: {monthLabel} {year} · {client.industryCategory}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs font-bold">
                  {completedCount}/{activeTasks.length} completadas
                </p>
                <p className="text-[11px] text-[#5C5A55]">
                  {client.dossier.marketingBudget || "Plan mensual activo"}
                </p>
              </div>
            </div>

            {/* Resumen por Tipo de Contenido */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl bg-[#FCE694]/50 p-3">
                <p className="text-[10px] font-bold uppercase text-[#452E04]">
                  Videos / Reels
                </p>
                <p className="text-2xl font-extrabold tabular-nums mt-0.5">
                  {videosCount}
                </p>
              </div>
              <div className="rounded-xl bg-[#F6C8E4]/50 p-3">
                <p className="text-[10px] font-bold uppercase text-[#4A1533]">
                  Diseños / Flyers
                </p>
                <p className="text-2xl font-extrabold tabular-nums mt-0.5">
                  {designCount}
                </p>
              </div>
              <div className="rounded-xl bg-[#C3D7F7]/50 p-3">
                <p className="text-[10px] font-bold uppercase text-[#102A54]">
                  Web / Mailing
                </p>
                <p className="text-2xl font-extrabold tabular-nums mt-0.5">
                  {mailWebCount}
                </p>
              </div>
              <div className="rounded-xl bg-[#B3C48A]/50 p-3">
                <p className="text-[10px] font-bold uppercase text-[#1B2E0D]">
                  Total Entregas
                </p>
                <p className="text-2xl font-extrabold tabular-nums mt-0.5">
                  {activeTasks.length}
                </p>
              </div>
            </div>

            {/* Desglose por plataforma */}
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#5C5A55] mb-2">
                Distribución por Plataforma
              </h3>
              <div className="flex flex-wrap gap-2">
                {PUBLISH_PLATFORMS.map((pl) => {
                  const count = activeTasks.filter((t) =>
                    t.platforms.includes(pl.id)
                  ).length;
                  if (count === 0) return null;
                  return (
                    <span
                      key={pl.id}
                      className="rounded-lg border border-[#E6E2D8] px-3 py-1 text-xs font-bold tabular-nums"
                    >
                      {pl.label}: {count}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Detalle de piezas */}
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E6E2D8] text-[10px] uppercase text-[#5C5A55]">
                  <th className="py-2">Día</th>
                  <th className="py-2">Pieza / Tarea</th>
                  <th className="py-2">Tipo</th>
                  <th className="py-2">Canales</th>
                  <th className="py-2">Estado</th>
                  <th className="py-2">Notas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E2D8]">
                {activeTasks
                  .sort((a, b) => a.planDay - b.planDay)
                  .map((t) => (
                    <tr key={t.id}>
                      <td className="py-2 font-mono tabular-nums">
                        {String(t.planDay).padStart(2, "0")}/
                        {String(t.planMonth + 1).padStart(2, "0")}
                      </td>
                      <td className="py-2 font-bold">{t.title}</td>
                      <td className="py-2">{t.contentType}</td>
                      <td className="py-2">{t.platforms.join(", ") || "—"}</td>
                      <td className="py-2 font-semibold">
                        {TASK_STATUS_META[t.status].label}
                      </td>
                      <td className="py-2 text-[#5C5A55]">{t.notes || "—"}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
