import type { ClientMetaOverviewData } from "@/lib/meta/useClientMetaOverview";
import type { WebMetaRoasSummary } from "@/lib/meta/webMetaRoas";
import type { Client, TaskItem } from "@/lib/types";

export type AiPromptPresetId =
  | "pauta_diagnostico"
  | "mejoras_proactivas"
  | "resumen_cliente"
  | "creativos_contenido"
  | "pregunta_libre"
  | "prep_reunion"
  | "informe_mensual"
  | "estrategia_kickoff";

export type AiPortfolioPresetId = "cartera_priorizacion" | "cartera_libre";

export type AiTimeWindowId = 7 | 14 | 30 | "mtd" | "last_month";

export type AiOutputToneId = "whatsapp_corto" | "ejecutivo" | "profundo_interno";

export type AiProviderId = "chatgpt" | "claude" | "gemini";

export interface AiPromptPresetMeta {
  id: AiPromptPresetId;
  label: string;
  shortLabel: string;
  description: string;
  category: "core" | "more";
}

export const AI_PROMPT_PRESETS: AiPromptPresetMeta[] = [
  {
    id: "pauta_diagnostico",
    label: "Diagnóstico y soluciones",
    shortLabel: "Diagnóstico",
    description:
      "Detecta problemas raíz (CPA, ROAS, pacing, alertas, fatiga) y propone soluciones concretas priorizadas para resolverlos.",
    category: "core",
  },
  {
    id: "mejoras_proactivas",
    label: "Mejoras proactivas",
    shortLabel: "Mejoras",
    description:
      "Propone oportunidades de crecimiento, quick wins, diversidad creativa, oferta/web y experimentos A/B ordenados por impacto × esfuerzo.",
    category: "core",
  },
  {
    id: "resumen_cliente",
    label: "Resumen para el cliente",
    shortLabel: "Resumen cliente",
    description:
      "Redacta un reporte listo para WhatsApp o mail con métricas en lenguaje de negocio, avances y próximos pasos.",
    category: "core",
  },
  {
    id: "creativos_contenido",
    label: "Ideas de creativos y contenido",
    shortLabel: "Creativos",
    description:
      "Cruza competidores, promos activas, fechas próximas, estrategia y mejores anuncios para proponer ángulos y hooks.",
    category: "core",
  },
  {
    id: "pregunta_libre",
    label: "Pregunta libre",
    shortLabel: "Libre",
    description:
      "Hacé una consulta puntual y la IA recibe automáticamente el contexto real del cliente que elijas.",
    category: "more",
  },
  {
    id: "prep_reunion",
    label: "Prep de reunión y objeciones",
    shortLabel: "Reunión",
    description:
      "Arma guion de call, respuestas con datos a objeciones frecuentes (ej. brecha Meta vs ventas web) y preguntas clave.",
    category: "more",
  },
  {
    id: "informe_mensual",
    label: "Borrador informe mensual",
    shortLabel: "Informe PDF",
    description:
      "Redacta el bloque ejecutivo listo para pegar en el Informe PDF mensual con hitos y foco del próximo mes.",
    category: "more",
  },
  {
    id: "estrategia_kickoff",
    label: "Estrategia / Kickoff 30d",
    shortLabel: "Kickoff 30d",
    description:
      "Plan de arranque de 30 días con posicionamiento, arquitectura sugerida de campañas, pilares de contenido y semana 1.",
    category: "more",
  },
];

export interface AiPortfolioPresetMeta {
  id: AiPortfolioPresetId;
  label: string;
  shortLabel: string;
  description: string;
}

export const AI_PORTFOLIO_PRESETS: AiPortfolioPresetMeta[] = [
  {
    id: "cartera_priorizacion",
    label: "Priorización de cartera",
    shortLabel: "Priorización",
    description:
      "Detecta los 3 clientes que requieren intervención urgente, alertas activas, balance de carga y plan de 48 horas.",
  },
  {
    id: "cartera_libre",
    label: "Pregunta libre de cartera",
    shortLabel: "Libre cartera",
    description:
      "Consultá sobre toda la agencia con el resumen operativo y de pauta de los clientes activos ya inyectado.",
  },
];

export const AI_TIME_WINDOWS: { id: AiTimeWindowId; label: string; title: string }[] = [
  { id: 7, label: "7d", title: "Últimos 7 días" },
  { id: 14, label: "14d", title: "Últimos 14 días (ciclo aprendizaje Meta)" },
  { id: 30, label: "30d", title: "Últimos 30 días" },
  { id: "mtd", label: "Mes", title: "Mes en curso (MTD)" },
  { id: "last_month", label: "Mes ant.", title: "Mes calendario anterior" },
];

export const AI_OUTPUT_TONES: { id: AiOutputToneId; label: string; title: string }[] = [
  { id: "whatsapp_corto", label: "WhatsApp", title: "Corto, directo y escaneable para WhatsApp" },
  { id: "ejecutivo", label: "Ejecutivo", title: "Balanceado y claro para cliente o informe" },
  { id: "profundo_interno", label: "Interno", title: "Análisis profundo y técnico para el equipo" },
];

export interface AiProviderMeta {
  id: AiProviderId;
  label: string;
  baseUrl: string;
  supportsQueryParam: boolean;
}

export const AI_PROVIDERS: AiProviderMeta[] = [
  {
    id: "chatgpt",
    label: "ChatGPT",
    baseUrl: "https://chatgpt.com/",
    supportsQueryParam: true,
  },
  {
    id: "claude",
    label: "Claude",
    baseUrl: "https://claude.ai/new",
    supportsQueryParam: true,
  },
  {
    id: "gemini",
    label: "Gemini",
    baseUrl: "https://gemini.google.com/app",
    supportsQueryParam: false,
  },
];

export interface AiPromptContextSections {
  strategy: boolean;
  meta: boolean;
  tiendanube: boolean;
  competitors: boolean;
  tasks: boolean;
  notes: boolean;
}

export const DEFAULT_AI_CONTEXT_SECTIONS: AiPromptContextSections = {
  strategy: false,
  meta: true,
  tiendanube: true,
  competitors: false,
  tasks: false,
  notes: false,
};

export const PRESET_DEFAULT_SECTIONS: Record<AiPromptPresetId, AiPromptContextSections> = {
  pauta_diagnostico: {
    strategy: false,
    meta: true,
    tiendanube: true,
    competitors: false,
    tasks: false,
    notes: false,
  },
  mejoras_proactivas: {
    strategy: false,
    meta: true,
    tiendanube: true,
    competitors: true,
    tasks: false,
    notes: false,
  },
  resumen_cliente: {
    strategy: false,
    meta: true,
    tiendanube: true,
    competitors: false,
    tasks: false,
    notes: false,
  },
  creativos_contenido: {
    strategy: true,
    meta: true,
    tiendanube: false,
    competitors: true,
    tasks: false,
    notes: false,
  },
  pregunta_libre: {
    strategy: false,
    meta: true,
    tiendanube: true,
    competitors: false,
    tasks: false,
    notes: false,
  },
  prep_reunion: {
    strategy: false,
    meta: true,
    tiendanube: true,
    competitors: false,
    tasks: true,
    notes: true,
  },
  informe_mensual: {
    strategy: false,
    meta: true,
    tiendanube: true,
    competitors: false,
    tasks: false,
    notes: false,
  },
  estrategia_kickoff: {
    strategy: true,
    meta: true,
    tiendanube: true,
    competitors: true,
    tasks: false,
    notes: false,
  },
};

export function getDefaultSectionsForPresets(
  presets: AiPromptPresetId[],
): AiPromptContextSections {
  const active = presets.length > 0 ? presets : ["pauta_diagnostico" as AiPromptPresetId];
  const merged: AiPromptContextSections = {
    strategy: false,
    meta: false,
    tiendanube: false,
    competitors: false,
    tasks: false,
    notes: false,
  };
  for (const id of active) {
    const def = PRESET_DEFAULT_SECTIONS[id] ?? DEFAULT_AI_CONTEXT_SECTIONS;
    merged.strategy = merged.strategy || def.strategy;
    merged.meta = merged.meta || def.meta;
    merged.tiendanube = merged.tiendanube || def.tiendanube;
    merged.competitors = merged.competitors || def.competitors;
    merged.tasks = merged.tasks || def.tasks;
    merged.notes = merged.notes || def.notes;
  }
  return merged;
}

export interface AiCompetitorPostSnapshot {
  mediaType?: string;
  caption?: string;
  publishedAt?: string;
  likesCount?: number;
  commentsCount?: number;
  viewsCount?: number;
  thumbnailUrl?: string;
  mediaUrl?: string;
  mediaUrls?: string[];
}

export interface AiCompetitorSnapshot {
  username: string;
  displayName?: string;
  posts?: AiCompetitorPostSnapshot[];
}

export interface AiTiendanubeSnapshot {
  connected: boolean;
  storeName?: string | null;
  currency?: string;
  roas: WebMetaRoasSummary | null;
}

export interface AiMetaChangeSnapshot {
  syncDate: string;
  entityLevel: string;
  entityName: string;
  changeKind: string;
  detail: string;
  actorName?: string | null;
}

export interface AiClientNoteSnapshot {
  body: string;
  authorName?: string;
  pinned?: boolean;
  createdAt?: string;
}

export interface AiReportPeriod {
  year: number;
  month: number; // 0-indexed (0 = Enero)
}

export interface AiClientPromptInput {
  client: Client;
  windowDays?: 7 | 30;
  windowPreset?: AiTimeWindowId;
  meta?: ClientMetaOverviewData | null;
  metaChanges?: AiMetaChangeSnapshot[];
  tiendanube?: AiTiendanubeSnapshot | null;
  competitors?: AiCompetitorSnapshot[];
  tasks?: TaskItem[];
  notes?: AiClientNoteSnapshot[];
  sections?: Partial<AiPromptContextSections>;
  extraNotes?: string;
  customQuestion?: string;
  tone?: AiOutputToneId;
  compact?: boolean;
  reportPeriod?: AiReportPeriod | null;
  referenceDate?: Date;
}

export interface AiPromptUserPrefs {
  provider: AiProviderId;
  windowDays: 7 | 30;
  windowPreset: AiTimeWindowId;
  preset: AiPromptPresetId;
  presets: AiPromptPresetId[];
  tone: AiOutputToneId;
  compact: boolean;
}

export const AI_PREFS_STORAGE_KEY = "companion:ai-prompt-prefs:v1";

export const DEFAULT_AI_USER_PREFS: AiPromptUserPrefs = {
  provider: "chatgpt",
  windowDays: 7,
  windowPreset: 7,
  preset: "pauta_diagnostico",
  presets: ["pauta_diagnostico"],
  tone: "ejecutivo",
  compact: false,
};

const VALID_PRESET_IDS = new Set<AiPromptPresetId>(AI_PROMPT_PRESETS.map((p) => p.id));
const VALID_TIME_WINDOWS = new Set<AiTimeWindowId>(AI_TIME_WINDOWS.map((w) => w.id));
const VALID_TONES = new Set<AiOutputToneId>(AI_OUTPUT_TONES.map((t) => t.id));

export function loadAiPromptPrefs(): AiPromptUserPrefs {
  if (typeof window === "undefined") return DEFAULT_AI_USER_PREFS;
  try {
    const raw = window.localStorage.getItem(AI_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_AI_USER_PREFS;
    const parsed = JSON.parse(raw) as Partial<AiPromptUserPrefs>;
    const provider: AiProviderId =
      parsed.provider === "chatgpt" ||
      parsed.provider === "claude" ||
      parsed.provider === "gemini"
        ? parsed.provider
        : DEFAULT_AI_USER_PREFS.provider;
    const windowDays: 7 | 30 = parsed.windowDays === 30 ? 30 : 7;
    const windowPreset: AiTimeWindowId =
      parsed.windowPreset !== undefined && VALID_TIME_WINDOWS.has(parsed.windowPreset)
        ? parsed.windowPreset
        : windowDays;
    const preset: AiPromptPresetId =
      parsed.preset !== undefined && VALID_PRESET_IDS.has(parsed.preset)
        ? parsed.preset
        : DEFAULT_AI_USER_PREFS.preset;
    const rawPresets = Array.isArray(parsed.presets)
      ? parsed.presets.filter((id): id is AiPromptPresetId => VALID_PRESET_IDS.has(id))
      : [];
    const presets: AiPromptPresetId[] =
      rawPresets.length > 0 ? Array.from(new Set(rawPresets)) : [preset];
    const tone: AiOutputToneId =
      parsed.tone !== undefined && VALID_TONES.has(parsed.tone)
        ? parsed.tone
        : DEFAULT_AI_USER_PREFS.tone;
    const compact = Boolean(parsed.compact);
    return { provider, windowDays, windowPreset, preset: presets[0]!, presets, tone, compact };
  } catch {
    return DEFAULT_AI_USER_PREFS;
  }
}

export function saveAiPromptPrefs(partial: Partial<AiPromptUserPrefs>): void {
  if (typeof window === "undefined") return;
  try {
    const current = loadAiPromptPrefs();
    const next: AiPromptUserPrefs = {
      ...current,
      ...partial,
    };
    window.localStorage.setItem(AI_PREFS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignorar errores de cuota o modo privado
  }
}

/** Límite conservador de largo de URL para pasar el prompt por query string sin truncar en navegadores/proxies. */
export const MAX_PROMPT_URL_LENGTH = 6000;
