import {
  formatServiceFrequency,
  normalizeTaskPriority,
  type Client,
  type TaskItem,
} from "@/lib/types";
import { isMetaCampaignCompleted } from "@/lib/meta/campaignDeliveryFilters";
import type { AiOutputToneId, AiPortfolioPresetId } from "./aiPromptTypes";
import { buildOutputToneInstruction } from "./aiPromptExtraContext";

const ALERT_STATUSES = new Set([
  "DISAPPROVED",
  "WITH_ISSUES",
  "PENDING_REVIEW",
  "CON ERRORES",
  "RECHAZADO",
]);

const ACTIVE_TASK_STATUSES = new Set([
  "a_planificar",
  "planificada",
  "en_progreso",
  "en_revision",
  "borrador",
]);

function isAlertAdStatus(status?: string): boolean {
  const s = (status ?? "").trim().toUpperCase();
  return (
    ALERT_STATUSES.has(s) ||
    s.includes("DISAPPROV") ||
    s.includes("ISSUE") ||
    s.includes("ERROR")
  );
}

function isActiveAdStatus(status?: string): boolean {
  const s = (status ?? "").trim().toUpperCase();
  return s === "ACTIVE" || s === "ACTIVA" || s === "ACTIVO";
}

function formatReferenceDate(date: Date): string {
  return date.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function truncateText(text: string | undefined | null, maxLen: number): string {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

export interface PortfolioClientRow {
  client: Client;
  activeCampaigns: number;
  pausedCampaigns: number;
  activeAds: number;
  alertAds: number;
  openTasks: number;
  urgentTasks: number;
  notesCount: number;
}

export interface BuildPortfolioPromptInput {
  agencyName: string;
  clients: Client[];
  tasks: TaskItem[];
  notesCountByClient?: Record<string, number>;
  tone?: AiOutputToneId;
  compact?: boolean;
  customQuestion?: string;
  extraNotes?: string;
  referenceDate?: Date;
}

export function summarizePortfolioClients(
  clients: Client[],
  tasks: TaskItem[],
  notesCountByClient: Record<string, number> = {},
): PortfolioClientRow[] {
  const tasksByClient = new Map<string, { open: number; urgent: number }>();
  for (const t of tasks) {
    if (!t.clientId || !ACTIVE_TASK_STATUSES.has(t.status)) continue;
    const entry = tasksByClient.get(t.clientId) ?? { open: 0, urgent: 0 };
    entry.open += 1;
    const prio = normalizeTaskPriority(t.priority);
    if (prio === "alta") entry.urgent += 1;
    tasksByClient.set(t.clientId, entry);
  }

  return clients
    .filter((c) => !c.archivedAt)
    .map((client) => {
      const campaigns = (client.dossier?.activeCampaigns ?? []).filter(
        (c) => !c.metaAbsent && !isMetaCampaignCompleted(c),
      );
      let activeCampaigns = 0;
      let pausedCampaigns = 0;
      let activeAds = 0;
      let alertAds = 0;

      for (const camp of campaigns) {
        if (camp.status === "activa") activeCampaigns += 1;
        else pausedCampaigns += 1;
        for (const set of camp.adSets ?? []) {
          if (set.metaAbsent) continue;
          for (const ad of set.ads ?? []) {
            if (ad.metaAbsent) continue;
            if (isActiveAdStatus(ad.status)) activeAds += 1;
            if (isAlertAdStatus(ad.status)) alertAds += 1;
          }
        }
      }

      const taskStats = tasksByClient.get(client.id) ?? { open: 0, urgent: 0 };
      return {
        client,
        activeCampaigns,
        pausedCampaigns,
        activeAds,
        alertAds,
        openTasks: taskStats.open,
        urgentTasks: taskStats.urgent,
        notesCount: notesCountByClient[client.id] ?? 0,
      };
    })
    .sort((a, b) => {
      if (b.alertAds !== a.alertAds) return b.alertAds - a.alertAds;
      if (b.urgentTasks !== a.urgentTasks) return b.urgentTasks - a.urgentTasks;
      if (b.activeCampaigns !== a.activeCampaigns) {
        return b.activeCampaigns - a.activeCampaigns;
      }
      if (b.openTasks !== a.openTasks) return b.openTasks - a.openTasks;
      return a.client.name.localeCompare(b.client.name, "es");
    });
}

export function buildPortfolioAiPrompt(
  preset: AiPortfolioPresetId,
  input: BuildPortfolioPromptInput,
): string {
  const {
    agencyName,
    clients,
    tasks,
    notesCountByClient = {},
    tone = "ejecutivo",
    compact = false,
    customQuestion,
    extraNotes,
    referenceDate = new Date(),
  } = input;

  const rows = summarizePortfolioClients(clients, tasks, notesCountByClient);
  const maxClients = compact ? 10 : 25;
  const visibleRows = rows.slice(0, maxClients);

  const totalActiveAds = rows.reduce((s, r) => s + r.activeAds, 0);
  const totalAlertAds = rows.reduce((s, r) => s + r.alertAds, 0);
  const withActiveAds = rows.filter((r) => r.activeCampaigns > 0).length;
  const totalOpenTasks = rows.reduce((s, r) => s + r.openTasks, 0);

  const headerLines =
    preset === "cartera_libre"
      ? [
          `Actuá como Director de Operaciones y Performance de la agencia **${agencyName}** (fecha: ${formatReferenceDate(referenceDate)}).`,
          `Respondé esta consulta transversal sobre la cartera usando estrictamente los datos provistos abajo (si falta un dato, indicalo sin inventarlo):`,
          ``,
          `> ${customQuestion?.trim() || "(Escribí acá tu consulta sobre la cartera de clientes.)"}`,
          ``,
          buildOutputToneInstruction(tone),
        ]
      : [
          `Actuá como Director de Operaciones y Performance de la agencia **${agencyName}** (fecha de corte: ${formatReferenceDate(referenceDate)}).`,
          `Necesito un **brief de priorización de cartera** para organizar al equipo.`,
          ``,
          `Por favor entregá:`,
          `1. **Top 3 clientes que requieren intervención urgente hoy** y exactamente por qué (alertas en anuncios, tareas críticas vencidas/urgentes o riesgo operativo).`,
          `2. **Balance de pauta y carga operativa**: qué cuentas están activas sin entregables, cuáles tienen cuello de botella y dónde conviene reasignar foco.`,
          `3. **Checklist de las próximas 48 horas**: acciones concretas ordenadas por impacto.`,
          `4. **Datos que conviene verificar antes de decidir** (ej. métricas de ROAS/pacing en la ficha individual de cada cliente).`,
          ``,
          `Usá español rioplatense claro. Basate estrictamente en el snapshot de abajo; no inventes métricas ni ROAS que no figuren acá.`,
          buildOutputToneInstruction(tone),
        ];

  const contextLines: string[] = [
    `### Resumen global de cartera`,
    `- Clientes activos: ${rows.length} · Con pauta activa: ${withActiveAds}`,
    `- Anuncios activos: ${totalActiveAds} · Anuncios con alerta: ${totalAlertAds}`,
    `- Tareas abiertas / en curso: ${totalOpenTasks}`,
    ``,
    `### Detalle por cliente (${visibleRows.length} de ${rows.length}, ordenados por urgencia)`,
  ];

  for (const row of visibleRows) {
    const { client } = row;
    const parts: string[] = [];
    if (row.alertAds > 0) parts.push(`⚠ ${row.alertAds} anuncio(s) con alerta`);
    parts.push(`campañas: ${row.activeCampaigns} act. / ${row.pausedCampaigns} paus.`);
    parts.push(`anuncios act.: ${row.activeAds}`);
    if (row.openTasks > 0) {
      parts.push(
        `tareas: ${row.openTasks} abiertas${row.urgentTasks > 0 ? ` (${row.urgentTasks} alta/urgente)` : ""}`,
      );
    }
    if (client.dossier?.budget?.totalAmount) {
      parts.push(
        `presup.: ${client.dossier.budget.currency} ${Math.round(client.dossier.budget.totalAmount).toLocaleString("es-AR")}`,
      );
    } else if (!compact && client.dossier?.marketingBudget?.trim()) {
      parts.push(`presup.: ${truncateText(client.dossier.marketingBudget, 60)}`);
    }
    if (!compact && client.nextMilestone?.trim()) {
      parts.push(`hito: ${truncateText(client.nextMilestone, 60)}`);
    }
    if (!compact && row.notesCount > 0) {
      parts.push(`${row.notesCount} nota(s)`);
    }
    if (!compact) {
      const activeServices = (client.dossier?.services ?? [])
        .filter((s) => s.active)
        .map((s) => `${s.customLabel?.trim() || s.type} (${formatServiceFrequency(s)})`)
        .slice(0, 3);
      if (activeServices.length > 0) {
        parts.push(`servicios: ${activeServices.join(", ")}`);
      }
    }

    contextLines.push(`- **${client.name}** (${client.industryCategory}): ${parts.join(" · ")}`);
  }

  if (rows.length > visibleRows.length) {
    contextLines.push(`- (+${rows.length - visibleRows.length} clientes adicionales omitidos)`);
  }

  if (extraNotes?.trim()) {
    contextLines.push(``, `### Notas adicionales del equipo`, extraNotes.trim());
  }

  return `${headerLines.join("\n")}\n\n---\n## Contexto de Cartera · ${agencyName}\n\n${contextLines.join("\n")}`;
}
