import { getArgentineHoliday } from "@/lib/argentinaHolidays";
import {
  aggregateAccountMetricRows,
  buildPeriodDelta,
  costPerResult,
} from "@/lib/meta/metricsCompare";
import type {
  ClientMetaOverviewData,
  ResultBreakdownItem,
} from "@/lib/meta/useClientMetaOverview";
import type { Client } from "@/lib/types";
import type { AiOutputToneId, AiTimeWindowId } from "./aiPromptTypes";

export interface ResolvedTimeWindow {
  id: AiTimeWindowId;
  label: string;
  shortLabel: string;
  startIso: string | null;
  endIso: string | null;
  daysApprox: number;
  metaOverviewWindowDays: 7 | 30;
  structureRange: 7 | 30 | "all";
}

function toUtcIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

const MONTH_NAMES_ES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

function formatMonthYearEs(year: number, monthIndex: number): string {
  const name = MONTH_NAMES_ES[monthIndex] ?? "mes";
  return `${name} ${year}`;
}

export function resolveTimeWindowRange(
  windowPreset: AiTimeWindowId,
  referenceDate: Date = new Date(),
): ResolvedTimeWindow {
  const year = referenceDate.getUTCFullYear();
  const month = referenceDate.getUTCMonth();

  if (windowPreset === 7) {
    return {
      id: 7,
      label: "últimos 7 días",
      shortLabel: "7d",
      startIso: null,
      endIso: null,
      daysApprox: 7,
      metaOverviewWindowDays: 7,
      structureRange: 7,
    };
  }

  if (windowPreset === 14) {
    return {
      id: 14,
      label: "últimos 14 días",
      shortLabel: "14d",
      startIso: null,
      endIso: null,
      daysApprox: 14,
      metaOverviewWindowDays: 30,
      structureRange: 30,
    };
  }

  if (windowPreset === 30) {
    return {
      id: 30,
      label: "últimos 30 días",
      shortLabel: "30d",
      startIso: null,
      endIso: null,
      daysApprox: 30,
      metaOverviewWindowDays: 30,
      structureRange: 30,
    };
  }

  if (windowPreset === "mtd") {
    const start = new Date(Date.UTC(year, month, 1));
    const end = new Date(Date.UTC(year, month, referenceDate.getUTCDate()));
    return {
      id: "mtd",
      label: `mes en curso (${formatMonthYearEs(year, month)} · MTD)`,
      shortLabel: "MTD",
      startIso: toUtcIsoDate(start),
      endIso: toUtcIsoDate(end),
      daysApprox: Math.max(1, referenceDate.getUTCDate()),
      metaOverviewWindowDays: 30,
      structureRange: 30,
    };
  }

  // last_month
  const prevMonthDate = new Date(Date.UTC(year, month - 1, 1));
  const prevYear = prevMonthDate.getUTCFullYear();
  const prevMonth = prevMonthDate.getUTCMonth();
  const lastDayPrevMonth = new Date(Date.UTC(year, month, 0));
  return {
    id: "last_month",
    label: `mes anterior (${formatMonthYearEs(prevYear, prevMonth)})`,
    shortLabel: "Mes ant.",
    startIso: toUtcIsoDate(prevMonthDate),
    endIso: toUtcIsoDate(lastDayPrevMonth),
    daysApprox: lastDayPrevMonth.getUTCDate(),
    metaOverviewWindowDays: 30,
    structureRange: "all",
  };
}

export function sliceRowsForTimeWindow<T extends { day: string }>(
  rows: T[],
  windowPreset: AiTimeWindowId,
  referenceDate: Date = new Date(),
): T[] {
  if (rows.length === 0) return [];
  const sorted = [...rows].sort((a, b) => a.day.localeCompare(b.day));
  const resolved = resolveTimeWindowRange(windowPreset, referenceDate);

  if (resolved.startIso && resolved.endIso) {
    return sorted.filter(
      (r) => r.day >= resolved.startIso! && r.day <= resolved.endIso!,
    );
  }

  const days = typeof windowPreset === "number" ? windowPreset : 30;
  const lastDay = sorted[sorted.length - 1]?.day;
  if (!lastDay) return sorted;
  const endMs = Date.parse(`${lastDay}T00:00:00Z`);
  if (Number.isNaN(endMs)) return sorted.slice(-days);
  const startIso = new Date(endMs - (days - 1) * 86_400_000)
    .toISOString()
    .slice(0, 10);
  return sorted.filter((r) => r.day >= startIso);
}

/**
 * Re-agrega el overview de Meta para ventanas que no vienen pre-calculadas en
 * `useClientMetaOverview` (`14d`, `mtd`, `last_month`). Si es `7` o `30`,
 * devuelve `meta` intacto.
 */
export function recomputeMetaForTimeWindow(
  meta: ClientMetaOverviewData,
  windowPreset: AiTimeWindowId,
  referenceDate: Date = new Date(),
): ClientMetaOverviewData {
  if (windowPreset === 7 || windowPreset === 30 || meta.allRows.length === 0) {
    return meta;
  }

  const allRows = meta.allRows;
  let windowRows = allRows;
  let prevWindowRows: typeof allRows = [];

  if (windowPreset === 14) {
    windowRows = allRows.slice(-14);
    prevWindowRows = allRows.slice(-28, -14);
  } else {
    const resolved = resolveTimeWindowRange(windowPreset, referenceDate);
    if (resolved.startIso && resolved.endIso) {
      windowRows = allRows.filter(
        (r) =>
          r.metric_date >= resolved.startIso! && r.metric_date <= resolved.endIso!,
      );
      const startMs = Date.parse(`${resolved.startIso}T00:00:00Z`);
      const endMs = Date.parse(`${resolved.endIso}T00:00:00Z`);
      if (!Number.isNaN(startMs) && !Number.isNaN(endMs)) {
        const spanMs = endMs - startMs + 86_400_000;
        const prevEndIso = toUtcIsoDate(new Date(startMs - 86_400_000));
        const prevStartIso = toUtcIsoDate(new Date(startMs - spanMs));
        prevWindowRows = allRows.filter(
          (r) => r.metric_date >= prevStartIso && r.metric_date <= prevEndIso,
        );
      }
    }
  }

  const cur = aggregateAccountMetricRows(windowRows);
  const prev = aggregateAccountMetricRows(prevWindowRows);

  const reach = windowRows.reduce((s, r) => s + (r.reach ?? 0), 0);
  const curPurchases = windowRows.reduce((s, r) => s + r.purchases, 0);
  const prevPurchases = prevWindowRows.reduce((s, r) => s + r.purchases, 0);
  const curMessages = windowRows.reduce((s, r) => s + r.messages, 0);
  const prevMessages = prevWindowRows.reduce((s, r) => s + r.messages, 0);
  const curLeads = windowRows.reduce((s, r) => s + r.leads, 0);
  const prevLeads = prevWindowRows.reduce((s, r) => s + r.leads, 0);
  const cpc = cur.clicks > 0 ? cur.spend / cur.clicks : 0;
  const curCpa = costPerResult(cur.spend, cur.results);
  const prevCpa = costPerResult(prev.spend, prev.results);

  const totals = {
    spend: cur.spend,
    impressions: cur.impressions,
    reach,
    clicks: cur.clicks,
    results: cur.results,
    purchases: curPurchases,
    messages: curMessages,
    leads: curLeads,
    ctr: cur.ctr,
    cpc,
    cpa: curCpa,
    roas: cur.roas,
    purchaseValue: cur.purchaseValue,
  };

  const deltas = {
    spend: buildPeriodDelta(cur.spend, prev.spend),
    results: buildPeriodDelta(cur.results, prev.results),
    purchases: buildPeriodDelta(curPurchases, prevPurchases),
    messages: buildPeriodDelta(curMessages, prevMessages),
    leads: buildPeriodDelta(curLeads, prevLeads),
    cpa: buildPeriodDelta(curCpa ?? 0, prevCpa ?? 0),
    roas: buildPeriodDelta(cur.roas ?? 0, prev.roas ?? 0),
    ctr: buildPeriodDelta(cur.ctr, prev.ctr),
    clicks: buildPeriodDelta(cur.clicks, prev.clicks),
    impressions: buildPeriodDelta(cur.impressions, prev.impressions),
  };

  const resultBreakdown: ResultBreakdownItem[] = (
    [
      {
        key: "purchases",
        label: "Compras",
        shortLabel: "Compras",
        unit: "compras",
        costLabel: "Costo / compra",
        total: curPurchases,
        cpa: costPerResult(cur.spend, curPurchases),
        pctChange: deltas.purchases.pctChange,
        accent: "#22C55E",
      },
      {
        key: "messages",
        label: "Mensajes",
        shortLabel: "Mensajes",
        unit: "msj.",
        costLabel: "Costo / msj.",
        total: curMessages,
        cpa: costPerResult(cur.spend, curMessages),
        pctChange: deltas.messages.pctChange,
        accent: "#8B5CF6",
      },
      {
        key: "leads",
        label: "Formularios / Leads",
        shortLabel: "Leads",
        unit: "leads",
        costLabel: "CPL",
        total: curLeads,
        cpa: costPerResult(cur.spend, curLeads),
        pctChange: deltas.leads.pctChange,
        accent: "#F59E0B",
      },
    ] as ResultBreakdownItem[]
  )
    .filter((item) => item.total > 0)
    .sort((a, b) => b.total - a.total);

  return {
    ...meta,
    currency:
      windowRows[windowRows.length - 1]?.currency ?? meta.currency ?? "ARS",
    windowRows,
    prevWindowRows,
    totals,
    deltas,
    resultBreakdown,
  };
}

export function buildUpcomingHolidaysLines(
  referenceDate: Date = new Date(),
  daysAhead = 45,
): string[] {
  const found: { date: string; name: string }[] = [];
  const start = new Date(
    Date.UTC(
      referenceDate.getUTCFullYear(),
      referenceDate.getUTCMonth(),
      referenceDate.getUTCDate(),
    ),
  );

  for (let i = 0; i <= daysAhead; i += 1) {
    const dt = new Date(start.getTime() + i * 86_400_000);
    const iso = toUtcIsoDate(dt);
    const holiday = getArgentineHoliday(iso);
    if (holiday) {
      found.push({ date: holiday.date, name: holiday.name });
      if (found.length >= 5) break;
    }
  }

  return found.map((h) => `- ${h.date}: ${h.name}`);
}

function truncateClean(text: string | undefined | null, maxLen: number): string {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

export function buildProtocolAndChangelogsLines(
  client: Client,
  compact: boolean,
): string[] {
  const dossier = client.dossier;
  const lines: string[] = [];

  const protocol = truncateClean(
    dossier.responseProtocol,
    compact ? 140 : 280,
  );
  if (protocol) {
    lines.push(`- Protocolo de respuesta / tono: ${protocol}`);
  }

  const templates = dossier.messageTemplates ?? [];
  if (templates.length > 0) {
    const limit = compact ? 2 : 4;
    const summary = templates
      .slice(0, limit)
      .map((t) => truncateClean(t.name || t.body, 55))
      .filter(Boolean)
      .join(" · ");
    if (summary) {
      lines.push(`- Plantillas frecuentes (${templates.length}): ${summary}`);
    }
  }

  const budgetLog = dossier.budgetChangelog ?? [];
  if (budgetLog.length > 0) {
    const limit = compact ? 2 : 4;
    lines.push(`- Cambios de presupuesto registrados (${Math.min(budgetLog.length, limit)}):`);
    for (const entry of budgetLog.slice(0, limit)) {
      const dateStr = entry.changedAt ? `[${entry.changedAt.slice(0, 10)}] ` : "";
      const targetStr = entry.target ? `${entry.target}: ` : "";
      const valueStr =
        entry.previousValue && entry.newValue
          ? `${entry.previousValue} → ${entry.newValue}`
          : entry.newValue || entry.previousValue;
      const text = truncateClean(`${targetStr}${valueStr}`, compact ? 80 : 140);
      if (text) lines.push(`  • ${dateStr}${text}`);
    }
  }

  const webLog = dossier.webChangelog ?? [];
  if (webLog.length > 0) {
    const limit = compact ? 2 : 4;
    lines.push(`- Cambios web / tienda registrados (${Math.min(webLog.length, limit)}):`);
    for (const entry of webLog.slice(0, limit)) {
      const dateStr = entry.date ? `[${entry.date}] ` : "";
      const versionStr = entry.version ? `(${entry.version}) ` : "";
      const text = truncateClean(entry.summary, compact ? 80 : 140);
      if (text) lines.push(`  • ${dateStr}${versionStr}${text}`);
    }
  }

  return lines;
}

export function buildOutputToneInstruction(tone: AiOutputToneId): string {
  if (tone === "whatsapp_corto") {
    return "Formato de salida: **WhatsApp corto** (escaneable, bullets breves, cero párrafos largos, directo al punto).";
  }
  if (tone === "profundo_interno") {
    return "Formato de salida: **Análisis profundo interno** (rigor técnico, hipótesis claras, riesgos, trade-offs y próximos pasos medibles para el equipo).";
  }
  return "Formato de salida: **Ejecutivo balanceado** (claro, profesional, sin humo ni relleno, listo para cliente o revisión de cuenta).";
}
