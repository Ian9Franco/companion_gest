import {
  TASK_PRIORITY_META,
  TASK_STATUS_META,
  compareTasksByPriorityAndDate,
  formatServiceFrequency,
  normalizeTaskPriority,
  type Client,
  type ClientAd,
  type TaskItem,
} from "@/lib/types";
import type { ClientMetaOverviewData } from "@/lib/meta/useClientMetaOverview";
import type { WebMetaRoasSummary } from "@/lib/meta/webMetaRoas";
import { isMetaCampaignCompleted } from "@/lib/meta/campaignDeliveryFilters";

export type AiPromptPresetId =
  | "pauta_diagnostico"
  | "resumen_cliente"
  | "creativos_contenido";
export type AiProviderId = "chatgpt" | "claude" | "gemini";

export interface AiPromptPresetMeta {
  id: AiPromptPresetId;
  label: string;
  shortLabel: string;
  description: string;
}

export const AI_PROMPT_PRESETS: AiPromptPresetMeta[] = [
  {
    id: "pauta_diagnostico",
    label: "Diagnóstico de pauta",
    shortLabel: "Diagnóstico",
    description:
      "Evalúa ROAS real vs Meta, pacing, cambios recientes, top anuncios y propone próximos pasos accionables.",
  },
  {
    id: "resumen_cliente",
    label: "Resumen para el cliente",
    shortLabel: "Resumen cliente",
    description:
      "Redacta un reporte listo para WhatsApp o mail con métricas en lenguaje de negocio, avances y próximos pasos.",
  },
  {
    id: "creativos_contenido",
    label: "Ideas de creativos y contenido",
    shortLabel: "Creativos",
    description:
      "Cruza competidores, promos activas, estrategia y mejores anuncios para proponer ángulos, hooks y formatos.",
  },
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
  strategy: true,
  meta: true,
  tiendanube: true,
  competitors: true,
  tasks: true,
  notes: true,
};

export interface AiCompetitorPostSnapshot {
  mediaType?: string;
  caption?: string;
  publishedAt?: string;
  likesCount?: number;
  commentsCount?: number;
  viewsCount?: number;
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

export interface AiClientPromptInput {
  client: Client;
  windowDays: 7 | 30;
  meta?: ClientMetaOverviewData | null;
  metaChanges?: AiMetaChangeSnapshot[];
  tiendanube?: AiTiendanubeSnapshot | null;
  competitors?: AiCompetitorSnapshot[];
  tasks?: TaskItem[];
  notes?: AiClientNoteSnapshot[];
  sections?: Partial<AiPromptContextSections>;
  extraNotes?: string;
  referenceDate?: Date;
}

export interface AiPromptUserPrefs {
  provider: AiProviderId;
  windowDays: 7 | 30;
  preset: AiPromptPresetId;
}

export const AI_PREFS_STORAGE_KEY = "companion:ai-prompt-prefs:v1";

export const DEFAULT_AI_USER_PREFS: AiPromptUserPrefs = {
  provider: "chatgpt",
  windowDays: 7,
  preset: "pauta_diagnostico",
};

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
    const preset: AiPromptPresetId =
      parsed.preset === "pauta_diagnostico" ||
      parsed.preset === "resumen_cliente" ||
      parsed.preset === "creativos_contenido"
        ? parsed.preset
        : DEFAULT_AI_USER_PREFS.preset;
    return { provider, windowDays, preset };
  } catch {
    return DEFAULT_AI_USER_PREFS;
  }
}

export function saveAiPromptPrefs(partial: Partial<AiPromptUserPrefs>): void {
  if (typeof window === "undefined") return;
  try {
    const next: AiPromptUserPrefs = {
      ...loadAiPromptPrefs(),
      ...partial,
    };
    window.localStorage.setItem(AI_PREFS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignorar errores de cuota o modo privado
  }
}

/** Límite conservador de largo de URL para pasar el prompt por query string sin truncar en navegadores/proxies. */
export const MAX_PROMPT_URL_LENGTH = 6000;

function formatMoney(amount: number, currency = "ARS"): string {
  if (!Number.isFinite(amount)) return "—";
  try {
    return new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${Math.round(amount).toLocaleString("es-AR")}`;
  }
}

function formatNumber(n: number, maxDecimals = 0): string {
  if (!Number.isFinite(n)) return "—";
  return new Intl.NumberFormat("es-AR", {
    maximumFractionDigits: maxDecimals,
  }).format(n);
}

function formatPct(value: number | null | undefined, signed = false): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const prefix = signed && value > 0 ? "+" : "";
  return `${prefix}${value.toFixed(1)}%`;
}

function truncateText(text: string | undefined | null, maxLen: number): string {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function formatReferenceDate(date: Date): string {
  return date.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function parseLooseNumeric(raw?: string): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[^\d.,]/g, "");
  if (!cleaned) return 0;
  let normalized = cleaned;
  if (cleaned.includes(",") && cleaned.includes(".")) {
    normalized =
      cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")
        ? cleaned.replace(/\./g, "").replace(",", ".")
        : cleaned.replace(/,/g, "");
  } else if (cleaned.includes(",")) {
    const parts = cleaned.split(",");
    normalized = parts.length === 2 && parts[1].length <= 2 ? parts.join(".") : parts.join("");
  } else if (cleaned.includes(".")) {
    const parts = cleaned.split(".");
    if (parts.length > 1 && parts[parts.length - 1].length === 3 && parts.every((p) => p.length <= 3)) {
      normalized = parts.join("");
    }
  }
  const n = Number(normalized);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

interface ExtractedTopAd {
  ad: ClientAd;
  campaignName: string;
  spendNumeric: number;
  resultsNumeric: number;
}

export function extractTopAds(client: Client, limit = 5): ExtractedTopAd[] {
  const campaigns = (client.dossier.activeCampaigns ?? []).filter(
    (c) => !c.metaAbsent && !isMetaCampaignCompleted(c),
  );
  const collected: ExtractedTopAd[] = [];

  for (const camp of campaigns) {
    for (const adSet of camp.adSets ?? []) {
      if (adSet.metaAbsent) continue;
      for (const ad of adSet.ads ?? []) {
        if (ad.metaAbsent) continue;
        const spendNumeric = parseLooseNumeric(ad.results?.spend);
        const resultsNumeric =
          parseLooseNumeric(ad.results?.purchases) +
          parseLooseNumeric(ad.results?.messages) +
          parseLooseNumeric(ad.results?.leads) +
          parseLooseNumeric(ad.results?.resultsCount);
        if (spendNumeric <= 0 && resultsNumeric <= 0 && ad.status !== "activo") continue;
        collected.push({
          ad,
          campaignName: camp.name,
          spendNumeric,
          resultsNumeric,
        });
      }
    }
  }

  return collected
    .sort((a, b) => {
      if (b.spendNumeric !== a.spendNumeric) return b.spendNumeric - a.spendNumeric;
      if (b.resultsNumeric !== a.resultsNumeric) return b.resultsNumeric - a.resultsNumeric;
      const aActive = a.ad.status === "activo" ? 1 : 0;
      const bActive = b.ad.status === "activo" ? 1 : 0;
      return bActive - aActive;
    })
    .slice(0, limit);
}

function buildStrategySection(client: Client): string[] {
  const dossier = client.dossier;
  const lines: string[] = [];

  lines.push(`- Cliente: ${client.name}`);
  if (client.industry || client.industryCategory) {
    const rubro = [client.industryCategory, client.industry]
      .filter(Boolean)
      .filter((v, i, arr) => arr.indexOf(v) === i)
      .join(" · ");
    lines.push(`- Rubro: ${rubro}`);
  }
  if (client.websiteUrl?.trim()) {
    lines.push(`- Sitio web: ${client.websiteUrl.trim()}`);
  }
  if (client.nextMilestone?.trim()) {
    lines.push(`- Próximo hito: ${client.nextMilestone.trim()}`);
  }

  const activeServices = (dossier.services ?? []).filter((s) => s.active);
  if (activeServices.length > 0) {
    const summary = activeServices
      .map((s) => `${s.customLabel?.trim() || s.type} (${formatServiceFrequency(s)})`)
      .join(", ");
    lines.push(`- Servicios activos: ${summary}`);
  }

  const brief = truncateText(dossier.brief || client.description, 420);
  if (brief) lines.push(`- Brief / contexto: ${brief}`);

  const strategy = truncateText(dossier.communicationStrategy, 360);
  if (strategy) lines.push(`- Estrategia de comunicación: ${strategy}`);

  const promos = truncateText(dossier.activePromos, 280);
  if (promos) lines.push(`- Promociones activas: ${promos}`);

  return lines;
}

function buildBudgetAndMetaSection(
  client: Client,
  meta: ClientMetaOverviewData | null | undefined,
  metaChanges: AiMetaChangeSnapshot[] | undefined,
  windowDays: 7 | 30,
): string[] {
  const dossier = client.dossier;
  const lines: string[] = [];
  const currency = meta?.currency || dossier.budget?.currency || "ARS";

  // Presupuesto & pacing
  if (meta?.pacing) {
    const p = meta.pacing;
    const pacingCurrency = p.budget.currency || p.spendCurrency || currency;
    const pacingStatusLabel =
      p.status === "on_track"
        ? "En ritmo"
        : p.status === "overspending"
          ? "Acelerado (riesgo de pasarse)"
          : p.status === "underspending"
            ? "Sub-ejecutado (gasto lento)"
            : "Sin referencia";
    const daysRemaining = Math.max(0, p.daysInMonth - p.dayOfMonth);
    const remainingBudget = Math.max(0, p.budget.amount - p.mtdSpend);
    const recommendedDaily = daysRemaining > 0 ? remainingBudget / daysRemaining : 0;
    const variancePct = p.spendPctOfBudget - p.monthElapsedPct;

    lines.push(
      `- Presupuesto mensual (mes en curso, día ${p.dayOfMonth}/${p.daysInMonth}): ${formatMoney(p.budget.amount, pacingCurrency)} · Gastado MTD: ${formatMoney(p.mtdSpend, pacingCurrency)} (${p.spendPctOfBudget.toFixed(0)}%) · Esperado a hoy: ${p.monthElapsedPct.toFixed(0)}%`,
    );
    lines.push(
      `- Pacing: ${pacingStatusLabel} (desvío ${formatPct(variancePct, true)}) · Ritmo diario actual: ${formatMoney(p.dailyRunRate, pacingCurrency)}/día · Proyección cierre: ${formatMoney(p.projectedMonthSpend, pacingCurrency)} · Días restantes: ${daysRemaining}${daysRemaining > 0 ? ` · Diario sugerido: ${formatMoney(recommendedDaily, pacingCurrency)}/día` : ""}`,
    );
  } else if (dossier.budget?.totalAmount) {
    const b = dossier.budget;
    lines.push(
      `- Presupuesto declarado: ${formatMoney(b.totalAmount ?? 0, b.currency)}${b.fromDate && b.toDate ? ` (${b.fromDate} a ${b.toDate})` : ""}${b.dailyAmount ? ` · Diario objetivo: ${formatMoney(b.dailyAmount, b.currency)}` : ""}`,
    );
  } else if (dossier.marketingBudget?.trim()) {
    lines.push(`- Presupuesto de pauta (nota): ${truncateText(dossier.marketingBudget, 200)}`);
  }

  // Métricas Meta Ads
  if (meta && meta.hasLinks !== false && meta.windowRows.length > 0) {
    const t = meta.totals;
    const d = meta.deltas;
    const firstDay = meta.windowRows[0]?.metric_date;
    const lastDay = meta.windowRows[meta.windowRows.length - 1]?.metric_date;
    const rangeStr = firstDay && lastDay ? ` (${firstDay} a ${lastDay})` : "";

    lines.push(`- Ventana Meta Ads: últimos ${windowDays} días con datos${rangeStr}`);
    lines.push(
      `- Inversión Meta: ${formatMoney(t.spend, currency)} (${formatPct(d.spend.pctChange, true)} vs período anterior)`,
    );
    lines.push(
      `- Alcance / Impresiones / Clics: ${formatNumber(t.reach)} alcance · ${formatNumber(t.impressions)} impr. · ${formatNumber(t.clicks)} clics (${formatPct(d.clicks.pctChange, true)}) · CTR ${t.ctr.toFixed(2)}% · CPC ${formatMoney(t.cpc, currency)}`,
    );

    if (meta.resultBreakdown.length > 0) {
      const breakdownStr = meta.resultBreakdown
        .map((item) => {
          const cpaStr = item.cpa != null ? ` (${item.costLabel}: ${formatMoney(item.cpa, currency)})` : "";
          const deltaStr = item.pctChange != null ? ` [${formatPct(item.pctChange, true)}]` : "";
          return `${item.label}: ${formatNumber(item.total)}${cpaStr}${deltaStr}`;
        })
        .join(" | ");
      lines.push(`- Resultados Meta: ${breakdownStr}`);
    } else if (t.results > 0) {
      lines.push(
        `- Resultados Meta totales: ${formatNumber(t.results)}${t.cpa != null ? ` (CPA ${formatMoney(t.cpa, currency)})` : ""}`,
      );
    }

    if (t.roas != null || t.purchaseValue > 0) {
      lines.push(
        `- Atribución Meta: ROAS reportado ${t.roas != null ? `${t.roas.toFixed(2)}x` : "—"} (${formatPct(d.roas.pctChange, true)}) · Valor atribuido: ${formatMoney(t.purchaseValue, currency)}`,
      );
    }

    if (meta.alertsCount > 0) {
      lines.push(
        `- Salud de cuenta Meta: ${meta.alertsCount} alerta(s) activa(s) (estado: ${meta.worstHealth}${meta.hasCriticalAlert ? ", incluye crítica" : ""})`,
      );
    }
  } else if (meta && meta.hasLinks === false) {
    lines.push("- Meta Ads: sin cuenta publicitaria vinculada en Companion.");
  }

  // Campañas activas
  const activeCampaigns = (dossier.activeCampaigns ?? []).filter(
    (c) => c.status === "activa" && !c.metaAbsent && !isMetaCampaignCompleted(c),
  );
  if (activeCampaigns.length > 0) {
    lines.push(`- Campañas activas (${activeCampaigns.length}):`);
    for (const c of activeCampaigns.slice(0, 10)) {
      const parts: string[] = [];
      if (c.objective) parts.push(`obj: ${c.objective}`);
      if (c.dailyBudget) parts.push(`diario: ${c.dailyBudget}`);
      else if (c.monthlyBudget) parts.push(`mensual: ${c.monthlyBudget}`);
      if (c.metaSevenDaySpend) parts.push(`gasto 7d: ${c.metaSevenDaySpend}`);
      if (c.metaSevenDayPurchases) parts.push(`compras 7d: ${c.metaSevenDayPurchases}`);
      if (c.metaSevenDayMessages) parts.push(`mensajes 7d: ${c.metaSevenDayMessages}`);
      if (c.metaSevenDayLeads) parts.push(`leads 7d: ${c.metaSevenDayLeads}`);
      if (c.metaSevenDayRoas) parts.push(`ROAS 7d: ${c.metaSevenDayRoas}`);
      lines.push(`  • ${c.name} [${c.channel}]${parts.length ? ` — ${parts.join(" · ")}` : ""}`);
    }
    if (activeCampaigns.length > 10) {
      lines.push(`  • (+${activeCampaigns.length - 10} campañas activas adicionales)`);
    }
  }

  // Top anuncios por inversión / resultados
  const topAds = extractTopAds(client, 5);
  if (topAds.length > 0) {
    lines.push(`- Top anuncios (${topAds.length} por gasto/actividad):`);
    for (const item of topAds) {
      const r = item.ad.results;
      const metrics: string[] = [];
      if (r?.spend) metrics.push(`gasto: ${r.spend}`);
      if (r?.ctr) metrics.push(`CTR: ${r.ctr}`);
      if (r?.purchases) metrics.push(`compras: ${r.purchases}`);
      if (r?.costPerPurchase) metrics.push(`CPA: ${r.costPerPurchase}`);
      if (r?.roas) metrics.push(`ROAS: ${r.roas}`);
      if (r?.messages) metrics.push(`mensajes: ${r.messages}`);
      if (r?.costPerMessage) metrics.push(`$/msg: ${r.costPerMessage}`);
      if (r?.leads) metrics.push(`leads: ${r.leads}`);
      if (r?.costPerLead) metrics.push(`CPL: ${r.costPerLead}`);
      const copyHint = truncateText(item.ad.headline || item.ad.primaryText, 75);
      lines.push(
        `  • ${item.ad.name} [${item.ad.format} · ${item.ad.status}] (${item.campaignName})${metrics.length ? ` — ${metrics.join(" · ")}` : ""}${copyHint ? ` | "${copyHint}"` : ""}`,
      );
    }
  }

  // Cambios recientes de estructura en Meta Ads
  if (metaChanges && metaChanges.length > 0) {
    lines.push(`- Cambios recientes en Meta Ads (${Math.min(metaChanges.length, 8)} de ${metaChanges.length}):`);
    for (const ch of metaChanges.slice(0, 8)) {
      const actor = ch.actorName?.trim() ? ` por ${ch.actorName.trim()}` : "";
      const detail = ch.detail ? `: ${truncateText(ch.detail, 120)}` : "";
      lines.push(
        `  • [${ch.syncDate}] ${ch.changeKind} ${ch.entityLevel} "${truncateText(ch.entityName, 60)}"${actor}${detail}`,
      );
    }
  }

  return lines;
}

function buildTiendanubeSection(tiendanube: AiTiendanubeSnapshot | null | undefined): string[] {
  if (!tiendanube || !tiendanube.connected || !tiendanube.roas) return [];
  const r = tiendanube.roas;
  const currency = tiendanube.currency || "ARS";
  const lines: string[] = [];

  if (tiendanube.storeName) {
    lines.push(`- Tienda conectada: ${tiendanube.storeName}`);
  }
  lines.push(
    `- Ventas web pagadas (${r.revenueExcludesShipping ? "sin envíos" : "brutas"}): ${formatMoney(r.webRevenue, currency)}${r.webShippingTotal > 0 ? ` (bruto con envíos: ${formatMoney(r.webRevenueGross, currency)})` : ""}`,
  );
  lines.push(
    `- Órdenes pagadas: ${formatNumber(r.webOrders)} · Ticket promedio: ${formatMoney(r.avgTicket, currency)}`,
  );

  if (r.hasMetaData && r.metaSpend > 0) {
    const roasParts: string[] = [];
    if (r.realRoas != null) roasParts.push(`ROAS real (MER): ${r.realRoas.toFixed(2)}x`);
    if (r.salesOnlyRoas != null) roasParts.push(`ROAS solo campañas de Ventas: ${r.salesOnlyRoas.toFixed(2)}x`);
    if (r.metaReportedRoas != null) roasParts.push(`ROAS reportado por Meta: ${r.metaReportedRoas.toFixed(2)}x`);
    if (roasParts.length > 0) lines.push(`- ${roasParts.join(" · ")}`);

    if (r.attributionGapPct != null) {
      lines.push(`- Brecha de atribución (Meta vs Tiendanube): ${formatPct(r.attributionGapPct, true)}`);
    }
    lines.push(
      `- CPA real por orden web: ${r.realCpa != null ? formatMoney(r.realCpa, currency) : "—"} · Incidencia publicitaria: ${formatPct(r.adSpendSharePct)} · Neto post-pauta: ${formatMoney(r.netAfterAds, currency)}`,
    );
  }

  if (r.spendByObjective.length > 0) {
    const objSummary = r.spendByObjective
      .slice(0, 5)
      .map((row) => `${row.objective}: ${row.sharePct.toFixed(0)}% (${formatMoney(row.spend, currency)})`)
      .join(" | ");
    lines.push(`- Mix de inversión por objetivo: ${objSummary}`);
  }

  return lines;
}

function buildCompetitorsSection(competitors: AiCompetitorSnapshot[] | undefined): string[] {
  if (!competitors || competitors.length === 0) return [];
  const lines: string[] = [];

  for (const comp of competitors.slice(0, 5)) {
    const posts = comp.posts ?? [];
    const label =
      comp.displayName && comp.displayName !== comp.username
        ? `@${comp.username} (${comp.displayName})`
        : `@${comp.username}`;

    if (posts.length === 0) {
      lines.push(`- ${label}: sin publicaciones cacheadas todavía.`);
      continue;
    }

    const likesVals = posts
      .map((p) => p.likesCount)
      .filter((n): n is number => typeof n === "number" && Number.isFinite(n));
    const avgLikes =
      likesVals.length > 0
        ? Math.round(likesVals.reduce((acc, n) => acc + n, 0) / likesVals.length)
        : null;

    const topCaptions = posts
      .filter((p) => Boolean(p.caption?.trim()))
      .slice(0, 2)
      .map((p) => `"${truncateText(p.caption, 90)}"`)
      .join(" / ");

    lines.push(
      `- ${label}: ${posts.length} posts recientes${avgLikes != null ? ` · prom. ${formatNumber(avgLikes)} likes` : ""}${topCaptions ? ` · ejemplos: ${topCaptions}` : ""}`,
    );
  }

  return lines;
}

function buildTasksSection(tasks: TaskItem[] | undefined): string[] {
  if (!tasks || tasks.length === 0) return [];
  const lines: string[] = [];

  const activeStatuses = new Set(["a_planificar", "planificada", "en_progreso", "en_revision", "borrador"]);
  const doneStatuses = new Set(["completada", "finalizada"]);

  const openTasks = [...tasks]
    .filter((t) => activeStatuses.has(t.status))
    .sort(compareTasksByPriorityAndDate);
  const doneTasks = [...tasks]
    .filter((t) => doneStatuses.has(t.status))
    .sort(compareTasksByPriorityAndDate);

  if (openTasks.length > 0) {
    lines.push(`- En curso / pendientes (${openTasks.length}):`);
    for (const t of openTasks.slice(0, 10)) {
      const statusLabel = TASK_STATUS_META[t.status]?.label ?? t.status;
      const prioLabel = TASK_PRIORITY_META[normalizeTaskPriority(t.priority)]?.label ?? t.priority;
      const kind = t.itemType === "publication" ? "Publicación" : "Tarea";
      lines.push(`  • [${statusLabel} · ${prioLabel}] (${kind}) ${truncateText(t.title, 100)}`);
    }
    if (openTasks.length > 10) {
      lines.push(`  • (+${openTasks.length - 10} pendientes más)`);
    }
  }

  if (doneTasks.length > 0) {
    lines.push(`- Completadas recientes (${doneTasks.length}):`);
    for (const t of doneTasks.slice(0, 6)) {
      const kind = t.itemType === "publication" ? "Publicación" : "Tarea";
      lines.push(`  • (${kind}) ${truncateText(t.title, 100)}`);
    }
  }

  return lines;
}

function buildNotesSection(notes: AiClientNoteSnapshot[] | undefined): string[] {
  if (!notes || notes.length === 0) return [];
  const sorted = [...notes]
    .filter((n) => Boolean(n.body?.trim()))
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));

  return sorted.slice(0, 5).map((n) => {
    const prefix = [n.pinned ? "Fijada" : null, n.authorName?.trim() || null]
      .filter(Boolean)
      .join(" · ");
    return `- ${prefix ? `[${prefix}] ` : ""}${truncateText(n.body, 220)}`;
  });
}

export function buildClientAiPrompt(
  preset: AiPromptPresetId,
  input: AiClientPromptInput,
): string {
  const {
    client,
    windowDays,
    meta,
    metaChanges,
    tiendanube,
    competitors,
    tasks,
    notes,
    extraNotes,
    referenceDate = new Date(),
  } = input;

  const sections: AiPromptContextSections = {
    ...DEFAULT_AI_CONTEXT_SECTIONS,
    ...(input.sections ?? {}),
  };

  const blocks: string[] = [];

  if (preset === "pauta_diagnostico") {
    blocks.push(
      [
        `Actuá como estratega senior de Performance Marketing (Meta Ads + E-commerce / Tiendanube) de una agencia digital en Argentina.`,
        `Necesito un diagnóstico accionable para el cliente **${client.name}** (fecha de corte: ${formatReferenceDate(referenceDate)}, ventana analizada: últimos ${windowDays} días).`,
        ``,
        `Por favor entregá:`,
        `1. **Diagnóstico ejecutivo (3-5 bullets)**: qué está traccionando bien y dónde está el cuello de botella (teniendo en cuenta cambios recientes en la cuenta y notas del equipo si hay).`,
        `2. **Lectura de presupuesto y pacing**: si conviene acelerar, sostener, frenar o reasignar inversión según el ritmo actual.`,
        `3. **Análisis de ROAS / eficiencia y anuncios**: cruzá ROAS real (MER de Tiendanube) vs atribución de Meta si está disponible; identificá qué campañas/anuncios escalar, iterar o pausar.`,
        `4. **Plan de acción para los próximos 7 días**: 3 a 5 acciones concretas ordenadas por impacto, indicando qué tocar y qué hipótesis validamos.`,
        `5. **Alertas o datos que faltan**: cualquier riesgo de cuenta, brecha de atribución o información clave a confirmar.`,
        ``,
        `Usá español rioplatense claro y profesional, sin relleno ni generalidades. Basate estrictamente en los datos provistos abajo; si falta un dato, indicalo sin inventarlo.`,
      ].join("\n"),
    );
  } else if (preset === "resumen_cliente") {
    blocks.push(
      [
        `Actuá como Account Manager de una agencia de marketing digital en Argentina.`,
        `Necesito redactar un **resumen de avances y resultados** para enviarle al cliente **${client.name}** (fecha: ${formatReferenceDate(referenceDate)}, período: últimos ${windowDays} días).`,
        ``,
        `Por favor entregá:`,
        `1. **Versión WhatsApp (lista para copiar y mandar)**: cercana, clara, escaneable con bullets cortos, traduciendo las métricas a impacto de negocio (evitá jerga técnica innecesaria).`,
        `2. **Versión breve para Email / bloque ejecutivo**: un poco más formal y estructurada (3-4 párrafos cortos o bullets).`,
        `3. **Próximos pasos de la semana**: qué vamos a priorizar desde la agencia y qué necesitamos del cliente (si corresponde por tareas pendientes, notas o promos).`,
        ``,
        `Usá español rioplatense natural, tono profesional y humano (sin sonar robótico ni exagerar logros). No inventes cifras que no figuren en el contexto.`,
      ].join("\n"),
    );
  } else {
    blocks.push(
      [
        `Actuá como director creativo + estratega de Performance Creative de una agencia digital en Argentina.`,
        `Necesito **ideas de creativos para pauta y contenido orgánico** para el cliente **${client.name}** (fecha: ${formatReferenceDate(referenceDate)}, ventana de referencia: últimos ${windowDays} días).`,
        ``,
        `Por favor entregá:`,
        `1. **3 a 5 ángulos creativos para anuncios (Meta Ads)**: para cada uno indicá formato sugerido (Reel/Video, Carrusel, Imagen estática, Catálogo), hook de los primeros 3 segundos o titular visual, copy principal sugerido y CTA.`,
        `2. **3 ideas de contenido orgánico / Reels**: aprovechando huecos o tendencias de los competidores monitoreados y las promociones activas.`,
        `3. **Lectura de anuncios actuales**: si hay anuncios activos listados abajo, qué iteraciones o variantes de hook/formato probarías para evitar fatiga.`,
        ``,
        `Usá español rioplatense alineado con la estrategia de comunicación del cliente. Sé específico y accionable (nada de "mostrá el producto en uso" genérico).`,
      ].join("\n"),
    );
  }

  const contextParts: string[] = [];

  if (sections.strategy) {
    const lines = buildStrategySection(client);
    if (lines.length > 0) {
      contextParts.push(`### Cliente & Estrategia\n${lines.join("\n")}`);
    }
  }

  if (sections.meta) {
    const lines = buildBudgetAndMetaSection(client, meta, metaChanges, windowDays);
    if (lines.length > 0) {
      contextParts.push(`### Meta Ads & Presupuesto (últimos ${windowDays} días)\n${lines.join("\n")}`);
    }
  }

  if (sections.tiendanube) {
    const lines = buildTiendanubeSection(tiendanube);
    if (lines.length > 0) {
      contextParts.push(`### Tiendanube & ROAS Real (últimos ${windowDays} días)\n${lines.join("\n")}`);
    }
  }

  if (sections.competitors) {
    const lines = buildCompetitorsSection(competitors);
    if (lines.length > 0) {
      contextParts.push(`### Competidores monitoreados\n${lines.join("\n")}`);
    }
  }

  if (sections.tasks) {
    const lines = buildTasksSection(tasks);
    if (lines.length > 0) {
      contextParts.push(`### Tareas y entregables\n${lines.join("\n")}`);
    }
  }

  if (sections.notes) {
    const lines = buildNotesSection(notes);
    if (lines.length > 0) {
      contextParts.push(`### Notas internas recientes\n${lines.join("\n")}`);
    }
  }

  if (extraNotes?.trim()) {
    contextParts.push(`### Notas adicionales del equipo\n${extraNotes.trim()}`);
  }

  blocks.push(`---\n## Contexto de ${client.name}\n\n${contextParts.join("\n\n")}`);

  return blocks.join("\n\n");
}

export function buildAiProviderLaunch(
  provider: AiProviderId,
  prompt: string,
): { url: string; passedViaUrl: boolean } {
  const meta = AI_PROVIDERS.find((p) => p.id === provider) ?? AI_PROVIDERS[0];
  if (!meta.supportsQueryParam) {
    return { url: meta.baseUrl, passedViaUrl: false };
  }
  const encoded = encodeURIComponent(prompt);
  const candidate = `${meta.baseUrl}?q=${encoded}`;
  if (candidate.length <= MAX_PROMPT_URL_LENGTH) {
    return { url: candidate, passedViaUrl: true };
  }
  return { url: meta.baseUrl, passedViaUrl: false };
}
