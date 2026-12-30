"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Printer, Sparkles, X } from "lucide-react";
import { openAiPromptDrawer } from "@/lib/ai/aiDrawerEvents";
import { useAppStore } from "@/lib/store";
import {
  Client,
  PUBLISH_PLATFORMS,
  TASK_STATUS_META,
  TaskItem,
  formatServiceFrequency,
  getIndustryPaletteTokens,
} from "@/lib/types";
import { getIndustryMotifIcon } from "@/lib/industryMotif";
import {
  DEFAULT_MONTHLY_PDF_APPEARANCE,
  loadMonthlyPdfAppearance,
  monthlyPdfCounterColors,
  monthlyPdfHeaderColors,
  monthlyPdfHeaderMotifPresentation,
  saveMonthlyPdfAppearance,
  type MonthlyPdfBadgeTone,
} from "@/lib/monthlyReportAppearance";
import { PdfReportDeliverableStats } from "./PdfReportDeliverableStats";
import { MonthlyExecutiveSummaryBlock } from "./MonthlyExecutiveSummaryBlock";
import {
  DEFAULT_MONTHLY_PDF_SECTIONS,
  MONTHLY_PDF_DELIVERABLE_SECTIONS,
  MONTHLY_PDF_DOSSIER_SECTIONS,
  MONTHLY_PDF_SECTION_LABELS,
  filterTasksForMonthlyPdf,
  loadMonthlyPdfSections,
  saveMonthlyPdfSections,
  type MonthlyPdfDossierSection,
  type MonthlyPdfSectionKey,
} from "@/lib/monthlyReport";
import {
  buildContentTypeReportKpis,
  contentTypeClientLabel,
} from "@/lib/contentTypes";
import { clientMarketingBudgetLine } from "@/lib/clientReportDossier";
import { ClientDossierReportSection } from "./ClientDossierReportSection";
import { PdfWebMetaRoasSection } from "./PdfWebMetaRoasSection";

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
      { bg: "#EAE9E4", fg: "#141413" },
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
  const [pdfSections, setPdfSections] = useState(DEFAULT_MONTHLY_PDF_SECTIONS);
  const [pdfAppearance, setPdfAppearance] = useState(DEFAULT_MONTHLY_PDF_APPEARANCE);

  // Sincroniza el cliente preseleccionado cada vez que se abre desde el Planificador
  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => setSelectedClientId(initialClientId), 0);
    return () => window.clearTimeout(t);
  }, [open, initialClientId]);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => {
      setPdfSections(loadMonthlyPdfSections(activeFlavor.id));
      setPdfAppearance(loadMonthlyPdfAppearance(activeFlavor.id));
    }, 0);
    return () => window.clearTimeout(t);
  }, [open, activeFlavor.id]);

  const patchPdfAppearance = (patch: Partial<typeof pdfAppearance>) => {
    setPdfAppearance((prev) => {
      const next = { ...prev, ...patch };
      saveMonthlyPdfAppearance(activeFlavor.id, next);
      return next;
    });
  };

  const reportTheme = useMemo(
    () => getFlavorReportTheme(activeFlavor.id),
    [activeFlavor.id]
  );

  const headerColors = useMemo(
    () => monthlyPdfHeaderColors(activeFlavor, pdfAppearance.headerTone),
    [activeFlavor, pdfAppearance.headerTone]
  );

  const counterColors = useMemo(
    () =>
      monthlyPdfCounterColors(
        activeFlavor,
        pdfAppearance.counterTone,
        headerColors.bg
      ),
    [activeFlavor, pdfAppearance.counterTone, headerColors.bg]
  );

  const headerToneOptions = useMemo(
    () =>
      (["primary", "secondary", "olive"] as MonthlyPdfBadgeTone[]).map((tone) => ({
        tone,
        colors: monthlyPdfHeaderColors(activeFlavor, tone),
      })),
    [activeFlavor]
  );

  const counterToneOptions = useMemo(
    () =>
      (["primary", "secondary", "olive"] as MonthlyPdfBadgeTone[]).map((tone) => ({
        tone,
        colors: monthlyPdfCounterColors(activeFlavor, tone, headerColors.bg),
      })),
    [activeFlavor, headerColors.bg]
  );

  const setPdfSectionEnabled = (key: MonthlyPdfSectionKey, enabled: boolean) => {
    setPdfSections((prev) => {
      const next = { ...prev, [key]: enabled };
      saveMonthlyPdfSections(activeFlavor.id, next);
      return next;
    });
  };

  const dossierSectionFlags = useMemo(
    () =>
      MONTHLY_PDF_DOSSIER_SECTIONS.reduce(
        (acc, key) => {
          acc[key] = pdfSections[key];
          return acc;
        },
        {} as Record<MonthlyPdfDossierSection, boolean>
      ),
    [pdfSections]
  );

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

  const industryPalette = useMemo(
    () => (activeClient ? getIndustryPaletteTokens(activeClient.industryCategory) : null),
    [activeClient]
  );

  const IndustryMotifIcon = useMemo(
    () => (activeClient ? getIndustryMotifIcon(activeClient.industryCategory) : null),
    [activeClient]
  );

  const headerMotifPresentation = useMemo(() => {
    if (!industryPalette) return null;
    return monthlyPdfHeaderMotifPresentation(
      headerColors.bg,
      headerColors.fg,
      industryPalette
    );
  }, [industryPalette, headerColors.bg, headerColors.fg]);

  if (!open) return null;

  const theme = reportTheme;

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
                onClick={() => {
                  const monthIdx = Math.max(0, REPORT_MONTHS.indexOf(monthLabel));
                  const now = new Date();
                  const isCurrentMonth =
                    year === now.getFullYear() && monthIdx === now.getMonth();
                  openAiPromptDrawer({
                    scope: selectedClientId === "all" ? "portfolio" : "client",
                    clientId: selectedClientId === "all" ? null : selectedClientId,
                    preset: "informe_mensual",
                    portfolioPreset: "cartera_priorizacion",
                    windowPreset: isCurrentMonth ? "mtd" : "last_month",
                    reportPeriod: { year, month: monthIdx },
                  });
                }}
                title="Generar borrador de resumen ejecutivo para este informe"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6E2D8] bg-[#FAF8F3] px-3 py-2 text-xs font-bold text-[#141413] cursor-pointer transition-colors hover:bg-[#F2EFE9]"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Resumen IA</span>
              </button>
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

          <div className="px-5 py-3 border-b border-[#E6E2D8] bg-[#FAF8F3] print:hidden">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#5C5A55] mb-2">
              Secciones en el PDF
            </p>
            <motion.div layout className="flex flex-wrap gap-x-4 gap-y-2">
              {activeClient &&
                MONTHLY_PDF_DOSSIER_SECTIONS.map((key) => (
                  <label
                    key={key}
                    className="inline-flex items-center gap-2 text-xs font-semibold text-[#141413] cursor-pointer select-none"
                  >
                    <input
                      type="checkbox"
                      checked={pdfSections[key]}
                      onChange={(e) => setPdfSectionEnabled(key, e.target.checked)}
                      className="rounded border-[#C9C4B8] accent-[#4A1426]"
                    />
                    {MONTHLY_PDF_SECTION_LABELS[key]}
                  </label>
                ))}
              {MONTHLY_PDF_DELIVERABLE_SECTIONS.map((key) => (
                <label
                  key={key}
                  className="inline-flex items-center gap-2 text-xs font-semibold text-[#141413] cursor-pointer select-none"
                >
                  <input
                    type="checkbox"
                    checked={pdfSections[key]}
                    onChange={(e) => setPdfSectionEnabled(key, e.target.checked)}
                    className="rounded border-[#C9C4B8] accent-[#4A1426]"
                  />
                  {MONTHLY_PDF_SECTION_LABELS[key]}
                </label>
              ))}
              {!activeClient && (
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#141413] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={pdfSections.agencyServices}
                    onChange={(e) => setPdfSectionEnabled("agencyServices", e.target.checked)}
                    className="rounded border-[#C9C4B8] accent-[#4A1426]"
                  />
                  {MONTHLY_PDF_SECTION_LABELS.agencyServices}
                </label>
              )}
            </motion.div>
            <div className="mt-3 pt-3 border-t border-[#E6E2D8] space-y-3">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#141413] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={pdfAppearance.showIndustryMotif}
                    disabled={!activeClient}
                    onChange={(e) => patchPdfAppearance({ showIndustryMotif: e.target.checked })}
                    className="rounded border-[#C9C4B8] accent-[#4A1426] disabled:opacity-40"
                  />
                  Motivo del rubro en encabezado
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#141413] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={pdfAppearance.showDeliverableCounter}
                    onChange={(e) =>
                      patchPdfAppearance({ showDeliverableCounter: e.target.checked })
                    }
                    className="rounded border-[#C9C4B8] accent-[#4A1426]"
                  />
                  Mostrar contador de entregables
                </label>
              </div>
              <fieldset className="flex flex-wrap items-center gap-2 border-0 p-0 m-0 min-w-0">
                <legend className="sr-only">Fondo del encabezado</legend>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#5C5A55] shrink-0 w-full sm:w-auto">
                  Fondo del encabezado
                </span>
                {headerToneOptions.map(({ tone, colors }) => (
                  <button
                    key={`header-${tone}`}
                    type="button"
                    title={colors.label}
                    onClick={() => patchPdfAppearance({ headerTone: tone })}
                    className={`inline-flex items-center gap-1.5 rounded-full pl-1 pr-2.5 py-1 text-[10px] font-bold border transition-shadow ${
                      pdfAppearance.headerTone === tone
                        ? "border-[#141413] ring-2 ring-[#141413]/15"
                        : "border-[#D8D2C6] hover:border-[#9A968E]"
                    }`}
                  >
                    <span
                      className="size-5 shrink-0 rounded-md border border-black/10"
                      style={{ backgroundColor: colors.bg }}
                      aria-hidden
                    />
                    {colors.label}
                  </button>
                ))}
              </fieldset>
              {pdfAppearance.showDeliverableCounter && (
                <fieldset className="flex flex-wrap items-center gap-2 border-0 p-0 m-0 min-w-0">
                  <legend className="sr-only">Color del recuadro contador</legend>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#5C5A55] shrink-0 w-full sm:w-auto">
                    Color del recuadro contador
                  </span>
                  {counterToneOptions.map(({ tone, colors }) => (
                    <button
                      key={`counter-${tone}`}
                      type="button"
                      title={colors.label}
                      onClick={() => patchPdfAppearance({ counterTone: tone })}
                      className={`inline-flex items-center gap-1.5 rounded-full pl-1 pr-2.5 py-1 text-[10px] font-bold border transition-shadow ${
                        pdfAppearance.counterTone === tone
                          ? "border-[#141413] ring-2 ring-[#141413]/15"
                          : "border-[#D8D2C6] hover:border-[#9A968E]"
                      }`}
                    >
                      <span
                        className="inline-flex size-5 shrink-0 items-center justify-center rounded-md border border-black/10 text-[8px] font-extrabold tabular-nums"
                        style={{ backgroundColor: colors.bg, color: colors.fg }}
                        aria-hidden
                      >
                        3
                      </span>
                      {colors.label}
                    </button>
                  ))}
                </fieldset>
              )}
            </div>
          </div>

          {/* Documento imprimible con identidad y tipografía de Companion + Flavor */}
          <div id="monthly-pdf-report" className="keep-light p-6 sm:p-8 print:p-0 space-y-5 print:space-y-3 bg-white text-[#141413]">
            {/* Encabezado de marca del flavor elegido */}
            <div
              className="pdf-report-header pdf-keep-together relative overflow-hidden rounded-2xl p-5 sm:p-6 print:p-5"
              style={{ backgroundColor: headerColors.bg, color: headerColors.fg }}
            >
              {pdfAppearance.showIndustryMotif &&
                activeClient &&
                industryPalette &&
                IndustryMotifIcon &&
                headerMotifPresentation && (
                <>
                  <div
                    className="pointer-events-none absolute inset-0 opacity-[0.24] print:opacity-[0.22]"
                    style={{ background: headerMotifPresentation.gradient }}
                    aria-hidden
                  />
                  {React.createElement(getIndustryMotifIcon(activeClient.industryCategory), {
                    "aria-hidden": true,
                    strokeWidth: 1.15,
                    className:
                      "pdf-report-header-motif pointer-events-none absolute -bottom-6 -right-2 size-[9.5rem] sm:size-[10.5rem] print:opacity-[inherit]",
                    style: {
                      color: headerMotifPresentation.iconColor,
                      opacity: headerMotifPresentation.iconOpacity,
                    },
                  })}
                </>
              )}
              <div className="pdf-report-header-grid relative z-10 grid grid-cols-[3.25rem_minmax(0,1fr)_minmax(10.5rem,14rem)] gap-x-4 items-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activeFlavor.logoDarkBg}
                  alt={activeFlavor.agencyName}
                  className="pdf-report-header-logo h-[3.35rem] w-[3.35rem] rounded-xl object-cover bg-white/10 shrink-0 self-end mb-1"
                />
                <div className="pdf-report-header-title min-w-0 text-left pr-1">
                  <p
                    className="text-[10px] font-bold uppercase tracking-[0.18em] leading-snug"
                    style={{ color: headerColors.muted }}
                  >
                    {activeFlavor.agencyName} · Informe Mensual de Entregables
                  </p>
                  <h2 className="font-editorial text-2xl sm:text-[1.65rem] print:text-2xl font-bold mt-1 leading-tight">
                    {reportSubject}
                  </h2>
                  <p className="text-xs mt-1 leading-snug" style={{ color: headerColors.muted }}>
                    Período: {monthLabel} {year}
                    {activeClient ? ` · ${activeClient.industryCategory}` : ` · ${clients.length} cuentas activas`}
                  </p>
                </div>

                <div className="pdf-report-header-meta text-right min-w-0 justify-self-end w-full max-w-[14rem] print:max-w-[14rem] self-center space-y-2">
                {pdfAppearance.showDeliverableCounter && (
                  <PdfReportDeliverableStats
                    total={reportTasks.length}
                    completed={completedCount}
                    planned={plannedCount}
                    backgroundColor={counterColors.bg}
                    color={counterColors.fg}
                  />
                )}
                {activeClient && (
                  <p
                    className={`text-[10px] font-semibold leading-snug text-right print:text-[9.5px] ${
                      pdfAppearance.showDeliverableCounter ? "mt-2" : ""
                    }`}
                    style={{ color: headerColors.muted }}
                  >
                    Pauta: {clientMarketingBudgetLine(activeClient.dossier)}
                  </p>
                )}
                </div>
              </div>
            </div>

            {activeClient && pdfSections.webMetaRoas && (
              <PdfWebMetaRoasSection
                client={activeClient}
                monthIndex={Math.max(0, REPORT_MONTHS.indexOf(monthLabel))}
                monthLabel={monthLabel}
                year={year}
                borderColor={theme.border}
                accentBg={theme.accentBg}
                accentFg={theme.accentFg}
              />
            )}

            {activeClient && (
              <ClientDossierReportSection
                client={activeClient}
                agencyName={activeFlavor.agencyName}
                monthLabel={monthLabel}
                year={year}
                theme={theme}
                sections={dossierSectionFlags}
              />
            )}

            {pdfSections.contentTypeKpis && contentTypeKpis.length > 0 && (
              <div>
                <h3 className="font-editorial text-xs font-extrabold uppercase tracking-wider text-[#5C5A55] mb-2">
                  Entregables por tipo
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 print:grid-cols-4 gap-2.5 print:gap-2">
                  {contentTypeKpis.map((kpi, idx) => (
                    <div
                      key={kpi.label}
                      className="pdf-keep-together rounded-2xl p-3 sm:p-4 border"
                      style={{
                        backgroundColor: theme.kpiCards[idx % theme.kpiCards.length].bg,
                        color: theme.kpiCards[idx % theme.kpiCards.length].fg,
                        borderColor: theme.border,
                      }}
                    >
                      <p className="text-[10px] font-extrabold uppercase tracking-wider opacity-90 leading-snug">
                        {kpi.label}
                      </p>
                      <p className="font-editorial text-2xl sm:text-3xl font-extrabold tabular-nums mt-1">
                        {kpi.count}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Bloque editable de resumen ejecutivo (Etapa 2C) */}
            <MonthlyExecutiveSummaryBlock
              clientId={selectedClientId === "all" ? null : selectedClientId}
              subjectName={reportSubject}
              monthLabel={monthLabel}
              year={year}
              metricsSummary={[
                `Entregables en período: ${scopedTasks.length}`,
                `Publicaciones / tipos: ${contentTypeKpis.map((k) => `${k.label}: ${k.count}`).join(", ") || "sin datos"}`,
                activeClient?.dossier?.marketingBudget
                  ? `Presupuesto declarado: ${activeClient.dossier.marketingBudget}`
                  : "",
                activeClient?.dossier?.activeCampaigns?.length
                  ? `Campañas registradas: ${activeClient.dossier.activeCampaigns.length}`
                  : "",
              ]
                .filter(Boolean)
                .join("\n")}
              onFallbackToDrawer={() => {
                const monthIdx = Math.max(0, REPORT_MONTHS.indexOf(monthLabel));
                const now = new Date();
                const isCurrentMonth =
                  year === now.getFullYear() && monthIdx === now.getMonth();
                openAiPromptDrawer({
                  scope: selectedClientId === "all" ? "portfolio" : "client",
                  clientId: selectedClientId === "all" ? null : selectedClientId,
                  preset: "informe_mensual",
                  portfolioPreset: "cartera_priorizacion",
                  windowPreset: isCurrentMonth ? "mtd" : "last_month",
                  reportPeriod: { year, month: monthIdx },
                });
              }}
            />

            {/* Servicios (solo resumen global multi-cliente) */}
            {!activeClient && pdfSections.agencyServices && activeClientServices.length > 0 && (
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

            {pdfSections.platformDistribution &&
            PUBLISH_PLATFORMS.some((pl) => reportTasks.some((t) => t.platforms.includes(pl.id))) && (
              <div>
                <h3 className="font-editorial text-xs font-extrabold uppercase tracking-wider text-[#5C5A55] mb-2">
                  Distribución por Plataforma
                </h3>
                <div className="flex flex-wrap gap-2">
                  {PUBLISH_PLATFORMS.map((pl) => {
                    const count = reportTasks.filter((t) => t.platforms.includes(pl.id)).length;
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
                </div>
              </div>
            )}

            {pdfSections.deliverableTable && reportTasks.length > 0 && (
              <div className="overflow-x-auto print:overflow-visible">
                <h3 className="font-editorial text-xs font-extrabold uppercase tracking-wider text-[#5C5A55] mb-2">
                  Detalle de entregables
                </h3>
                <table className="w-full text-left border-collapse text-xs print:text-[11px]">
                  <thead>
                    <tr
                      className="border-b-2 text-[10px] font-extrabold uppercase tracking-wider text-[#5C5A55]"
                      style={{ borderColor: theme.border }}
                    >
                      <th className="py-2 pr-3">Fecha</th>
                      {!activeClient && <th className="py-2 pr-3">Cliente</th>}
                      <th className="py-2 pr-3">Pieza / Entregable</th>
                      <th className="py-2 pr-3">Tipo</th>
                      <th className="py-2 pr-3">Canales</th>
                      <th className="py-2">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: theme.border }}>
                    {reportTasks.map((t) => {
                      const st = TASK_STATUS_META[t.status];
                      const taskClient = clients.find((c) => c.id === t.clientId);
                      return (
                        <tr key={t.id} className="break-inside-avoid">
                          <td className="py-2 pr-3 font-mono tabular-nums text-[#5C5A55] whitespace-nowrap align-top">
                            {String(t.planDay).padStart(2, "0")}/
                            {String(t.planMonth + 1).padStart(2, "0")}
                          </td>
                          {!activeClient && (
                            <td className="py-2 pr-3 font-semibold text-[#5C5A55] align-top break-words">
                              {taskClient?.name ?? "Interna"}
                            </td>
                          )}
                          <td className="py-2 pr-3 font-bold text-[#141413] align-top break-words">
                            {t.title}
                          </td>
                          <td className="py-2 pr-3 align-top break-words text-[#141413]">
                            {contentTypeClientLabel(t.contentType)}
                          </td>
                          <td className="py-2 pr-3 text-[11px] align-top break-words text-[#141413]">
                            {formatPlatformsForClient(t.platforms)}
                          </td>
                          <td className="py-2 whitespace-nowrap align-top">
                            <span
                              className="inline-block rounded-md px-2 py-0.5 text-[10px] font-bold"
                              style={{ backgroundColor: st.bg, color: st.fg }}
                            >
                              {st.label}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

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
