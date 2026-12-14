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
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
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

export interface CustomDossierTab {
  id: string;
  title: string;
  content: string;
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

export interface ClientCampaign {
  id: string;
  name: string;
  channel: "Meta Ads" | "Google Ads" | "Mailing" | "YouTube" | "TikTok Ads";
  monthlyBudget: string;
  status: "activa" | "pausada";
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

export type TaskPriority = "alta" | "media" | "normal";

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
  | "Video"
  | "Flyer"
  | "Diseño"
  | "Carrusel"
  | "Mailing"
  | "Web"
  | "Otro";

export const CONTENT_TYPES: ContentType[] = [
  "Video",
  "Flyer",
  "Diseño",
  "Carrusel",
  "Mailing",
  "Web",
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

export interface TaskItem {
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
  subtasks: Subtask[];
  tags: string[];
  localPaths?: string[];
  hasMeeting?: boolean;
}

export interface ChatChannel {
  id: string;
  kind: "client" | "dm";
  name: string;
  clientId?: string;
  participantIds: string[];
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
