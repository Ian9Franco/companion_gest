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
import { isMetaCampaignCompleted } from "@/lib/meta/campaignDeliveryFilters";
import {
  AI_PROMPT_PRESETS,
  AI_PROVIDERS,
  MAX_PROMPT_URL_LENGTH,
  type AiClientNoteSnapshot,
  type AiClientPromptInput,
  type AiCompetitorSnapshot,
  type AiMetaChangeSnapshot,
  type AiPromptContextSections,
  type AiPromptPresetId,
  type AiProviderId,
  type AiTiendanubeSnapshot,
} from "./aiPromptTypes";
import {
  buildOutputToneInstruction,
  buildProtocolAndChangelogsLines,
  buildUpcomingHolidaysLines,
  resolveTimeWindowRange,
} from "./aiPromptExtraContext";

export * from "./aiPromptTypes";

const REPORT_MONTH_LABELS = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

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

const META_OBJECTIVE_LABELS: Record<string, string> = {
  OUTCOME_SALES: "Ventas",
  OUTCOME_ENGAGEMENT: "Interacción / Mensajes",
  OUTCOME_LEADS: "Clientes potenciales",
  OUTCOME_TRAFFIC: "Tráfico",
  OUTCOME_AWARENESS: "Reconocimiento",
  OUTCOME_APP_PROMOTION: "Promoción de app",
  CONVERSIONS: "Conversiones / Ventas",
  MESSAGES: "Mensajes",
  LEAD_GENERATION: "Clientes potenciales",
  LINK_CLICKS: "Tráfico",
  REACH: "Alcance",
  BRAND_AWARENESS: "Reconocimiento",
};

function formatMetaObjective(raw?: string): string {
  const clean = (raw ?? "").trim();
  if (!clean) return "";
  const label = META_OBJECTIVE_LABELS[clean.toUpperCase()];
  return label ? `${label} (${clean})` : clean;
}

interface ExtractedTopAd {
  ad: ClientAd;
  campaignName: string;
  campaignObjective?: string;
  adSetName: string;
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
          campaignObjective: camp.objective,
          adSetName: adSet.name,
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

function buildCompactIdentityLine(client: Client): string {
  const parts = [`Cliente: ${client.name}`];
  const rubro = [client.industryCategory, client.industry]
    .filter(Boolean)
    .filter((v, i, arr) => arr.indexOf(v) === i)
    .join(" · ");
  if (rubro) parts.push(`Rubro: ${rubro}`);
  if (client.websiteUrl?.trim()) parts.push(`Web: ${client.websiteUrl.trim()}`);
  return `- ${parts.join(" · ")}`;
}

function buildStrategySection(client: Client, compact: boolean): string[] {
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
      .slice(0, compact ? 4 : 12)
      .map((s) => `${s.customLabel?.trim() || s.type} (${formatServiceFrequency(s)})`)
      .join(", ");
    lines.push(`- Servicios activos: ${summary}`);
  }

  const brief = truncateText(dossier.brief || client.description, compact ? 200 : 420);
  if (brief) lines.push(`- Brief / contexto: ${brief}`);

  const strategy = truncateText(dossier.communicationStrategy, compact ? 160 : 360);
  if (strategy) lines.push(`- Estrategia de comunicación: ${strategy}`);

  const promos = truncateText(dossier.activePromos, compact ? 140 : 280);
  if (promos) lines.push(`- Promociones activas: ${promos}`);

  return lines;
}

function buildBudgetAndMetaSection(
  client: Client,
  meta: ClientMetaOverviewData | null | undefined,
  metaChanges: AiMetaChangeSnapshot[] | undefined,
  windowLabel: string,
  compact: boolean,
): string[] {
  const dossier = client.dossier;
  const lines: string[] = [];
  const currency = meta?.currency || dossier.budget?.currency || "ARS";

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
    lines.push(`- Presupuesto de pauta (nota): ${truncateText(dossier.marketingBudget, compact ? 100 : 200)}`);
  }

  if (meta && meta.hasLinks !== false && meta.windowRows.length > 0) {
    const t = meta.totals;
    const d = meta.deltas;
    const firstDay = meta.windowRows[0]?.metric_date;
    const lastDay = meta.windowRows[meta.windowRows.length - 1]?.metric_date;
    const rangeStr = firstDay && lastDay ? ` (${firstDay} a ${lastDay})` : "";

    lines.push(`- Ventana Meta Ads: ${windowLabel} con datos${rangeStr}`);
    lines.push(
      `- Inversión Meta: ${formatMoney(t.spend, currency)} (${formatPct(d.spend.pctChange, true)} vs período anterior)`,
    );
    lines.push(
      `- Alcance / Impresiones / Clics: ${formatNumber(t.reach)} alcance · ${formatNumber(t.impressions)} impr. · ${formatNumber(t.clicks)} clics (${formatPct(d.clicks.pctChange, true)}) · CTR ${t.ctr.toFixed(2)}% · CPC ${formatMoney(t.cpc, currency)}`,
    );

    if (t.reach > 0 && t.impressions > 0) {
      const avgFreq = t.impressions / t.reach;
      const peakFreq = meta.windowRows.reduce(
        (max, row) =>
          Math.max(
            max,
            typeof row.frequency === "number" && Number.isFinite(row.frequency)
              ? row.frequency
              : 0,
          ),
        0,
      );
      const fatigueFlag =
        avgFreq >= 3.2 || peakFreq >= 4 ? " (alerta: posible fatiga creativa)" : "";
      lines.push(
        `- Frecuencia Meta: promedio ${avgFreq.toFixed(2)}${peakFreq > 0 ? ` · pico diario ${peakFreq.toFixed(2)}` : ""}${fatigueFlag}`,
      );
    }

    if (meta.windowRows.length >= 6) {
      const mid = Math.floor(meta.windowRows.length / 2);
      const firstHalf = meta.windowRows.slice(0, mid);
      const secondHalf = meta.windowRows.slice(mid);
      const sum = (rows: typeof meta.windowRows, key: "spend" | "results" | "purchase_value") =>
        rows.reduce((acc, r) => acc + (Number(r[key]) || 0), 0);
      const s1 = sum(firstHalf, "spend");
      const s2 = sum(secondHalf, "spend");
      const r1 = sum(firstHalf, "results");
      const r2 = sum(secondHalf, "results");
      const pct = (a: number, b: number) =>
        a > 0 ? formatPct(((b - a) / a) * 100, true) : "—";
      const pv1 = sum(firstHalf, "purchase_value");
      const pv2 = sum(secondHalf, "purchase_value");
      const roasPart =
        s1 > 0 && s2 > 0 && (pv1 > 0 || pv2 > 0)
          ? ` · ROAS ${(pv1 / s1).toFixed(2)}x → ${(pv2 / s2).toFixed(2)}x`
          : "";
      lines.push(
        `- Tendencia intra-ventana (1ra mitad → 2da mitad): gasto ${pct(s1, s2)} · resultados ${pct(r1, r2)}${roasPart}`,
      );
    }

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

  const activeCampaigns = (dossier.activeCampaigns ?? []).filter(
    (c) => c.status === "activa" && !c.metaAbsent && !isMetaCampaignCompleted(c),
  );
  const campLimit = compact ? 5 : 10;
  const formatCounts = new Map<string, number>();
  let totalActiveAdsCount = 0;

  if (activeCampaigns.length > 0) {
    lines.push(`- Campañas activas (${activeCampaigns.length}):`);
    for (const c of activeCampaigns.slice(0, campLimit)) {
      const parts: string[] = [];
      if (c.objective) parts.push(`obj: ${formatMetaObjective(c.objective)}`);
      if (c.dailyBudget) parts.push(`diario: ${c.dailyBudget}`);
      else if (c.monthlyBudget) parts.push(`mensual: ${c.monthlyBudget}`);
      if (c.metaSevenDaySpend) parts.push(`gasto 7d: ${c.metaSevenDaySpend}`);
      if (c.metaSevenDayPurchases) parts.push(`compras 7d: ${c.metaSevenDayPurchases}`);
      if (c.metaSevenDayMessages) parts.push(`mensajes 7d: ${c.metaSevenDayMessages}`);
      if (c.metaSevenDayLeads) parts.push(`leads 7d: ${c.metaSevenDayLeads}`);
      if (c.metaSevenDayRoas) parts.push(`ROAS 7d: ${c.metaSevenDayRoas}`);
      lines.push(`  • ${c.name} [${c.channel}]${parts.length ? ` — ${parts.join(" · ")}` : ""}`);

      const liveAdSets = (c.adSets ?? []).filter((s) => !s.metaAbsent);
      if (liveAdSets.length > 0) {
        const setLimit = compact ? 2 : 4;
        const setSummaries = liveAdSets.slice(0, setLimit).map((s) => {
          const liveAds = (s.ads ?? []).filter((a) => !a.metaAbsent && a.status === "activo");
          const adCountStr = liveAds.length > 0 ? ` (${liveAds.length} ad${liveAds.length === 1 ? "" : "s"} act.)` : "";
          const budgetStr = s.dailyBudget ? ` · ${s.dailyBudget}/día` : "";
          return `${s.name} [${s.status}${budgetStr}]${adCountStr}`;
        });
        const extraSets = liveAdSets.length > setLimit ? ` (+${liveAdSets.length - setLimit} más)` : "";
        lines.push(`    Conjuntos: ${setSummaries.join(" | ")}${extraSets}`);
      }
    }
    if (activeCampaigns.length > campLimit) {
      lines.push(`  • (+${activeCampaigns.length - campLimit} campañas activas adicionales)`);
    }

    for (const c of activeCampaigns) {
      for (const s of c.adSets ?? []) {
        if (s.metaAbsent) continue;
        for (const a of s.ads ?? []) {
          if (a.metaAbsent || a.status !== "activo") continue;
          const fmt = (a.format || "Sin formato").trim();
          formatCounts.set(fmt, (formatCounts.get(fmt) ?? 0) + 1);
          totalActiveAdsCount += 1;
        }
      }
    }
  }

  if (totalActiveAdsCount > 0) {
    const mix = [...formatCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([fmt, count]) => `${count} ${fmt}`)
      .join(" · ");
    const monoWarning =
      formatCounts.size === 1 && totalActiveAdsCount >= 3
        ? " (sin diversidad de formatos)"
        : "";
    lines.push(
      `- Mix de formatos creativos (${totalActiveAdsCount} anuncios activos): ${mix}${monoWarning}`,
    );
  }

  const topAds = extractTopAds(client, compact ? 3 : 5);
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
      const copyHint = truncateText(item.ad.headline || item.ad.primaryText, compact ? 45 : 75);
      const hierarchy = item.adSetName
        ? `${item.campaignName} > ${item.adSetName}`
        : item.campaignName;
      lines.push(
        `  • ${item.ad.name} [${item.ad.format} · ${item.ad.status}] (${hierarchy})${metrics.length ? ` — ${metrics.join(" · ")}` : ""}${copyHint ? ` | "${copyHint}"` : ""}`,
      );
    }
  }

  const changeLimit = compact ? 4 : 8;
  if (metaChanges && metaChanges.length > 0) {
    lines.push(`- Cambios recientes en Meta Ads (${Math.min(metaChanges.length, changeLimit)} de ${metaChanges.length}):`);
    for (const ch of metaChanges.slice(0, changeLimit)) {
      const actor = ch.actorName?.trim() ? ` por ${ch.actorName.trim()}` : "";
      const detail = ch.detail ? `: ${truncateText(ch.detail, compact ? 70 : 120)}` : "";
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

function buildCompetitorsSection(
  competitors: AiCompetitorSnapshot[] | undefined,
  compact: boolean,
): string[] {
  if (!competitors || competitors.length === 0) return [];
  const lines: string[] = [];
  const compLimit = compact ? 3 : 5;

  for (const comp of competitors.slice(0, compLimit)) {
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
      .slice(0, compact ? 1 : 2)
      .map((p) => `"${truncateText(p.caption, compact ? 60 : 90)}"`)
      .join(" / ");

    lines.push(
      `- ${label}: ${posts.length} posts recientes${avgLikes != null ? ` · prom. ${formatNumber(avgLikes)} likes` : ""}${topCaptions ? ` · ejemplos: ${topCaptions}` : ""}`,
    );
  }

  return lines;
}

function buildTasksSection(tasks: TaskItem[] | undefined, compact: boolean): string[] {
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

  const openLimit = compact ? 5 : 10;
  if (openTasks.length > 0) {
    lines.push(`- En curso / pendientes (${openTasks.length}):`);
    for (const t of openTasks.slice(0, openLimit)) {
      const statusLabel = TASK_STATUS_META[t.status]?.label ?? t.status;
      const prioLabel = TASK_PRIORITY_META[normalizeTaskPriority(t.priority)]?.label ?? t.priority;
      const kind = t.itemType === "publication" ? "Publicación" : "Tarea";
      lines.push(`  • [${statusLabel} · ${prioLabel}] (${kind}) ${truncateText(t.title, compact ? 70 : 100)}`);
    }
    if (openTasks.length > openLimit) {
      lines.push(`  • (+${openTasks.length - openLimit} pendientes más)`);
    }
  }

  const doneLimit = compact ? 3 : 6;
  if (doneTasks.length > 0) {
    lines.push(`- Completadas recientes (${doneTasks.length}):`);
    for (const t of doneTasks.slice(0, doneLimit)) {
      const kind = t.itemType === "publication" ? "Publicación" : "Tarea";
      lines.push(`  • (${kind}) ${truncateText(t.title, compact ? 70 : 100)}`);
    }
  }

  return lines;
}

function buildNotesSection(
  notes: AiClientNoteSnapshot[] | undefined,
  compact: boolean,
): string[] {
  if (!notes || notes.length === 0) return [];
  const sorted = [...notes]
    .filter((n) => Boolean(n.body?.trim()))
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));

  return sorted.slice(0, compact ? 3 : 5).map((n) => {
    const prefix = [n.pinned ? "Fijada" : null, n.authorName?.trim() || null]
      .filter(Boolean)
      .join(" · ");
    return `- ${prefix ? `[${prefix}] ` : ""}${truncateText(n.body, compact ? 130 : 220)}`;
  });
}

function buildPresetHeader(
  preset: AiPromptPresetId,
  params: {
    clientName: string;
    refDateStr: string;
    windowLabel: string;
    customQuestion?: string;
    reportPeriodLabel?: string | null;
    toneInstruction?: string | null;
  },
): string {
  const {
    clientName,
    refDateStr,
    windowLabel,
    customQuestion,
    reportPeriodLabel,
    toneInstruction,
  } = params;

  const lines: string[] = [];

  if (preset === "pauta_diagnostico") {
    lines.push(
      `Actuá como estratega senior de Performance Marketing (Meta Ads + E-commerce / Tiendanube) enfocado en **resolver problemas y ejecutar soluciones concretas** para una agencia digital en Argentina.`,
      `Necesito un diagnóstico con plan de resolución para el cliente **${clientName}** (fecha de corte: ${refDateStr}, ventana analizada: ${windowLabel}).`,
      ``,
      `Por favor entregá:`,
      `1. **Diagnóstico ejecutivo (3-5 bullets)**: qué está traccionando bien y cuáles son los cuellos de botella concretos (cruzando cambios recientes en la cuenta, alertas activas y notas del equipo si hay).`,
      `2. **Problemas detectados → Solución recomendada**: para cada desvío (CPA alto, caída de ROAS, pacing desalineado, fatiga creativa, recomendaciones/alertas de Meta o brecha de atribución), indicá **causa probable**, **solución exacta a ejecutar hoy** y **cómo medir si se resolvió**.`,
      `3. **Presupuesto y pacing**: qué decisión tomar ya (acelerar, sostener, frenar o reasignar inversión) con montos/porcentajes orientativos según el ritmo actual.`,
      `4. **Acciones sobre campañas y anuncios**: qué escalar, iterar, diversificar en formato o pausar, cruzando ROAS real (MER de Tiendanube) vs atribución de Meta si está disponible.`,
      `5. **Plan de resolución 7 días**: 3 a 5 acciones ordenadas por **Impacto × Urgencia**, con responsable sugerido (Pauta / Diseño / Web / Cliente) y KPI objetivo.`,
      `6. **Riesgos o datos faltantes**: alertas de cuenta o información clave a confirmar antes de escalar.`,
      ``,
      `Usá español rioplatense claro, directo y orientado a acción (sin relleno ni generalidades). Basate estrictamente en los datos provistos abajo; si falta un dato, indicalo sin inventarlo.`,
    );
  } else if (preset === "mejoras_proactivas") {
    lines.push(
      `Actuá como Growth Strategist + Director de Performance de una agencia digital en Argentina con mirada **100% proactiva**.`,
      `Más allá de si algo está funcionando bien o mal, necesito que detectes **oportunidades concretas de mejora y crecimiento** para el cliente **${clientName}** (fecha de corte: ${refDateStr}, ventana de referencia: ${windowLabel}).`,
      ``,
      `Por favor entregá:`,
      `1. **Quick Wins (próximos 7 días · alto impacto / bajo esfuerzo)**: 3 a 5 mejoras rápidas aplicables en pauta, creativos, oferta, web o seguimiento comercial.`,
      `2. **Oportunidades de optimización por frente**:`,
      `   - **Pauta y presupuesto**: reasignaciones, consolidación o nuevas pruebas de audiencia/estructura.`,
      `   - **Creativos y formatos**: diversidad de formatos (evitar depender solo de video o solo de estática), nuevos ángulos y ganchos.`,
      `   - **Conversión / Web / Oferta**: mejoras sugeridas en landing, catálogo, cuotas/promos, checkout o tiempo de respuesta.`,
      `   - **Diferenciación frente a competidores**: huecos que los competidores monitoreados no están explotando.`,
      `3. **2 a 3 experimentos A/B proactivos**: para cada uno indicá **hipótesis**, **qué testear**, **métrica ganadora** y **criterio para escalar o descartar**.`,
      `4. **Matriz de prioridad (Impacto × Esfuerzo)**: ordená las mejoras recomendadas en *Hacer ya*, *Planificar este mes* y *Testear luego*.`,
      `5. **Aprovechamiento de fechas/promos próximas**: acciones preventivas para capitalizar feriados o lanzamientos antes que la competencia.`,
      ``,
      `Usá español rioplatense concreto y accionable, orientado a resultados de negocio. No inventes métricas que no estén en el contexto; diferenciá claramente qué surge de datos y qué es hipótesis estratégica.`,
    );
  } else if (preset === "resumen_cliente") {
    lines.push(
      `Actuá como Account Manager de una agencia de marketing digital en Argentina.`,
      `Necesito redactar un **resumen de avances y resultados** para enviarle al cliente **${clientName}** (fecha: ${refDateStr}, período: ${windowLabel}).`,
      ``,
      `Por favor entregá:`,
      `1. **Versión WhatsApp (lista para copiar y mandar)**: cercana, clara, escaneable con bullets cortos, traduciendo las métricas a impacto de negocio (evitá jerga técnica innecesaria).`,
      `2. **Versión breve para Email / bloque ejecutivo**: un poco más formal y estructurada (3-4 párrafos cortos o bullets).`,
      `3. **Próximos pasos de la semana**: qué vamos a priorizar desde la agencia y qué necesitamos del cliente (si corresponde por tareas pendientes, notas o promos).`,
      ``,
      `Usá español rioplatense natural, tono profesional y humano (sin sonar robótico ni exagerar logros). No inventes cifras que no figuren en el contexto.`,
    );
  } else if (preset === "creativos_contenido") {
    lines.push(
      `Actuá como director creativo + estratega de Performance Creative de una agencia digital en Argentina.`,
      `Necesito **ideas de creativos para pauta y contenido orgánico** para el cliente **${clientName}** (fecha: ${refDateStr}, ventana de referencia: ${windowLabel}).`,
      ``,
      `Por favor entregá:`,
      `1. **3 a 5 ángulos creativos para anuncios (Meta Ads)**: para cada uno indicá formato sugerido (Reel/Video, Carrusel, Imagen estática, Catálogo), hook de los primeros 3 segundos o titular visual, copy principal sugerido y CTA.`,
      `2. **3 ideas de contenido orgánico / Reels**: aprovechando huecos o tendencias de los competidores monitoreados, feriados/fechas próximas y promociones activas.`,
      `3. **Lectura de anuncios actuales**: si hay anuncios activos listados abajo, qué iteraciones o variantes de hook/formato probarías para evitar fatiga.`,
      ``,
      `Usá español rioplatense alineado con la estrategia de comunicación del cliente. Sé específico y accionable (nada de "mostrá el producto en uso" genérico).`,
    );
  } else if (preset === "pregunta_libre") {
    lines.push(
      `Actuá como estratega senior de Marketing Digital, Performance y Contenidos de una agencia en Argentina.`,
      `Respondé la siguiente consulta sobre el cliente **${clientName}** (fecha: ${refDateStr}, ventana de contexto: ${windowLabel}) usando estrictamente los datos provistos abajo (si falta información, indicalo sin inventar):`,
      ``,
      `> ${customQuestion?.trim() || "(Escribí acá tu consulta puntual sobre este cliente.)"}`,
    );
  } else if (preset === "prep_reunion") {
    lines.push(
      `Actuá como Account Director + estratega senior de Performance de una agencia digital en Argentina.`,
      `Necesito **preparar una reunión con el cliente ${clientName}** (fecha: ${refDateStr}, período revisado: ${windowLabel}).`,
      ``,
      `Por favor entregá:`,
      `1. **Guion de apertura (3 bullets)**: qué logros y avances destacar primero en lenguaje de negocio.`,
      `2. **Manejo de objeciones probables**: 3 objeciones realistas (por ejemplo "gasto y no veo ventas", cambios de costo/CPA o brecha entre atribución de Meta y ventas reales en Tiendanube) con respuestas respaldadas por los datos de abajo.`,
      `3. **3 preguntas estratégicas para hacerle al cliente**: decisiones de negocio, promos, stock o presupuesto que necesitamos destrabar.`,
      `4. **Próximos pasos para cerrar la call con acuerdo claro**.`,
      ``,
      `Usá español rioplatense natural, tono seguro y transparente. No inventes métricas.`,
    );
  } else if (preset === "informe_mensual") {
    const periodo = reportPeriodLabel || windowLabel;
    lines.push(
      `Actuá como Account Manager senior redactando el **bloque ejecutivo del Informe Mensual PDF** para el cliente **${clientName}** (período: ${periodo}, fecha: ${refDateStr}).`,
      ``,
      `Por favor entregá:`,
      `1. **Resumen ejecutivo (3-4 párrafos cortos, listos para pegar en PDF)**: lectura clara del mes, desempeño comercial y de pauta sin humo ni jerga excesiva.`,
      `2. **3 hitos y aprendizajes clave del período**: respaldados por las métricas, tareas completadas y cambios registrados.`,
      `3. **Foco y prioridades del próximo mes**: 3 líneas de trabajo concretas (y qué necesitamos del cliente si aplica).`,
      ``,
      `Usá español rioplatense profesional y sobrio. No inventes cifras fuera del contexto.`,
    );
  } else {
    lines.push(
      `Actuá como Estratega Digital + Media Buyer senior armando un **plan de arranque / Kickoff de 30 días** para el cliente **${clientName}** (fecha: ${refDateStr}).`,
      ``,
      `Por favor entregá:`,
      `1. **Diagnóstico inicial y posicionamiento**: propuesta de valor, público núcleo y objetivo prioritario según rubro, web, estrategia y competidores.`,
      `2. **Arquitectura sugerida de campañas (Meta Ads)**: estructura simple por etapa/objetivo, reparto orientativo de presupuesto y KPI principal de éxito.`,
      `3. **3 pilares de contenido para el primer mes**: formatos concretos, ángulos diferenciadores frente a competidores y aprovechamiento de fechas próximas/promos.`,
      `4. **Checklist de Semana 1**: qué validar, medir o pedir al cliente antes de escalar.`,
      ``,
      `Usá español rioplatense concreto y accionable. Diferenciá claramente qué surge de los datos provistos y qué es hipótesis inicial.`,
    );
  }

  if (toneInstruction) {
    lines.push(``, toneInstruction);
  }

  return lines.join("\n");
}

const COMBINED_OBJECTIVE_SUMMARIES: Record<AiPromptPresetId, string> = {
  pauta_diagnostico:
    "**Diagnóstico y soluciones**: detectá cuellos de botella raíz (CPA, ROAS, frecuencia/fatiga, pacing, alertas o brecha de atribución), causa probable, solución exacta a ejecutar hoy y KPI para medir si se resolvió.",
  mejoras_proactivas:
    "**Mejoras proactivas**: quick wins (7d), oportunidades por frente (pauta, creativos/formatos, web/oferta, competidores) y 2-3 experimentos A/B priorizados por Impacto × Esfuerzo.",
  resumen_cliente:
    "**Resumen para el cliente**: versión lista para WhatsApp (escaneable y en lenguaje de negocio) + versión breve para mail y próximos pasos.",
  creativos_contenido:
    "**Creativos y contenido**: 3-5 ángulos concretos para Meta Ads (formato, hook, copy y CTA) + ideas orgánicas/Reels e iteraciones sobre anuncios actuales.",
  pregunta_libre:
    "**Consulta puntual**: respondé de forma directa la pregunta específica del equipo usando los datos incluidos.",
  prep_reunion:
    "**Prep de reunión**: guion de apertura, manejo de 3 objeciones probables con datos y 3 preguntas estratégicas para el cliente.",
  informe_mensual:
    "**Borrador informe mensual PDF**: resumen ejecutivo sobrio (3-4 párrafos), 3 hitos del período y foco del próximo mes.",
  estrategia_kickoff:
    "**Estrategia / Kickoff 30d**: posicionamiento, arquitectura sugerida de campañas, 3 pilares de contenido y checklist de semana 1.",
};

function buildCombinedPresetHeader(
  presets: AiPromptPresetId[],
  params: {
    clientName: string;
    refDateStr: string;
    windowLabel: string;
    customQuestion?: string;
    reportPeriodLabel?: string | null;
    toneInstruction?: string | null;
  },
): string {
  const {
    clientName,
    refDateStr,
    windowLabel,
    customQuestion,
    reportPeriodLabel,
    toneInstruction,
  } = params;

  const labels = presets
    .map((id) => AI_PROMPT_PRESETS.find((p) => p.id === id)?.shortLabel ?? id)
    .join(" + ");

  const lines: string[] = [
    `Actuá como equipo senior de Performance Marketing, Growth y Contenidos de una agencia digital en Argentina.`,
    `Necesito un análisis integrado (**${labels}**) para el cliente **${clientName}** (fecha de corte: ${refDateStr}, período: ${reportPeriodLabel || windowLabel}).`,
    ``,
    `Por favor estructurá la respuesta cubriendo estos objetivos combinados (sin repetir información entre secciones):`,
  ];

  presets.forEach((id, idx) => {
    lines.push(`${idx + 1}. ${COMBINED_OBJECTIVE_SUMMARIES[id]}`);
  });

  if (presets.includes("pregunta_libre") && customQuestion?.trim()) {
    lines.push(``, `Consulta puntual a responder:`, `> ${customQuestion.trim()}`);
  }

  lines.push(
    ``,
    `Usá español rioplatense claro, directo y accionable. Basate estrictamente en los datos incluidos abajo; si un bloque no aparece o falta un dato, indicalo sin inventarlo.`,
  );

  if (toneInstruction) {
    lines.push(``, toneInstruction);
  }

  return lines.join("\n");
}

export function buildClientAiPrompt(
  presetOrPresets: AiPromptPresetId | AiPromptPresetId[],
  input: AiClientPromptInput,
): string {
  const presetList = Array.isArray(presetOrPresets)
    ? Array.from(new Set(presetOrPresets))
    : [presetOrPresets];
  const activePresets: AiPromptPresetId[] =
    presetList.length > 0 ? presetList : ["pauta_diagnostico"];
  const primaryPreset = activePresets[0]!;

  const {
    client,
    windowDays = 7,
    windowPreset,
    meta,
    metaChanges,
    tiendanube,
    competitors,
    tasks,
    notes,
    extraNotes,
    customQuestion,
    tone,
    compact = false,
    reportPeriod,
    referenceDate = new Date(),
  } = input;

  const resolvedWindow = resolveTimeWindowRange(windowPreset ?? windowDays, referenceDate);
  const sections: AiPromptContextSections = {
    strategy: true,
    meta: true,
    tiendanube: true,
    competitors: true,
    tasks: true,
    notes: true,
    ...(input.sections ?? {}),
  };

  const reportPeriodLabel = reportPeriod
    ? `${REPORT_MONTH_LABELS[reportPeriod.month] ?? "Mes"} ${reportPeriod.year}`
    : null;

  const headerParams = {
    clientName: client.name,
    refDateStr: formatReferenceDate(referenceDate),
    windowLabel: resolvedWindow.label,
    customQuestion,
    reportPeriodLabel,
    toneInstruction: tone ? buildOutputToneInstruction(tone) : null,
  };

  const blocks: string[] = [
    activePresets.length > 1
      ? buildCombinedPresetHeader(activePresets, headerParams)
      : buildPresetHeader(primaryPreset, headerParams),
  ];

  const contextParts: string[] = [];

  if (sections.strategy) {
    const lines = buildStrategySection(client, compact);
    if (lines.length > 0) {
      contextParts.push(`### Cliente & Estrategia\n${lines.join("\n")}`);
    }
    const extraProtocol = buildProtocolAndChangelogsLines(client, compact);
    if (extraProtocol.length > 0) {
      contextParts.push(`### Protocolo & Cambios del dossier\n${extraProtocol.join("\n")}`);
    }
  } else {
    contextParts.push(buildCompactIdentityLine(client));
  }

  if (sections.meta) {
    const lines = buildBudgetAndMetaSection(
      client,
      meta,
      metaChanges,
      resolvedWindow.label,
      compact,
    );
    if (lines.length > 0) {
      contextParts.push(
        `### Meta Ads & Presupuesto (${resolvedWindow.label})\n${lines.join("\n")}`,
      );
    }
  }

  if (sections.tiendanube) {
    const lines = buildTiendanubeSection(tiendanube);
    if (lines.length > 0) {
      contextParts.push(
        `### Tiendanube & ROAS Real (${resolvedWindow.label})\n${lines.join("\n")}`,
      );
    }
  }

  if (sections.competitors) {
    const lines = buildCompetitorsSection(competitors, compact);
    if (lines.length > 0) {
      contextParts.push(`### Competidores monitoreados\n${lines.join("\n")}`);
    }
  }

  if (sections.tasks) {
    const lines = buildTasksSection(tasks, compact);
    if (lines.length > 0) {
      contextParts.push(`### Tareas y entregables\n${lines.join("\n")}`);
    }
  }

  if (sections.notes) {
    const lines = buildNotesSection(notes, compact);
    if (lines.length > 0) {
      contextParts.push(`### Notas internas recientes\n${lines.join("\n")}`);
    }
  }

  if (
    activePresets.some(
      (id) =>
        id === "creativos_contenido" ||
        id === "estrategia_kickoff" ||
        id === "mejoras_proactivas",
    )
  ) {
    const holidayLines = buildUpcomingHolidaysLines(referenceDate, 45);
    if (holidayLines.length > 0) {
      contextParts.push(
        `### Próximos feriados / fechas (Argentina)\n${holidayLines.join("\n")}`,
      );
    }
  }

  if (extraNotes?.trim()) {
    contextParts.push(`### Notas adicionales del equipo\n${extraNotes.trim()}`);
  }

  const body =
    contextParts.length > 0
      ? contextParts.join("\n\n")
      : "_(Sin bloques de datos seleccionados.)_";

  blocks.push(`---\n## Contexto de ${client.name}\n\n${body}`);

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
