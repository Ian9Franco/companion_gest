import type { AgencyFlavor } from "@/lib/flavors";

/** Tonos de marca de la agencia para el badge del encabezado PDF. */
export type MonthlyPdfBadgeTone = "primary" | "secondary" | "olive";

export interface MonthlyPdfAppearance {
  showIndustryMotif: boolean;
  badgeTone: MonthlyPdfBadgeTone;
}

const GENERIC_BADGE_TONE_LABELS: Record<MonthlyPdfBadgeTone, string> = {
  primary: "Principal",
  secondary: "Secundario",
  olive: "Acento",
};

/** Nombres de los 3 colores de marca por flavor (mismos tokens que `flavor.colors`). */
const FLAVOR_BADGE_TONE_LABELS: Partial<
  Record<string, Record<MonthlyPdfBadgeTone, string>>
> = {
  "palo-alto": {
    primary: "Bordó",
    secondary: "Vino",
    olive: "Oliva",
  },
  fanger: {
    primary: "Negro",
    secondary: "Azul",
    olive: "Amarillo",
  },
  companion: {
    primary: "Carbón",
    secondary: "Azul",
    olive: "Sage",
  },
};

export function monthlyPdfBadgeToneLabel(
  flavorId: string,
  tone: MonthlyPdfBadgeTone
): string {
  return FLAVOR_BADGE_TONE_LABELS[flavorId]?.[tone] ?? GENERIC_BADGE_TONE_LABELS[tone];
}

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
  const label = monthlyPdfBadgeToneLabel(flavor.id, tone);
  switch (tone) {
    case "primary":
      return { bg: c.primary, fg: c.cream, label };
    case "secondary":
      return { bg: c.secondary, fg: c.cream, label };
    case "olive":
    default:
      return {
        bg: c.olive,
        // Amarillo Fanger / oliva Palo Alto / sage Companion: texto oscuro de marca
        fg: c.primary,
        label,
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