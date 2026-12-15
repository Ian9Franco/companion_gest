"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Printer, X } from "lucide-react";
import { useAppStore } from "@/lib/store";
import {
  Client,
  PUBLISH_PLATFORMS,
  TASK_STATUS_META,
  TaskItem,
  formatServiceFrequency,
} from "@/lib/types";
import { filterTasksForMonthlyPdf } from "@/lib/monthlyReport";
import {
  buildContentTypeReportKpis,
  contentTypeClientLabel,
} from "@/lib/contentTypes";
import { clientMarketingBudgetLine } from "@/lib/clientReportDossier";
import { ClientDossierReportSection } from "./ClientDossierReportSection";

function formatPlatformsForClient(platformIds: string[]): string {
  if (platformIds.length === 0) return "—";
  return platformIds
    .map((id) => PUBLISH_PLATFORMS.find((p) => p.id === id)?.label ?? id)
    .join(", ");
}

const REPORT_MONTHS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];
import { MOTION_SPRINGS } from "@/lib/motion/presets";

interface MonthlyReportModalProps {
  open: boolean;
  onClose: () => void;
  initialClientId: string; // client.id o "all"
  clients: Client[];
  monthLabel: string;
  year: number;
  allMonthTasks: TaskItem[];
}

interface ReportTheme {
  headerBg: string;
  headerFg: string;
  headerMuted: string;
  accentBg: string;
  accentFg: string;
  border: string;
  kpiCards: [
    { bg: string; fg: string },
    { bg: string; fg: string },
    { bg: string; fg: string },
    { bg: string; fg: string },
  ];
}

function getFlavorReportTheme(flavorId: string): ReportTheme {
  if (flavorId === "fanger") {
    return {
      headerBg: "#0D0D0F",
      headerFg: "#FFFFFF",
      headerMuted: "#A1A1AA",
      accentBg: "#FACC15",
      accentFg: "#0D0D0F",
      border: "#E4E4E2",
      kpiCards: [
        { bg: "#F4F4F5", fg: "#0D0D0F" },
        { bg: "#FEF9C3", fg: "#422006" },
        { bg: "#F4F4F5", fg: "#0D0D0F" },
        { bg: "#0D0D0F", fg: "#FACC15" },
      ],
    };
  }
  if (flavorId === "palo-alto") {
    return {
      headerBg: "#4A1426",
      headerFg: "#EFE8D2",
      headerMuted: "#D9A7A8",
      accentBg: "#A09C3E",
      accentFg: "#FFFFFF",
      border: "#DFD5BC",
      kpiCards: [
        { bg: "#F6F1E2", fg: "#4A1426" },
        { bg: "#F6E2E4", fg: "#4A1426" },
        { bg: "#ECECD0", fg: "#3F3D13" },
        { bg: "#4A1426", fg: "#EFE8D2" },
      ],
    };
  }
  return {
    headerBg: "#141413",
    headerFg: "#FAF8F3",
    headerMuted: "#B4B0A8",
    accentBg: "#FCE694",
    accentFg: "#452E04",
    border: "#E6E2D8",
    kpiCards: [
      { bg: "#FCE694", fg: "#452E04" },
      { bg: "#F6C8E4", fg: "#4A1533" },
      { bg: "#C3D7F7", fg: "#102A54" },
      { bg: "#B3C48A", fg: "#1B2E0D" },
    ],
  };
}

/**
 * Generador de Informe Mensual PDF con identidad visual, logo y tipografía
 * del flavor activo (Palo Alto / Fanger Design) filtrado por el cliente seleccionado.
 */
export function MonthlyReportModal({
  open,
  onClose,
  initialClientId,
  clients,
  monthLabel,
  year,
  allMonthTasks,
}: MonthlyReportModalProps) {
  const { activeFlavor } = useAppStore();
  const [selectedClientId, setSelectedClientId] = useState(initialClientId);

  // Sincroniza el cliente preseleccionado cada vez que se abre desde el Planificador
  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => setSelectedClientId(initialClientId), 0);
    return () => window.clearTimeout(t);
  }, [open, initialClientId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const onBeforePrint = () => document.body.classList.add("printing-report");
    const onAfterPrint = () => document.body.classList.remove("printing-report");
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeprint", onBeforePrint);
    window.addEventListener("afterprint", onAfterPrint);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeprint", onBeforePrint);
      window.removeEventListener("afterprint", onAfterPrint);
      document.body.classList.remove("printing-report");
    };
  }, [open, onClose]);

  const activeClient = useMemo(
    () =>
      selectedClientId === "all"
        ? undefined
        : clients.find((c) => c.id === selectedClientId),
    [selectedClientId, clients]
  );

  const reportSubject = activeClient ? activeClient.name : "Resumen Global de Agencia";

  // Sugiere el nombre de archivo "Cliente - Período - Agencia" mientras el modal está abierto
  // (Chrome "Guardar como PDF" y Ctrl+P toman `document.title` automáticamente).
  const suggestedFilename = useMemo(() => {
    const clean = (value: string) =>
      value.replace(/[\\/:*?"<>|]+/g, "").replace(/\s+/g, " ").trim();
    return `${clean(reportSubject)} - ${clean(monthLabel)} ${year} - ${clean(activeFlavor.agencyName)}`;
  }, [reportSubject, monthLabel, year, activeFlavor.agencyName]);

  useEffect(() => {
    if (!open) return;
    const prevTitle = document.title;
    document.title = suggestedFilename;
    return () => {
      document.title = prevTitle;
    };
  }, [open, suggestedFilename]);

  const reportMonthIndex = REPORT_MONTHS.indexOf(monthLabel);

  const scopedTasks = useMemo(() => {
    return allMonthTasks
      .filter((t) => {
        if (t.status === "descartada") return false;
        // Las tareas operativas y las notas internas (instructivos/fixes) nunca se incluyen en el PDF del cliente
        if (t.itemType === "task" || t.tags?.includes("nota_interna")) return false;
        if (reportMonthIndex >= 0 && (t.planMonth !== reportMonthIndex || t.planYear !== year)) {
          return false;
        }
        if (activeClient) return t.clientId === activeClient.id;
        return true;
      })
      .sort((a, b) => a.planDay - b.planDay);
  }, [allMonthTasks, activeClient, reportMonthIndex, year]);

  /** Completadas y planificadas (sin borradores ni en curso). */
  const reportTasks = useMemo(
    () => filterTasksForMonthlyPdf(scopedTasks),
    [scopedTasks]
  );

  const contentTypeKpis = useMemo(
    () => buildContentTypeReportKpis(reportTasks),
    [reportTasks]
  );

  const activeClientServices = useMemo(() => {
    if (activeClient) {
      return (activeClient.dossier.services ?? [])
        .filter((s) => s.active)
        .map((s) => ({ clientName: activeClient.name, service: s }));
    }
    return clients.flatMap((c) =>
      (c.dossier.services ?? [])
        .filter((s) => s.active)
        .map((s) => ({ clientName: c.name, service: s }))
    );
  }, [activeClient, clients]);

  if (!open) return null;

  const theme = getFlavorReportTheme(activeFlavor.id);

  const completedCount = reportTasks.filter((t) => t.status === "completada").length;
  const plannedCount = reportTasks.filter((t) => t.status === "planificada").length;

  const handlePrintPdf = () => {
    document.title = suggestedFilename;
    document.body.classList.add("printing-report");

    const cleanup = () => {
      document.body.classList.remove("printing-report");
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    // Esperar a que las fuentes estén listas y el portal haya aplicado la clase antes de abrir el diálogo de impresión
    const runPrint = () => {
      window.requestAnimationFrame(() => {
        window.setTimeout(() => window.print(), 60);
      });
    };
    if (document.fonts?.ready) {
      void document.fonts.ready.then(runPrint);
    } else {
      runPrint();
    }
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <div id="monthly-pdf-portal">
      <AnimatePresence>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="pdf-modal-backdrop fixed inset-0 z-[90] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={MOTION_SPRINGS.gentle}
            onClick={(e) => e.stopPropagation()}
            className="pdf-modal-shell keep-light w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-[24px] bg-white text-[#141413] border border-[#E6E2D8] shadow-[var(--shadow-float)]"
            style={{ fontFamily: "var(--font-ui), 'DM Sans', system-ui, sans-serif" }}
          >
          {/* Barra superior de control (oculta al imprimir PDF) */}
          <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 bg-white/95 backdrop-blur-xs px-5 py-3.5 border-b border-[#E6E2D8] print:hidden">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#5C5A55]">
                Informe Mensual PDF
              </span>
              <select
                value={selectedClientId}
                onChange={(e) => setSelectedClientId(e.target.value)}
                aria-label="Seleccionar cliente del informe"
                className="rounded-xl border border-[#E6E2D8] bg-[#FAF8F3] px-3 py-1.5 text-xs font-bold text-[#141413] focus:outline-none focus:border-[#141413] cursor-pointer"
              >
                <option value="all">Todos los clientes (resumen global)</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrintPdf}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer transition-opacity hover:opacity-90"
                style={{ backgroundColor: theme.headerBg, color: theme.headerFg }}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Guardar / Imprimir PDF</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar informe"
                className="w-8 h-8 rounded-xl border border-[#E6E2D8] flex items-center justify-center text-[#141413] hover:bg-[#FAF8F3] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Documento imprimible con identidad y tipografía de Companion + Flavor */}
          <div id="monthly-pdf-report" className="keep-light p-6 sm:p-8 print:p-0 space-y-6 print:space-y-4 bg-white text-[#141413]">
            {/* Encabezado de marca del flavor elegido */}
            <div
              className="pdf-keep-together rounded-2xl p-5 sm:p-6 print:p-5 flex flex-wrap items-center justify-between gap-4"
              style={{ backgroundColor: theme.headerBg, color: theme.headerFg }}
            >
              <div className="flex items-center gap-4 min-w-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activeFlavor.logoDarkBg}
                  alt={activeFlavor.agencyName}
                  className="h-12 w-12 rounded-xl object-cover bg-white/10 shrink-0"
                />
                <div className="min-w-0">
                  <p
                    className="text-[10px] font-bold uppercase tracking-[0.18em]"
                    style={{ color: theme.headerMuted }}
                  >
                    {activeFlavor.agencyName} · Informe Mensual de Entregables
                  </p>
                  <h2 className="font-editorial text-2xl sm:text-3xl font-bold mt-0.5 leading-tight truncate">
                    {reportSubject}
                  </h2>
                  <p className="text-xs mt-0.5" style={{ color: theme.headerMuted }}>
                    Período: {monthLabel} {year}
                    {activeClient ? ` · ${activeClient.industryCategory}` : ` · ${clients.length} cuentas activas`}
                  </p>
                </div>
              </div>

              <div className="text-right shrink-0">
                <span
                  className="inline-block rounded-full px-3 py-1 text-xs font-extrabold tabular-nums"
                  style={{ backgroundColor: theme.accentBg, color: theme.accentFg }}
                >
                  {reportTasks.length} en informe · {completedCount} completada
                  {completedCount === 1 ? "" : "s"} · {plannedCount} planificada
                  {plannedCount === 1 ? "" : "s"}
                </span>
                {activeClient && (
                  <p
                    className="mt-2 max-w-[14rem] text-[10px] font-semibold leading-snug text-right"
                    style={{ color: theme.headerMuted }}
                  >
                    Pauta: {clientMarketingBudgetLine(activeClient.dossier)}
                  </p>
                )}
              </div>
            </div>

            <p className="text-[11px] text-[#5C5A55] -mt-2">
              Incluye entregables <strong className="text-[#141413]">Completada</strong> y{" "}
              <strong className="text-[#141413]">Planificada</strong>. No se listan borradores,
              en curso ni descartadas.
            </p>

            {activeClient && (
              <ClientDossierReportSection
                client={activeClient}
                agencyName={activeFlavor.agencyName}
                monthLabel={monthLabel}
                year={year}
                theme={theme}
              />
            )}

            {/* KPIs por tipo de pieza (nombres para el cliente) */}
            <div className="pdf-keep-together">
              <h3 className="font-editorial text-xs font-extrabold uppercase tracking-wider text-[#5C5A55] mb-2">
                Entregables por tipo
              </h3>
              {contentTypeKpis.length === 0 ? (
                <p className="text-xs text-[#9A968E]">
                  No hay piezas completadas ni planificadas en este período.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 print:grid-cols-4 gap-3">
                  {contentTypeKpis.map((kpi, idx) => (
                    <div
                      key={kpi.label}
                      className="rounded-2xl p-4 border"
                      style={{
                        backgroundColor: theme.kpiCards[idx % theme.kpiCards.length].bg,
                        color: theme.kpiCards[idx % theme.kpiCards.length].fg,
                        borderColor: theme.border,
                      }}
                    >
                      <p className="text-[10px] font-extrabold uppercase tracking-wider opacity-90 leading-snug">
                        {kpi.label}
                      </p>
                      <p className="font-editorial text-3xl font-extrabold tabular-nums mt-1">
                        {kpi.count}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Servicios (solo resumen global multi-cliente) */}
            {!activeClient && activeClientServices.length > 0 && (
              <div className="pdf-keep-together">
                <h3 className="font-editorial text-xs font-extrabold uppercase tracking-wider text-[#5C5A55] mb-2">
                  Servicios Contratados y Frecuencia ({activeClientServices.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-2.5">
                  {activeClientServices.map(({ clientName, service }) => (
                    <div
                      key={`${clientName}-${service.id}`}
                      className="rounded-xl border p-3 space-y-1"
                      style={{ borderColor: theme.border, backgroundColor: "#FAF8F3" }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[#141413]">
                          {service.type}
                          {!activeClient ? ` · ${clientName}` : ""}
                        </span>
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold shrink-0"
                          style={{ backgroundColor: theme.accentBg, color: theme.accentFg }}
                        >
                          {formatServiceFrequency(service)}
                        </span>
                      </div>
                      {service.customLabel && (
                        <p className="text-[11px] font-semibold text-[#141413]">
                          {service.customLabel}
                        </p>
                      )}
                      {service.notes && (
                        <p className="text-[10.5px] text-[#5C5A55] leading-snug">
                          {service.notes}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Distribución por plataforma */}
            <div className="pdf-keep-together">
              <h3 className="font-editorial text-xs font-extrabold uppercase tracking-wider text-[#5C5A55] mb-2">
                Distribución por Plataforma
              </h3>
              <div className="flex flex-wrap gap-2">
                {PUBLISH_PLATFORMS.map((pl) => {
                  const count = reportTasks.filter((t) =>
                    t.platforms.includes(pl.id)
                  ).length;
                  if (count === 0) return null;
                  return (
                    <span
                      key={pl.id}
                      className="rounded-lg border px-3 py-1 text-xs font-bold tabular-nums"
                      style={{ borderColor: theme.border }}
                    >
                      {pl.label}: <span className="font-mono">{count}</span>
                    </span>
                  );
                })}
                {reportTasks.every((t) => t.platforms.length === 0) && (
                  <span className="text-xs text-[#9A968E]">
                    Sin plataformas de publicación registradas en este período.
                  </span>
                )}
              </div>
            </div>

            {/* Tabla detallada de piezas */}
            <div className="overflow-x-auto print:overflow-visible">
              <table className="w-full text-left border-collapse text-xs print:text-[11px]">
                <thead>
                  <tr
                    className="border-b-2 text-[10px] font-extrabold uppercase tracking-wider text-[#5C5A55]"
                    style={{ borderColor: theme.border }}
                  >
                    <th className="py-2.5 pr-3">Fecha</th>
                    {!activeClient && <th className="py-2.5 pr-3">Cliente</th>}
                    <th className="py-2.5 pr-3">Pieza / Entregable</th>
                    <th className="py-2.5 pr-3">Tipo</th>
                    <th className="py-2.5 pr-3">Canales</th>
                    <th className="py-2.5">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: theme.border }}>
                  {reportTasks.length === 0 ? (
                    <tr>
                      <td
                        colSpan={activeClient ? 5 : 6}
                        className="py-8 text-center text-xs text-[#9A968E]"
                      >
                        No hay entregables completados ni planificados para {reportSubject} en{" "}
                        {monthLabel} {year}.
                      </td>
                    </tr>
                  ) : (
                    reportTasks.map((t) => {
                      const st = TASK_STATUS_META[t.status];
                      const taskClient = clients.find((c) => c.id === t.clientId);
                      return (
                        <tr key={t.id} className="break-inside-avoid">
                          <td className="py-2.5 pr-3 font-mono tabular-nums text-[#5C5A55] whitespace-nowrap align-top">
                            {String(t.planDay).padStart(2, "0")}/
                            {String(t.planMonth + 1).padStart(2, "0")}
                          </td>
                          {!activeClient && (
                            <td className="py-2.5 pr-3 font-semibold text-[#5C5A55] align-top break-words">
                              {taskClient?.name ?? "Interna"}
                            </td>
                          )}
                          <td className="py-2.5 pr-3 font-bold text-[#141413] align-top break-words">
                            {t.title}
                          </td>
                          <td className="py-2.5 pr-3 align-top break-words text-[#141413]">
                            {contentTypeClientLabel(t.contentType)}
                          </td>
                          <td className="py-2.5 pr-3 text-[11px] align-top break-words text-[#141413]">
                            {formatPlatformsForClient(t.platforms)}
                          </td>
                          <td className="py-2.5 whitespace-nowrap align-top">
                            <span
                              className="inline-block rounded-md px-2 py-0.5 text-[10px] font-bold"
                              style={{ backgroundColor: st.bg, color: st.fg }}
                            >
                              {st.label}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pie del informe */}
            <div
              className="pdf-keep-together pt-4 border-t flex items-center justify-between text-[10px] text-[#9A968E]"
              style={{ borderColor: theme.border }}
            >
              <span className="font-semibold">
                {activeFlavor.agencyName} · by companion
              </span>
              <span className="font-mono">
                {monthLabel} {year}
              </span>
            </div>
          </div>
          </motion.div>
        </motion.div>
      </AnimatePresence>
    </div>,
    document.body
  );
}
