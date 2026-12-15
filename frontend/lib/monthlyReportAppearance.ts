import type { AgencyFlavor } from "@/lib/flavors";

/** Tonos de marca de la agencia para el badge del encabezado PDF. */
export type MonthlyPdfBadgeTone = "primary" | "secondary" | "olive";

export interface MonthlyPdfAppearance {
  showIndustryMotif: boolean;
  badgeTone: MonthlyPdfBadgeTone;
}

export const MONTHLY_PDF_BADGE_TONE_LABELS: Record<
  MonthlyPdfBadgeTone,
  string
> = {
  primary: "Principal",
  secondary: "Secundario",
  olive: "Acento",
};

export const DEFAULT_MONTHLY_PDF_APPEARANCE: MonthlyPdfAppearance = {
  showIndustryMotif: true,
  badgeTone: "olive",
};

/** Fondo y texto legible para cada tono oficial del flavor. */
export function monthlyPdfBadgeColors(
  flavor: AgencyFlavor,
  tone: MonthlyPdfBadgeTone
): { bg: string; fg: string; label: string } {
  const c = flavor.colors;
  switch (tone) {
    case "primary":
      return {
        bg: c.primary,
        fg: c.cream,
        label: MONTHLY_PDF_BADGE_TONE_LABELS.primary,
      };
    case "secondary":
      return {
        bg: c.secondary,
        fg: c.cream,
        label: MONTHLY_PDF_BADGE_TONE_LABELS.secondary,
      };
    case "olive":
    default:
      return {
        bg: c.olive,
        fg: flavor.id === "fanger" ? c.primary : c.primary,
        label: MONTHLY_PDF_BADGE_TONE_LABELS.olive,
      };
  }
}

function appearanceStorageKey(flavorId: string) {
  return `companion_monthly_pdf_appearance_v1_${flavorId}`;
}

export function loadMonthlyPdfAppearance(flavorId: string): MonthlyPdfAppearance {
  if (typeof window === "undefined") return { ...DEFAULT_MONTHLY_PDF_APPEARANCE };
  try {
    const raw = window.localStorage.getItem(appearanceStorageKey(flavorId));
    if (!raw) return { ...DEFAULT_MONTHLY_PDF_APPEARANCE };
    const parsed = JSON.parse(raw) as Partial<MonthlyPdfAppearance>;
    const badgeTone =
      parsed.badgeTone === "primary" ||
      parsed.badgeTone === "secondary" ||
      parsed.badgeTone === "olive"
        ? parsed.badgeTone
        : DEFAULT_MONTHLY_PDF_APPEARANCE.badgeTone;
    return {
      showIndustryMotif:
        typeof parsed.showIndustryMotif === "boolean"
          ? parsed.showIndustryMotif
          : DEFAULT_MONTHLY_PDF_APPEARANCE.showIndustryMotif,
      badgeTone,
    };
  } catch {
    return { ...DEFAULT_MONTHLY_PDF_APPEARANCE };
  }
}

export function saveMonthlyPdfAppearance(
  flavorId: string,
  appearance: MonthlyPdfAppearance
) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(appearanceStorageKey(flavorId), JSON.stringify(appearance));
  } catch {
    /* ignore */
  }
}