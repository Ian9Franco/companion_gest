import type { Workflow } from "./taskWorkflow";

import { ProfileIconId } from "@/components/ui/ProfileIcon";

/**
 * Tipos de dominio y paletas visuales de companion_gest (Flavor: Palo Alto).
 */

export type PaletteKey =
  | "amber"
  | "rose"
  | "sage"
  | "lavender"
  | "peach"
  | "violet"
  | "sky"
  | "stone";

export interface PaletteTokens {
  bg: string;
  motif: string;
  accent: string;
  glow: string;
  textOnPastel: string;
}

export const CLIENT_PALETTES: Record<PaletteKey, PaletteTokens> = {
  amber: {
    bg: "#FCE694",
    motif: "#EED06B",
    accent: "#F59E0B",
    glow: "rgba(245, 158, 11, 0.34)",
    textOnPastel: "#452E04",
  },
  rose: {
    bg: "#F6C8E4",
    motif: "#E5A7CD",
    accent: "#EC4899",
    glow: "rgba(236, 72, 153, 0.30)",
    textOnPastel: "#4A1533",
  },
  sage: {
    bg: "#B3C48A",
    motif: "#95A86A",
    accent: "#22C55E",
    glow: "rgba(34, 197, 94, 0.30)",
    textOnPastel: "#1B2E0D",
  },
  lavender: {
    bg: "#C3D7F7",
    motif: "#9FBCEB",
    accent: "#3B82F6",
    glow: "rgba(59, 130, 246, 0.32)",
    textOnPastel: "#102A54",
  },
  peach: {
    bg: "#FAD4C0",
    motif: "#EBB498",
    accent: "#F97316",
    glow: "rgba(249, 115, 22, 0.30)",
    textOnPastel: "#4A1E05",
  },
  violet: {
    bg: "#E5DEFF",
    motif: "#C7B8FF",
    accent: "#6D28D9",
    glow: "rgba(109, 40, 217, 0.32)",
    textOnPastel: "#2B1059",
  },
  sky: {
    bg: "#BAE6FD",
    motif: "#7DD3FC",
    accent: "#0284C7",
    glow: "rgba(2, 132, 199, 0.30)",
    textOnPastel: "#0C4A6E",
  },
  stone: {
    bg: "#E7E5E4",
    motif: "#D6D3D1",
    accent: "#57534E",
    glow: "rgba(87, 83, 78, 0.24)",
    textOnPastel: "#292524",
  },
};

export const INDUSTRY_PALETTE_MAP: Record<string, PaletteKey> = {
  "Gastronomía": "peach",
  "Indumentaria": "rose",
  "Salud": "sage",
  "Propiedades": "amber",
  "Arquitectura & Diseño": "lavender",
  "E-Commerce": "violet",
  "Tecnología & Fintech": "sky",
  "Otros": "stone",
};

const PALETTE_CYCLE: PaletteKey[] = [
  "peach",
  "rose",
  "sage",
  "amber",
  "lavender",
  "violet",
  "sky",
];

/** Devuelve la paleta predefinida correspondiente a un rubro (determinista también para rubros nuevos). */
export function getPaletteForIndustry(industryCategory?: string): PaletteKey {
  const clean = (industryCategory ?? "").trim();
  if (!clean) return "stone";
  const mapped = INDUSTRY_PALETTE_MAP[clean];
  if (mapped) return mapped;
  let hash = 0;
  for (let i = 0; i < clean.length; i += 1) {
    hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
  }
  return PALETTE_CYCLE[hash % PALETTE_CYCLE.length] ?? "lavender";
}

export function getIndustryPaletteTokens(industryCategory?: string): PaletteTokens {
  return CLIENT_PALETTES[getPaletteForIndustry(industryCategory)];
}

export interface CommissionRates {
  pub: number;
  dis: number;
  vid: number;
  /** Tipos de trabajo adicionales del planificador/tareas */
  flyer?: number;
  carrusel?: number;
  mailing?: number;
  /** Desarrollo de Web (tareas de tipo Web) */
  webDev?: number;
  otro?: number;
  /** Tarifas base para servicios recurrentes asignados a clientes */
  webMaint?: number;
  marketing?: number;
  serviceDefault?: number;
}

export function normalizeCommissionRates(raw?: Partial<CommissionRates> | Record<string, unknown> | null): CommissionRates {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    pub: Number(r.pub) || 0,
    dis: Number(r.dis) || 0,
    vid: Number(r.vid) || 0,
    flyer: Number(r.flyer) || 0,
    carrusel: Number(r.carrusel) || 0,
    mailing: Number(r.mailing) || 0,
    webDev: Number(r.webDev) || 0,
    otro: Number(r.otro) || 0,
    webMaint: Number(r.webMaint) || 0,
    marketing: Number(r.marketing) || 0,
    serviceDefault: Number(r.serviceDefault) || 0,
  };
}

export const CLIENT_SERVICE_TYPES = [
  "Mantenimiento Web",
  "Desarrollo Web",
  "Marketing Digital",
  "Publicación en Redes",
  "Mailing / Email Marketing",
  "YouTube + Google Ads",
  "Meta Ads (IG / FB)",
  "SEO & Analytics",
  "Branding & Diseño",
  "Producción Audiovisual",
  "Otro servicio",
] as const;

export type ClientServiceType = (typeof CLIENT_SERVICE_TYPES)[number];

export const CLIENT_SERVICE_FREQUENCIES = [
  { id: "mensual", label: "Mensual" },
  { id: "quincenal", label: "Quincenal" },
  { id: "semanal", label: "Semanal" },
  { id: "trimestral", label: "Trimestral" },
  { id: "unico", label: "Pago único / Proyecto" },
  { id: "personalizada", label: "Personalizada" },
] as const;

export type ClientServiceFrequency =
  (typeof CLIENT_SERVICE_FREQUENCIES)[number]["id"];

export interface ClientServiceItem {
  id: string;
  type: ClientServiceType;
  /** Nombre o detalle personalizado opcional (ej. "Mantenimiento WordPress + Backups") */
  customLabel?: string;
  frequency: ClientServiceFrequency;
  /** Texto libre cuando frequency === "personalizada" (ej. "2 veces por semana") */
  customFrequency?: string;
  /** Comisión / honorario mensual personalizado en ARS para este servicio en este cliente */
  monthlyRate?: number;
  active: boolean;
  notes?: string;
}

export function formatServiceFrequency(service: Pick<ClientServiceItem, "frequency" | "customFrequency">): string {
  if (service.frequency === "personalizada" && service.customFrequency?.trim()) {
    return service.customFrequency.trim();
  }
  return (
    CLIENT_SERVICE_FREQUENCIES.find((f) => f.id === service.frequency)?.label ??
    "Mensual"
  );
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  /** Gmail/Google opcional para invitaciones Meet; si falta, se usa `email` */
  meetEmail?: string;
  role: string;
  /** Permiso en la plataforma: 'admin' o 'member' */
  appRole?: "admin" | "member";
  /** Marca perfiles automatizados / Agentes IA (ej. HAL) */
  isAgent?: boolean;
  /** Tarifas unitarias de comisiones (solo activo en flavor Fanger) */
  commissionRates?: CommissionRates;
  icon: ProfileIconId;
  color: string;
  /** Imagen de perfil comprimida (WebP 128x128) compartida en Supabase */
  avatarUrl?: string;
  status: "online" | "offline" | "focus" | "meeting";
  /** Última vez activo en línea (ISO timestamp desde profiles.last_seen_at) */
  lastSeenAt?: string;
  anydeskId?: string;
  /** Usuario para iniciar sesión (sin @); único en la plataforma */
  username?: string;
}

/** Dirección para invitaciones Meet (fallback al email de login). */
export function meetInviteEmailFor(member: Pick<TeamMember, "meetEmail" | "email">): string {
  return member.meetEmail?.trim() || member.email?.trim() || "";
}

export type AppSection =
  | "general"
  | "planner"
  | "clients"
  | "tasks"
  | "resources"
  | "team"
  | "commissions";

export interface AuditEntry {
  id: string;
  section: AppSection;
  actorName: string;
  action: string;
  target: string;
  detail: string;
  timestamp: string;
}

export interface ClientContact {
  id: string;
  label: string; // Ej. "Dueño", "Encargado Local Centro"
  phone: string;
  email?: string;
}

export interface AdsTrackingEntry {
  id: string;
  channel: "Meta Ads" | "Google Ads" | "Mailing" | "YouTube" | "TikTok Ads";
  period: string;
  spend: string;
  notes: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface WebChangelogEntry {
  id: string;
  date: string;
  version: string;
  summary: string;
  previousSummary?: string;
  author: string;
  updatedAt?: string;
  updatedBy?: string;
}

export const CUSTOM_TAB_STRUCTURE_SECTIONS = [
  { id: "campaigns", label: "Campañas" },
  { id: "manualAds", label: "Grupos / Anuncios" },
  { id: "keywords", label: "Keywords" },
  { id: "audiences", label: "Públicos" },
] as const;

export type CustomTabStructureSectionId =
  (typeof CUSTOM_TAB_STRUCTURE_SECTIONS)[number]["id"];

export const GOOGLE_ADS_CAMPAIGN_TYPES = [
  "Search",
  "Performance Max",
  "Display",
  "YouTube",
  "Shopping",
  "Demand Gen",
  "Otro",
] as const;

export type GoogleAdsCampaignType = (typeof GOOGLE_ADS_CAMPAIGN_TYPES)[number];

export interface CustomTabManualCampaign {
  id: string;
  name: string;
  type: GoogleAdsCampaignType | string;
  status: "activa" | "pausada" | "borrador";
  dailyBudget?: string;
  monthlyBudget?: string;
  notes?: string;
}

export interface CustomTabManualAd {
  id: string;
  campaignId?: string;
  name: string;
  headlines?: string;
  descriptions?: string;
  finalUrl?: string;
  status: "activo" | "pausado" | "borrador";
}

export type CustomTabKeywordMatchType = "broad" | "phrase" | "exact";

export interface CustomTabManualKeyword {
  id: string;
  keyword: string;
  matchType: CustomTabKeywordMatchType;
  negative?: boolean;
  notes?: string;
}

export interface CustomTabStructured {
  enabledSections?: CustomTabStructureSectionId[];
  campaigns?: CustomTabManualCampaign[];
  manualAds?: CustomTabManualAd[];
  keywords?: CustomTabManualKeyword[];
  audiences?: ClientAudience[];
}

export interface CustomDossierTab {
  id: string;
  title: string;
  content: string;
  structured?: CustomTabStructured;
}

export const INDUSTRY_CATEGORIES = [
  "Gastronomía",
  "Indumentaria",
  "Salud",
  "Propiedades",
  "Arquitectura & Diseño",
  "E-Commerce",
  "Tecnología & Fintech",
  "Otros",
] as const;

export type IndustryCategory = string;

export const MESSAGE_TEMPLATE_CHANNELS = [
  "WhatsApp + IG DM",
  "WhatsApp",
  "IG DM",
  "Email",
  "Checkout",
  "Web",
] as const;

export type MessageTemplateChannel = (typeof MESSAGE_TEMPLATE_CHANNELS)[number];

export interface ClientMessageTemplateFaq {
  id: string;
  question: string;
  autoReply?: string;
}

/** Enlace reutilizable (mesas, públicas, etc.) referenciado en plantillas con {{slot:clave}}. */
export interface ClientPublishLinkSlot {
  id: string;
  key: string;
  label: string;
  url: string;
}

/** Horario e instructivo recurrentes por día de la semana (0=domingo … 6=sábado). */
export interface ClientPublicationPreset {
  id: string;
  name: string;
  weekdays: number[];
  startTime: string;
  endTime?: string;
  internalNotes: string;
  notes?: string;
  platforms?: PublishPlatform[];
  /** Tipo de pieza (Reel, Video, Flyer…) al crear desde el preset */
  contentType?: ContentType;
  /** Se concatena tras la fecha en el título (ej. Clip_Mamba-V1.0) */
  referenceSuffix?: string;
  /** Carpeta local por defecto al crear una entrada con este preset */
  localPath?: string;
}

export interface ClientMessageTemplate {
  id: string;
  name: string;
  channel: MessageTemplateChannel;
  /** Campaña o evento al que pertenece (ej. "20% OFF + 3 cuotas", "Hot Sale") */
  campaignOrEvent?: string;
  trigger: string;
  subject?: string;
  body: string;
  /** Preguntas frecuentes sugeridas (hasta 80 caracteres en Meta Ads) + respuesta automática opcional */
  faqs?: ClientMessageTemplateFaq[];
  variables: string[];
  active: boolean;
}

export const AUDIENCE_TYPES = [
  { id: "amplio", label: "Amplio" },
  { id: "intereses", label: "Intereses" },
  { id: "custom", label: "Custom" },
  { id: "lookalike", label: "Lookalike" },
  { id: "guardado", label: "Guardado" },
] as const;

export type AudienceType = (typeof AUDIENCE_TYPES)[number]["id"];

export interface ClientAudience {
  id: string;
  name: string;
  type: AudienceType;
  locations: string;
  ageRange: string;
  genders: string;
  interests: string;
  exclusions: string;
  placements: string;
  advantagePlus: boolean;
  notes?: string;
}

export interface ClientAdResults {
  period: string;
  spend?: string;
  impressions?: string;
  clicks?: string;
  ctr?: string;
  purchases?: string;
  costPerPurchase?: string;
  roas?: string;
  messages?: string;
  leads?: string;
  costPerLead?: string;
  costPerMessage?: string;
  /** Etiqueta legible según objetivo (mensajes, leads, compras, etc.) */
  resultsLabel?: string;
  resultsCount?: string;
}

export const AD_FORMATS = [
  "Imagen",
  "Video",
  "Carrusel",
  "Catálogo",
  "Colección",
  "Otro",
] as const;

export type ClientAdFormat = (typeof AD_FORMATS)[number];

export interface ClientAdMessageTemplate {
  /** Nombre o título de la plantilla guardada (si Meta lo expone) */
  name?: string;
  /** ID del flujo / plantilla en Meta (si está disponible) */
  id?: string;
  /** Texto de bienvenida / saludo prearmado */
  text?: string;
  /** Preguntas frecuentes o respuestas rápidas */
  iceBreakers?: string[];
  /** Canal detectado: whatsapp, instagram o messenger */
  source?: "whatsapp" | "instagram" | "messenger";
}

export interface ClientAd {
  id: string;
  name: string;
  format: ClientAdFormat;
  primaryText: string;
  headline: string;
  cta: string;
  url: string;
  utmParams: string;
  status: "activo" | "pausado" | "borrador";
  results?: ClientAdResults;
  /** Meta ad id — usado por sync automático para emparejar */
  externalId?: string;
  /** true si el registro proviene o se actualiza desde Meta Ads */
  metaSynced?: boolean;
  /** Ya no aparece en Meta pero se conserva en el dossier */
  metaAbsent?: boolean;
  /** Fecha de creación en Meta Ads (ISO) */
  createdTime?: string;
  notes?: string;
  creativeThumbnailUrl?: string;
  creativeImageUrl?: string;
  /** ID del creative en Meta — para refrescar miniatura vía API */
  metaCreativeId?: string;
  /** Valor crudo `effective_status` de Meta (entrega / errores) */
  metaEffectiveStatus?: string;
  /** Plantilla de mensaje detectada en `object_story_spec.page_welcome_message` */
  messageTemplate?: ClientAdMessageTemplate;
  /** Todas las URLs de destino detectadas (carruseles / Advantage+ / asset_feed_spec) */
  destinationUrls?: string[];
}

export interface ClientAdSetGeoLocations {
  countries?: string[];
  regions?: string[];
  cities?: string[];
  zips?: string[];
  customLocations?: Array<{
    name?: string;
    latitude?: number;
    longitude?: number;
    radius?: number;
    distanceUnit?: string;
  }>;
  locationTypes?: string[];
}

export interface ClientAdSetGeoTargeting {
  ageMin?: number;
  ageMax?: number;
  genders?: number[];
  included?: ClientAdSetGeoLocations;
  excluded?: ClientAdSetGeoLocations;
}

export interface ClientAdSet {
  id: string;
  name: string;
  audienceId?: string;
  audienceLabel?: string;
  /** Segmentación geográfica detallada (incluye provincias, ciudades, radios y exclusiones) */
  geoTargeting?: ClientAdSetGeoTargeting;
  dailyBudget?: string;
  status: "activo" | "pausado";
  ads: ClientAd[];
  externalId?: string;
  metaSynced?: boolean;
  metaAbsent?: boolean;
  createdTime?: string;
  notes?: string;
  /** Métricas agregadas 7d desde sync Meta (solo lectura) */
  metaSevenDaySpend?: string;
  metaSevenDayPurchases?: string;
  metaSevenDayMessages?: string;
  metaSevenDayLeads?: string;
  metaSevenDayRoas?: string;
  metaEffectiveStatus?: string;
}

export interface ClientCampaign {
  id: string;
  name: string;
  channel: "Meta Ads" | "Google Ads" | "Mailing" | "YouTube" | "TikTok Ads";
  monthlyBudget: string;
  status: "activa" | "pausada";
  /** Campos extendidos para gestión estructurada de Meta Ads / Performance */
  externalId?: string;
  objective?: string;
  dailyBudget?: string;
  startDate?: string;
  endDate?: string;
  adSets?: ClientAdSet[];
  metaSynced?: boolean;
  metaAbsent?: boolean;
  createdTime?: string;
  /** Gasto agregado (últimos 7 días) — solo lectura desde sync */
  metaSevenDaySpend?: string;
  /** Compras agregadas (últimos 7 días) — solo lectura desde sync */
  metaSevenDayPurchases?: string;
  metaSevenDayMessages?: string;
  metaSevenDayLeads?: string;
  metaSevenDayRoas?: string;
  notes?: string;
  metaEffectiveStatus?: string;
}

export interface ClientStructuredBudget {
  totalAmount?: number;
  currency: "ARS" | "USD" | "EUR";
  fromDate?: string;
  toDate?: string;
  dailyAmount?: number;
  spentToDate?: number;
  dataDate?: string;
  confirmed: boolean;
  notes?: string;
}

export interface ClientTrackingLink {
  id: string;
  label: string;
  url: string;
  source: string;
  medium: string;
  campaign: string;
}

export interface ClientIntegrations {
  businessId?: string;
  adAccountId?: string;
  pixelId?: string;
  catalogId?: string;
  verifiedDomain?: string;
  tiendanubeStoreId?: string;
}

export function buildTrackedUrl(link: Pick<ClientTrackingLink, "url" | "source" | "medium" | "campaign">): string {
  const raw = link.url.trim();
  if (!raw) return "";
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (link.source.trim()) u.searchParams.set("utm_source", link.source.trim());
    if (link.medium.trim()) u.searchParams.set("utm_medium", link.medium.trim());
    if (link.campaign.trim()) u.searchParams.set("utm_campaign", link.campaign.trim());
    return u.toString();
  } catch {
    const params = [
      link.source.trim() ? `utm_source=${encodeURIComponent(link.source.trim())}` : "",
      link.medium.trim() ? `utm_medium=${encodeURIComponent(link.medium.trim())}` : "",
      link.campaign.trim() ? `utm_campaign=${encodeURIComponent(link.campaign.trim())}` : "",
    ].filter(Boolean);
    if (params.length === 0) return raw;
    return `${raw}${raw.includes("?") ? "&" : "?"}${params.join("&")}`;
  }
}

export interface BudgetChangeEntry {
  id: string;
  target: string;
  previousValue: string;
  newValue: string;
  changedBy: string;
  changedAt: string;
}

export interface ClientWebsiteLink {
  id: string;
  label: string;
  url: string;
}

export interface ClientPlatformLink {
  id: string;
  platform: string;
  label?: string;
  url: string;
}

export interface ClientDossier {
  contacts: ClientContact[];
  locations: string[];
  /** Sitios web adicionales además del sitio principal */
  websites?: ClientWebsiteLink[];
  /** Perfiles de redes sociales y plataformas (IG, FB, LinkedIn, Brevo, Tokko, etc.) */
  socialLinks?: ClientPlatformLink[];
  responseProtocol: string;
  brief: string;
  communicationStrategy: string;
  activePromos: string;
  /** Lo que el cliente invierte en pauta y producción, al margen del fee de la agencia. */
  marketingBudget: string;
  /** Lo que cobra la agencia (Palo Alto, Fanger, etc.) por el servicio de ese cliente. */
  serviceFee?: string;
  /** Servicios contratados por el cliente con frecuencia y comisión personalizable */
  services?: ClientServiceItem[];
  /** Presupuesto de pauta estructurado (reemplaza/complementa el texto libre de marketingBudget) */
  budget?: ClientStructuredBudget;
  /** Plantillas de mensajes multicanal (Email, WhatsApp, IG DM, Checkout, Web) */
  messageTemplates?: ClientMessageTemplate[];
  /** Enlaces copiables para publicaciones ({{slot:publicas}}, etc.) */
  publishLinkSlots?: ClientPublishLinkSlot[];
  /** Horarios e instructivos recurrentes del planificador por cliente */
  publicationPresets?: ClientPublicationPreset[];
  /** Si está activo, al guardar presets se generan borradores faltantes del mes visible. */
  plannerAutoCreateDrafts?: boolean;
  /** Públicos y segmentaciones (Meta Ads / Google Ads) */
  audiences?: ClientAudience[];
  /** Links con parámetros UTM listos para copiar */
  trackingLinks?: ClientTrackingLink[];
  /** IDs técnicos e integraciones (Meta Business, Pixel, Catálogo, Tiendanube) */
  integrations?: ClientIntegrations;
  /** URL de foto de perfil del cliente (traída desde Meta/Instagram o cargada manualmente). */
  avatarUrl?: string;
  /** Última vez que el cron de Meta actualizó campañas/conjuntos/anuncios en este dossier */
  metaCampaignsLastSyncedAt?: string;
  activeCampaigns: ClientCampaign[];
  budgetChangelog: BudgetChangeEntry[];
  adsTracking: AdsTrackingEntry[];
  webChangelog: WebChangelogEntry[];
  customTabs: CustomDossierTab[];
}

export interface Client {
  id: string;
  name: string;
  industry: string;
  industryCategory: IndustryCategory;
  palette: PaletteKey;
  nextMilestone: string;
  websiteUrl?: string;
  memberIds: string[];
  description: string;
  dossier: ClientDossier;
  archivedAt?: string | null;
}

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export type TaskStatus =
  | "borrador"
  | "a_planificar"
  | "planificada"
  | "en_progreso"
  | "en_revision"
  | "completada"
  | "descartada"
  | "finalizada";

export const TASK_STATUS_META: Record<
  TaskStatus,
  { label: string; bg: string; fg: string; dot: string }
> = {
  borrador: {
    label: "Borrador",
    bg: "#E0F2FE",
    fg: "#0369A1",
    dot: "#0EA5E9",
  },
  a_planificar: {
    label: "A planificar",
    bg: "#F2EFE9",
    fg: "#5C5A55",
    dot: "#9A968E",
  },
  planificada: {
    label: "Planificada",
    bg: "#E5DEFF",
    fg: "#4C1D95",
    dot: "#6D28D9",
  },
  en_progreso: {
    label: "En progreso",
    bg: "#C3D7F7",
    fg: "#1E3A8A",
    dot: "#3B82F6",
  },
  en_revision: {
    label: "En revisión",
    bg: "#FCE694",
    fg: "#78350F",
    dot: "#F59E0B",
  },
  completada: {
    label: "Completada",
    bg: "#DCFCE7",
    fg: "#14532D",
    dot: "#22C55E",
  },
  descartada: {
    label: "Descartada",
    bg: "#FAD4C0",
    fg: "#7C2D12",
    dot: "#EF4444",
  },
  finalizada: {
    label: "Finalizada",
    bg: "#E7E5E4",
    fg: "#44403C",
    dot: "#78716C",
  },
};

export type TaskPriority = "alta" | "media" | "baja";

export const TASK_PRIORITIES: TaskPriority[] = ["alta", "media", "baja"];

export const TASK_PRIORITY_META: Record<
  TaskPriority,
  { label: string; rank: number; bg: string; fg: string; dot: string }
> = {
  alta: {
    label: "Alta",
    rank: 0,
    bg: "#FEE2E2",
    fg: "#991B1B",
    dot: "#EF4444",
  },
  media: {
    label: "Media",
    rank: 1,
    bg: "#FEF3C7",
    fg: "#92400E",
    dot: "#F59E0B",
  },
  baja: {
    label: "Baja",
    rank: 2,
    bg: "#E0F2FE",
    fg: "#075985",
    dot: "#0EA5E9",
  },
};

/** Normaliza prioridades legadas ("normal" → "baja") y aplica "media" por defecto. */
export function normalizeTaskPriority(value: unknown): TaskPriority {
  if (value === "alta" || value === "media" || value === "baja") return value;
  if (value === "normal") return "baja";
  return "media";
}

/** Ordena tareas por prioridad (Alta → Media → Baja) y luego de más nueva a más vieja. */
export function compareTasksByPriorityAndDate(
  a: Pick<TaskItem, "priority" | "createdAt" | "planYear" | "planMonth" | "planDay" | "id">,
  b: Pick<TaskItem, "priority" | "createdAt" | "planYear" | "planMonth" | "planDay" | "id">
): number {
  const rankA = TASK_PRIORITY_META[normalizeTaskPriority(a.priority)].rank;
  const rankB = TASK_PRIORITY_META[normalizeTaskPriority(b.priority)].rank;
  if (rankA !== rankB) return rankA - rankB;

  const tsA = a.createdAt ? Date.parse(a.createdAt) : NaN;
  const tsB = b.createdAt ? Date.parse(b.createdAt) : NaN;
  if (!Number.isNaN(tsA) && !Number.isNaN(tsB) && tsA !== tsB) {
    return tsB - tsA;
  }
  if (!Number.isNaN(tsA) && Number.isNaN(tsB)) return -1;
  if (Number.isNaN(tsA) && !Number.isNaN(tsB)) return 1;

  const planA = Date.UTC(a.planYear || 0, a.planMonth || 0, a.planDay || 1);
  const planB = Date.UTC(b.planYear || 0, b.planMonth || 0, b.planDay || 1);
  if (planA !== planB) return planB - planA;

  return b.id.localeCompare(a.id);
}

export const RESOURCE_CATEGORIES = [
  "Procedimientos",
  "Soluciones",
  "IA",
  "Tips",
  "Links útiles",
  "Incidentes frecuentes",
  "Meta Ads",
  "Google Ads",
  "Ecommerce",
] as const;

export interface ResourceItem {
  id: string;
  clientId?: string;
  taskId?: string;
  title: string;
  description: string;
  kind: "tool" | "doc" | "forum" | "report" | "video" | "figma" | "meet" | "drive" | "github";
  url: string;
  /** 'link' = recurso externo; 'sop' = artículo/guía interna */
  entryType?: "link" | "sop";
  /** Contenido largo (markdown/texto) para artículos SOP */
  content?: string;
  /** Etiquetas múltiples de categoría */
  categories?: string[];
  /** Fijado en la parte superior */
  pinned?: boolean;
  /** UUID del usuario autor en `profiles` */
  createdBy?: string;
  updatedAt: string;
}

export interface ResourceComment {
  id: string;
  resourceId: string;
  authorId: string;
  body: string;
  createdAt: string;
}

export type ContentType =
  | "Flyer"
  | "Foto"
  | "Video"
  | "Diseño"
  | "Carrusel"
  | "Álbum"
  | "Carta"
  | "Emailing"
  | "Web"
  | "Reel"
  | "Historia"
  | "Infografía"
  | "Anuncio"
  | "Podcast"
  | "Presentación"
  | "Logo"
  | "Otro";

export const CONTENT_TYPES: ContentType[] = [
  "Flyer",
  "Foto",
  "Video",
  "Diseño",
  "Carrusel",
  "Álbum",
  "Carta",
  "Emailing",
  "Web",
  "Reel",
  "Historia",
  "Infografía",
  "Anuncio",
  "Podcast",
  "Presentación",
  "Logo",
  "Otro",
];

export type PublishPlatform = "IG" | "IH" | "FB" | "TT" | "LI" | "YT" | "EM" | "X";

export const PUBLISH_PLATFORMS: { id: PublishPlatform; label: string }[] = [
  { id: "IG", label: "IG Feed" },
  { id: "IH", label: "IG Historia" },
  { id: "FB", label: "Facebook" },
  { id: "TT", label: "TikTok" },
  { id: "LI", label: "LinkedIn" },
  { id: "YT", label: "YouTube" },
  { id: "EM", label: "Email" },
  { id: "X", label: "X / Threads" },
];

export type PlatformPublishStatus = "pendiente" | "programado" | "publicado";

export const PLATFORM_STATUS_META: Record<
  PlatformPublishStatus,
  { label: string; bg: string; fg: string; border: string }
> = {
  pendiente: {
    label: "A realizar",
    bg: "#FEE2E2",
    fg: "#991B1B",
    border: "#EF4444",
  },
  programado: {
    label: "Programado",
    bg: "#FFEDD5",
    fg: "#9A3412",
    border: "#F97316",
  },
  publicado: {
    label: "Publicado",
    bg: "#DCFCE7",
    fg: "#166534",
    border: "#22C55E",
  },
};

export type WorkItemType = "task" | "publication";

export interface TaskItem extends Workflow {
  id: string;
  /** Vacío ("") cuando es tarea interna/personal sin cliente asignado */
  clientId: string;
  /** 'task' = tarea operativa (no va al Planificador ni PDF); 'publication' = entregable/publicación del Planificador */
  itemType?: WorkItemType;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  /** Servicio de agencia */
  category: string;
  /** Tipo de contenido para cotización/informe mensual */
  contentType: ContentType;
  /** Plataformas donde se publica */
  platforms: PublishPlatform[];
  /** Estado independiente por plataforma (A realizar / Programado / Publicado) */
  platformStatuses?: Partial<Record<PublishPlatform, PlatformPublishStatus>>;
  /** Contadores de producción (Publicaciones / Diseños / Videos) */
  pubCount?: number;
  disCount?: number;
  vidCount?: number;
  /** Porcentaje de avance opcional (0..100) */
  progress?: number;
  /** Notas visibles para el cliente / informe */
  notes: string;
  /** Notas internas del equipo */
  internalNotes: string;
  /** Año, mes (0..11) y día del mes (1..31) */
  planYear: number;
  planMonth: number;
  planDay: number;
  dayIndex: number;
  durationDays: number;
  startTime: string;
  endTime: string;
  dueDate: string;
  assigneeIds: string[];
  /** Mapa memberId -> userId de quien agregó a ese participante a la tarea */
  assignedBy?: Record<string, string>;
  createdBy: string;
  /** Fecha/hora ISO de creación para ordenar de más nueva a más vieja */
  createdAt?: string;
  subtasks: Subtask[];
  tags: string[];
  localPaths?: string[];
  /** UUID del espacio y opcionalmente UUID del elemento, sin URL ni nombre. */
  driveRefs?: string[];
  hasMeeting?: boolean;
}

export interface ChatChannel {
  id: string;
  kind: "client" | "dm";
  name: string;
  clientId?: string;
  participantIds: string[];
  /** NULL/undefined = todos los miembros del equipo; array no vacío = solo los elegidos. */
  memberIds?: string[] | null;
  archivedAt?: string | null;
  archivedWithClient?: boolean;
  deletedAt?: string | null;
  createdBy?: string;
}

export interface TeamMessage {
  id: string;
  channelId: string;
  authorId: string;
  content: string;
  timestamp: string;
  /** ISO timestamp from the server, used to page and backfill. */
  createdAt?: string;
  sendState?: "sending" | "failed" | "sent";
  sendError?: string;
  linkedTaskId?: string;
  /** Mensaje original citado al responder */
  replyToId?: string;
  isMeetingInvite?: boolean;
  pendingSync?: boolean;
}

/** Mapa channelId -> { userId: lastReadAtIso } para confirmaciones de lectura en chat */
export type ChannelReadMap = Record<string, Record<string, string>>;

export interface ClientSavedNote {
  id: string;
  clientId: string;
  sourceChannelId: string;
  sourceMessageId?: string;
  authorId?: string;
  authorName: string;
  body: string;
  originalAt: string;
  createdAt: string;
  /** Clave de solapa ("general" | "contact" | "strategy" | "ads" | "changelog" | customTabId) */
  sectionKey?: string;
  pinned?: boolean;
}

export interface ClientDossierHistoryEntry {
  id: string;
  clientId: string;
  sectionLabel: string;
  authorId?: string;
  authorName: string;
  previousText: string;
  newText: string;
  createdAt: string;
}

export interface ClientMonthlyArchiveDeliverable {
  id: string;
  title: string;
  contentType: string;
  status: string;
  planDay: number;
  platforms: string[];
}

export interface ClientMonthlyArchive {
  id: string;
  clientId: string;
  periodYear: number;
  periodMonth: number;
  pubCount: number;
  disCount: number;
  vidCount: number;
  webCount: number;
  mailingCount: number;
  totalTasks: number;
  completedTasks: number;
  servicesSnapshot: ClientServiceItem[];
  deliverablesSnapshot: ClientMonthlyArchiveDeliverable[];
  archivedBy?: string;
  archivedAt: string;
}

export interface CommissionExtra {
  id: string;
  userId: string;
  clientId?: string;
  periodYear: number;
  periodMonth: number;
  title: string;
  amount: number;
  notes: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  actorId: string;
  kind: "task_assigned" | "team_message" | "status_change";
  title: string;
  body: string;
  href: string;
  createdAt: string;
  read: boolean;
}
