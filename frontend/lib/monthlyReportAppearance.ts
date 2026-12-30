import type { AgencyFlavor, FlavorColors } from "@/lib/flavorPublic";

/** Tonos de marca (primary / secondary / olive) del flavor activo. */
export type MonthlyPdfBadgeTone = "primary" | "secondary" | "olive";

export interface MonthlyPdfAppearance {
  showIndustryMotif: boolean;
  showDeliverableCounter: boolean;
  headerTone: MonthlyPdfBadgeTone;
  counterTone: MonthlyPdfBadgeTone;
  /** @deprecated Usar `counterTone` */
  badgeTone?: MonthlyPdfBadgeTone;
}

const GENERIC_BADGE_TONE_LABELS: Record<MonthlyPdfBadgeTone, string> = {
  primary: "Principal",
  secondary: "Secundario",
  olive: "Acento",
};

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
  showDeliverableCounter: true,
  headerTone: "primary",
  counterTone: "olive",
};

function normalizeHex(hex: string): string {
  const c = hex.trim().toLowerCase();
  if (c.length === 4 && c.startsWith("#")) {
    return `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}`;
  }
  return c;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const n = normalizeHex(hex).replace("#", "");
  if (n.length !== 6) return null;
  const r = parseInt(n.slice(0, 2), 16);
  const g = parseInt(n.slice(2, 4), 16);
  const b = parseInt(n.slice(4, 6), 16);
  if ([r, g, b].some((v) => Number.isNaN(v))) return null;
  return { r, g, b };
}

function relativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0.5;
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

function contrastRatio(fg: string, bg: string): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function pickReadableForeground(fill: string, colors: FlavorColors): string {
  const candidates = [colors.cream, colors.primary, "#FFFFFF", "#141413", "#0F0F10"];
  let best = colors.primary;
  let bestRatio = 0;
  for (const fg of candidates) {
    const ratio = contrastRatio(fg, fill);
    if (ratio > bestRatio) {
      bestRatio = ratio;
      best = fg;
    }
  }
  return best;
}

function toneFill(colors: FlavorColors, tone: MonthlyPdfBadgeTone): string {
  switch (tone) {
    case "primary":
      return colors.primary;
    case "secondary":
      return colors.secondary;
    case "olive":
    default:
      return colors.olive;
  }
}

export function monthlyPdfHeaderColors(
  flavor: AgencyFlavor,
  tone: MonthlyPdfBadgeTone
): { bg: string; fg: string; muted: string; label: string } {
  const c = flavor.colors;
  const bg = toneFill(c, tone);
  const fg = pickReadableForeground(bg, c);
  const muted =
    relativeLuminance(bg) < 0.45
      ? flavor.id === "palo-alto"
        ? c.dustyRose
        : `color-mix(in srgb, ${c.cream} 58%, ${bg} 42%)`
      : `color-mix(in srgb, ${c.primary} 70%, ${bg} 30%)`;
  return { bg, fg, muted, label: monthlyPdfBadgeToneLabel(flavor.id, tone) };
}

/** Motivo de rubro legible sobre el fondo de encabezado elegido. */
export function monthlyPdfHeaderMotifPresentation(
  headerBackground: string,
  headerForeground: string,
  industry: { motif: string; accent: string; textOnPastel: string }
): { iconColor: string; iconOpacity: number; gradient: string } {
  const lightHeader = relativeLuminance(headerBackground) > 0.52;
  if (lightHeader) {
    const ink = industry.textOnPastel;
    return {
      iconColor: ink,
      iconOpacity: 0.26,
      gradient: `linear-gradient(118deg, transparent 28%, color-mix(in srgb, ${industry.accent} 42%, ${ink}) 58%, color-mix(in srgb, ${headerForeground} 18%, ${ink}) 100%)`,
    };
  }
  return {
    iconColor: industry.motif,
    iconOpacity: 0.16,
    gradient: `linear-gradient(118deg, transparent 38%, ${industry.motif}55 72%, ${industry.accent}33 100%)`,
  };
}

export function monthlyPdfCounterColors(
  flavor: AgencyFlavor,
  tone: MonthlyPdfBadgeTone,
  headerBackground: string
): { bg: string; fg: string; label: string } {
  const c = flavor.colors;
  const label = monthlyPdfBadgeToneLabel(flavor.id, tone);
  let bg = toneFill(c, tone);

  if (normalizeHex(bg) === normalizeHex(headerBackground)) {
    bg = `color-mix(in srgb, ${bg} 58%, ${c.cream} 42%)`;
  }

  const fg = pickReadableForeground(bg, c);
  return { bg, fg, label };
}

function parseTone(value: unknown): MonthlyPdfBadgeTone | null {
  if (value === "primary" || value === "secondary" || value === "olive") return value;
  return null;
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
    const counterTone =
      parseTone(parsed.counterTone) ??
      parseTone(parsed.badgeTone) ??
      DEFAULT_MONTHLY_PDF_APPEARANCE.counterTone;
    const headerTone =
      parseTone(parsed.headerTone) ?? DEFAULT_MONTHLY_PDF_APPEARANCE.headerTone;
    return {
      showIndustryMotif:
        typeof parsed.showIndustryMotif === "boolean"
          ? parsed.showIndustryMotif
          : DEFAULT_MONTHLY_PDF_APPEARANCE.showIndustryMotif,
      showDeliverableCounter:
        typeof parsed.showDeliverableCounter === "boolean"
          ? parsed.showDeliverableCounter
          : DEFAULT_MONTHLY_PDF_APPEARANCE.showDeliverableCounter,
      headerTone,
      counterTone,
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
  const payload: MonthlyPdfAppearance = {
    showIndustryMotif: appearance.showIndustryMotif,
    showDeliverableCounter: appearance.showDeliverableCounter,
    headerTone: appearance.headerTone,
    counterTone: appearance.counterTone,
  };
  try {
    localStorage.setItem(appearanceStorageKey(flavorId), JSON.stringify(payload));
  } catch {
    /* ignore */
  }
}