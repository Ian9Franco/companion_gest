"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  BrainCircuit,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Plus,
  RefreshCw,
} from "lucide-react";
import { openAiPromptDrawer } from "@/lib/ai/aiDrawerEvents";
import { useAppStore } from "@/lib/store";
import type { Client, TaskPriority } from "@/lib/types";

export interface StructuredPautaDiagnosis {
  health: "ok" | "warn" | "bad";
  headline: string;
  pacingRead: string;
  roasRead: string;
  findings: string[];
  actions: Array<{
    title: string;
    impact: "alto" | "medio" | "bajo";
    hypothesis: string;
    target?: string;
  }>;
  alerts: string[];
}

function normalizeDiagnosis(raw: unknown): StructuredPautaDiagnosis | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const health =
    obj.health === "ok" || obj.health === "warn" || obj.health === "bad" ? obj.health : "warn";
  const headline = typeof obj.headline === "string" ? obj.headline.trim() : "";
  if (!headline) return null;
  return {
    health,
    headline,
    pacingRead: typeof obj.pacingRead === "string" ? obj.pacingRead : "",
    roasRead: typeof obj.roasRead === "string" ? obj.roasRead : "",
    findings: Array.isArray(obj.findings) ? obj.findings.map(String) : [],
    actions: Array.isArray(obj.actions)
      ? obj.actions
          .map((a) => {
            if (!a || typeof a !== "object") return null;
            const rec = a as Record<string, unknown>;
            const title = typeof rec.title === "string" ? rec.title.trim() : "";
            if (!title) return null;
            const impact: "alto" | "medio" | "bajo" =
              rec.impact === "alto" || rec.impact === "bajo" ? rec.impact : "medio";
            return {
              title,
              impact,
              hypothesis: typeof rec.hypothesis === "string" ? rec.hypothesis : "",
              target: typeof rec.target === "string" ? rec.target : undefined,
            };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null)
      : [],
    alerts: Array.isArray(obj.alerts) ? obj.alerts.map(String) : [],
  };
}

function buildCompactPautaPrompt(client: Client): string {
  const campaigns = (client.dossier?.activeCampaigns ?? []).slice(0, 12).map((c) => ({
    name: c.name,
    status: c.status,
    effectiveStatus: c.metaEffectiveStatus,
    dailyBudget: c.dailyBudget,
    monthlyBudget: c.monthlyBudget,
    spend7d: c.metaSevenDaySpend,
    roas7d: c.metaSevenDayRoas,
    purchases7d: c.metaSevenDayPurchases,
    messages7d: c.metaSevenDayMessages,
    leads7d: c.metaSevenDayLeads,
  }));

  return `Sos un especialista senior en performance y Meta Ads para agencias.
Analizá los datos del cliente "${client.name}" (${client.industryCategory}) y respondé ÚNICAMENTE un JSON válido con esta estructura exacta:
{
  "health": "ok" | "warn" | "bad",
  "headline": "resumen ejecutivo de 1 frase",
  "pacingRead": "lectura breve del ritmo de inversión / presupuesto",
  "roasRead": "lectura breve de ROAS / eficiencia de resultados",
  "findings": ["hallazgo concreto 1", "hallazgo concreto 2"],
  "actions": [
    {
      "title": "acción concreta a ejecutar",
      "impact": "alto" | "medio" | "bajo",
      "hypothesis": "por qué debería mejorar los resultados",
      "target": "nombre de campaña opcional"
    }
  ],
  "alerts": ["alerta crítica si corresponde"]
}

Presupuesto declarado: ${client.dossier?.marketingBudget || "no informado"}
Campañas registradas (${campaigns.length}):
${JSON.stringify(campaigns, null, 2)}

Reglas: no inventes cifras que no estén en el JSON, sé directo y en español rioplatense.`;
}

function mapImpactToPriority(impact: "alto" | "medio" | "bajo"): TaskPriority {
  if (impact === "alto") return "alta";
  if (impact === "bajo") return "baja";
  return "media";
}

const HEALTH_META = {
  ok: {
    label: "Saludable",
    cls: "border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
    Icon: CheckCircle2,
  },
  warn: {
    label: "Atención",
    cls: "border-amber-500/45 bg-amber-500/12 text-amber-700 dark:text-amber-300",
    Icon: AlertTriangle,
  },
  bad: {
    label: "Crítico",
    cls: "border-rose-500/45 bg-rose-500/12 text-rose-700 dark:text-rose-300",
    Icon: AlertTriangle,
  },
} as const;

/**
 * Etapa 2D: Diagnóstico estructurado (JSON) de campañas en Marketing & Ads,
 * con semáforo, último resultado cacheado en `client_ai_runs` y botón "Crear tarea".
 */
export function StructuredPautaDiagnosisCard({ client }: { client: Client }) {
  const { addTask, currentUser } = useAppStore();
  const [expanded, setExpanded] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [diagnosis, setDiagnosis] = useState<StructuredPautaDiagnosis | null>(null);
  const [meta, setMeta] = useState<{ modelId?: string; createdAt?: string } | null>(null);
  const [createdTasks, setCreatedTasks] = useState<Record<number, boolean>>({});

  // Carga el último diagnóstico guardado sin gastar tokens
  useEffect(() => {
    let cancelled = false;
    fetch(
      `/api/ai/runs?clientId=${encodeURIComponent(client.id)}&preset=pauta_diagnostico_json`,
      { cache: "no-store" },
    )
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            ok?: boolean;
            run?: { output_json?: unknown; model_id?: string; created_at?: string } | null;
          } | null,
        ) => {
          if (cancelled || !data?.ok || !data.run) return;
          const parsed = normalizeDiagnosis(data.run.output_json);
          if (parsed) {
            setDiagnosis(parsed);
            setMeta({ modelId: data.run.model_id, createdAt: data.run.created_at });
          }
        },
      )
      .catch(() => {
        /* ignore */
      });
    return () => {
      cancelled = true;
    };
  }, [client.id]);

  const handleGenerate = async () => {
    setLoading(true);
    setError(null);
    setCreatedTasks({});
    try {
      const res = await fetch("/api/ai/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: client.id,
          preset: "pauta_diagnostico_json",
          windowDays: 7,
          outputFormat: "json",
          prompt: buildCompactPautaPrompt(client),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        code?: string;
        json?: unknown;
        modelId?: string;
        error?: string;
      };
      if (data.code === "not_configured") {
        openAiPromptDrawer({
          scope: "client",
          clientId: client.id,
          preset: "pauta_diagnostico",
        });
        return;
      }
      if (!res.ok || !data.ok) {
        setError(data.error || "No se pudo generar el diagnóstico.");
        return;
      }
      const parsed = normalizeDiagnosis(data.json);
      if (!parsed) {
        setError("La respuesta de IA no vino en formato JSON válido. Probá de nuevo.");
        return;
      }
      setDiagnosis(parsed);
      setMeta({ modelId: data.modelId, createdAt: new Date().toISOString() });
      setExpanded(true);
    } catch {
      setError("Error de red al generar el diagnóstico.");
    } finally {
      setLoading(false);
    }
  };

  const handleCreateTask = (idx: number, action: StructuredPautaDiagnosis["actions"][number]) => {
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const description = [
      action.hypothesis ? `Hipótesis: ${action.hypothesis}` : "",
      action.target ? `Campaña / target: ${action.target}` : "",
      "Creada desde Diagnóstico IA de Pauta.",
    ]
      .filter(Boolean)
      .join("\n");

    addTask({
      clientId: client.id,
      itemType: "task",
      title: action.title,
      description,
      status: "a_planificar",
      priority: mapImpactToPriority(action.impact),
      category: "Meta Ads",
      contentType: "Otro",
      platforms: [],
      notes: "",
      internalNotes: "Creada desde Diagnóstico IA de Pauta.",
      planYear: now.getFullYear(),
      planMonth: now.getMonth(),
      planDay: now.getDate(),
      dayIndex: now.getDay(),
      durationDays: 1,
      startTime: "10:00",
      endTime: "10:30",
      dueDate: today,
      assigneeIds: currentUser ? [currentUser.id] : [],
      subtasks: [],
      tags: ["IA", "Meta Ads"],
    });
    setCreatedTasks((prev) => ({ ...prev, [idx]: true }));
  };

  const healthCfg = diagnosis ? HEALTH_META[diagnosis.health] : null;

  return (
    <section className="rounded-[22px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex cursor-pointer items-center gap-2 text-left"
        >
          <BrainCircuit className="h-4 w-4 text-[var(--ui-accent-ink)]" />
          <span className="text-sm font-bold text-[var(--text-primary)]">
            Diagnóstico IA estructurado
          </span>
          {healthCfg ? (
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${healthCfg.cls}`}
            >
              <healthCfg.Icon className="h-3 w-3" />
              {healthCfg.label}
            </span>
          ) : null}
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          )}
        </button>

        <div className="flex items-center gap-2">
          {meta?.createdAt ? (
            <span className="hidden text-[10.5px] text-[var(--text-muted)] sm:inline">
              {new Date(meta.createdAt).toLocaleDateString("es-AR", {
                day: "2-digit",
                month: "2-digit",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          ) : null}
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleGenerate()}
            className="ui-action inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold disabled:opacity-55"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            {diagnosis ? "Actualizar" : "Diagnosticar"}
          </button>
        </div>
      </div>

      {error ? (
        <p role="alert" className="text-xs font-semibold text-rose-500">
          {error}
        </p>
      ) : null}

      {expanded && diagnosis ? (
        <div className="space-y-3 border-t border-[var(--border-subtle)] pt-3">
          <p className="text-sm font-bold text-[var(--text-primary)]">{diagnosis.headline}</p>

          {(diagnosis.pacingRead || diagnosis.roasRead) && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {diagnosis.pacingRead ? (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Pacing / Presupuesto
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-primary)]">{diagnosis.pacingRead}</p>
                </div>
              ) : null}
              {diagnosis.roasRead ? (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    ROAS / Eficiencia
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-primary)]">{diagnosis.roasRead}</p>
                </div>
              ) : null}
            </div>
          )}

          {diagnosis.alerts.length > 0 ? (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-2.5 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-300">
                Alertas
              </p>
              {diagnosis.alerts.map((al, i) => (
                <p key={i} className="text-xs text-[var(--text-primary)]">
                  • {al}
                </p>
              ))}
            </div>
          ) : null}

          {diagnosis.findings.length > 0 ? (
            <div className="space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Hallazgos clave
              </p>
              <ul className="space-y-1 text-xs text-[var(--text-secondary)]">
                {diagnosis.findings.map((f, i) => (
                  <li key={i}>• {f}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {diagnosis.actions.length > 0 ? (
            <div className="space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Acciones recomendadas
              </p>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {diagnosis.actions.map((action, idx) => {
                  const created = Boolean(createdTasks[idx]);
                  return (
                    <div
                      key={idx}
                      className="flex flex-col justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-bold text-[var(--text-primary)]">
                            {action.title}
                          </p>
                          <span
                            className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9.5px] font-bold uppercase ${
                              action.impact === "alto"
                                ? "bg-rose-500/15 text-rose-600 dark:text-rose-300"
                                : action.impact === "medio"
                                  ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                  : "bg-slate-500/15 text-[var(--text-muted)]"
                            }`}
                          >
                            {action.impact}
                          </span>
                        </div>
                        {action.hypothesis ? (
                          <p className="text-[11px] leading-snug text-[var(--text-secondary)]">
                            {action.hypothesis}
                          </p>
                        ) : null}
                        {action.target ? (
                          <p className="text-[10px] font-mono text-[var(--text-muted)]">
                            Target: {action.target}
                          </p>
                        ) : null}
                      </div>

                      <button
                        type="button"
                        disabled={created}
                        onClick={() => handleCreateTask(idx, action)}
                        className="inline-flex w-fit cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)] hover:border-[var(--ui-accent)] disabled:opacity-65"
                      >
                        {created ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-500" /> Tarea creada
                          </>
                        ) : (
                          <>
                            <Plus className="h-3 w-3" /> Crear tarea
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      ) : expanded ? (
        <p className="text-xs text-[var(--text-muted)]">
          Generá un diagnóstico estructurado con semáforo y acciones convertibles a tareas en 1 click.
          Si tu flavor no tiene API key cargada, se abrirá el asistente de prompts de Etapa 1.
        </p>
      ) : null}
    </section>
  );
}
