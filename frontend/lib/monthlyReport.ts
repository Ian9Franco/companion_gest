import type { TaskItem, TaskStatus } from "@/lib/types";

/** Estados que entran al informe PDF del cliente (planificador y ficha 360). */
export const MONTHLY_PDF_TASK_STATUSES: TaskStatus[] = ["completada", "planificada"];

export function taskIncludedInMonthlyPdf(task: Pick<TaskItem, "status">): boolean {
  return MONTHLY_PDF_TASK_STATUSES.includes(task.status);
}

export function filterTasksForMonthlyPdf<T extends Pick<TaskItem, "status">>(tasks: T[]): T[] {
  return tasks.filter(taskIncludedInMonthlyPdf);
}

export type MonthlyPdfDossierSection =
  | "accountSummary"
  | "strategy"
  | "contractedServices"
  | "adCampaigns"
  | "adPerformance"
  | "webMetaRoas";

export type MonthlyPdfDeliverableSection =
  | "contentTypeKpis"
  | "platformDistribution"
  | "deliverableTable";

export type MonthlyPdfGlobalSection = "agencyServices";

export type MonthlyPdfSectionKey =
  | MonthlyPdfDossierSection
  | MonthlyPdfDeliverableSection
  | MonthlyPdfGlobalSection;

export const MONTHLY_PDF_DOSSIER_SECTIONS: MonthlyPdfDossierSection[] = [
  "accountSummary",
  "strategy",
  "contractedServices",
  "adCampaigns",
  "adPerformance",
  "webMetaRoas",
];

export const MONTHLY_PDF_DELIVERABLE_SECTIONS: MonthlyPdfDeliverableSection[] = [
  "contentTypeKpis",
  "platformDistribution",
  "deliverableTable",
];

export const MONTHLY_PDF_SECTION_LABELS: Record<MonthlyPdfSectionKey, string> = {
  accountSummary: "Resumen de cuenta (ficha 360)",
  strategy: "Estrategia y foco del período",
  contractedServices: "Servicios contratados",
  adCampaigns: "Campañas de pauta activas",
  adPerformance: "Inversión y rendimiento en pauta",
  webMetaRoas: "Retorno web y pauta (ROAS)",
  contentTypeKpis: "Entregables por tipo",
  platformDistribution: "Distribución por plataforma",
  deliverableTable: "Detalle de entregables",
  agencyServices: "Servicios contratados y frecuencia (resumen global)",
};

const SECTION_KEYS = Object.keys(MONTHLY_PDF_SECTION_LABELS) as MonthlyPdfSectionKey[];

export const DEFAULT_MONTHLY_PDF_SECTIONS: Record<MonthlyPdfSectionKey, boolean> =
  SECTION_KEYS.reduce(
    (acc, key) => {
      acc[key] = true;
      return acc;
    },
    {} as Record<MonthlyPdfSectionKey, boolean>
  );

function sectionsStorageKey(flavorId: string) {
  return `companion_monthly_pdf_sections_v1_${flavorId}`;
}

export function loadMonthlyPdfSections(
  flavorId: string
): Record<MonthlyPdfSectionKey, boolean> {
  if (typeof window === "undefined") return { ...DEFAULT_MONTHLY_PDF_SECTIONS };
  try {
    const raw = window.localStorage.getItem(sectionsStorageKey(flavorId));
    if (!raw) return { ...DEFAULT_MONTHLY_PDF_SECTIONS };
    const parsed = JSON.parse(raw) as Partial<Record<MonthlyPdfSectionKey, boolean>>;
    return { ...DEFAULT_MONTHLY_PDF_SECTIONS, ...parsed };
  } catch {
    return { ...DEFAULT_MONTHLY_PDF_SECTIONS };
  }
}

export function saveMonthlyPdfSections(
  flavorId: string,
  sections: Record<MonthlyPdfSectionKey, boolean>
) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(sectionsStorageKey(flavorId), JSON.stringify(sections));
  } catch {
    /* quota / private mode */
  }
}