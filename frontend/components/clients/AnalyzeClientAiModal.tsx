"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Loader2,
  RotateCcw,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { useAppStore } from "@/lib/store";
import { getSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { useClientMetaOverview } from "@/lib/meta/useClientMetaOverview";
import {
  computeWebMetaRoas,
  type MetaEntitySpendInput,
  type WebDailyInput,
} from "@/lib/meta/webMetaRoas";
import { fetchClientMetaStructureHistory } from "@/lib/meta/metaStructureChangesQuery";
import {
  CHANGE_KIND_META,
  ENTITY_LEVEL_LABEL,
  formatChangeDetails,
} from "@/lib/meta/changeFormat";
import {
  AI_PROMPT_PRESETS,
  AI_PROVIDERS,
  DEFAULT_AI_CONTEXT_SECTIONS,
  buildAiProviderLaunch,
  buildClientAiPrompt,
  loadAiPromptPrefs,
  saveAiPromptPrefs,
  type AiClientNoteSnapshot,
  type AiCompetitorSnapshot,
  type AiMetaChangeSnapshot,
  type AiPromptContextSections,
  type AiPromptPresetId,
  type AiProviderId,
  type AiTiendanubeSnapshot,
} from "@/lib/ai/clientPromptBuilder";
import type { Client, TaskItem } from "@/lib/types";

type TiendanubeApiResponse = {
  connected?: boolean;
  storeName?: string | null;
  metrics?: {
    day: string;
    ordersCount: number;
    grossSales: number;
    shippingTotal: number;
    currency?: string;
  }[];
};

type CompetitorsApiResponse = {
  ok?: boolean;
  competitors?: AiCompetitorSnapshot[];
};

interface AnalyzeClientAiModalProps {
  client: Client;
  clientTasks: TaskItem[];
  onClose: () => void;
}

function sliceRecentDays<T extends { day: string }>(rows: T[], windowDays: 7 | 30): T[] {
  if (rows.length === 0) return [];
  const sorted = [...rows].sort((a, b) => a.day.localeCompare(b.day));
  const lastDay = sorted[sorted.length - 1]?.day;
  if (!lastDay) return sorted;
  const endMs = Date.parse(`${lastDay}T00:00:00Z`);
  if (Number.isNaN(endMs)) return sorted.slice(-windowDays);
  const startIso = new Date(endMs - (windowDays - 1) * 86_400_000)
    .toISOString()
    .slice(0, 10);
  return sorted.filter((r) => r.day >= startIso);
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback abajo
  }
  try {
    const el = document.createElement("textarea");
    el.value = text;
    el.setAttribute("readonly", "");
    el.style.position = "fixed";
    el.style.opacity = "0";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function AnalyzeClientAiModal({
  client,
  clientTasks,
  onClose,
}: AnalyzeClientAiModalProps) {
  const { clientNotes, addDirectClientNote } = useAppStore();

  const initialPrefs = useMemo(() => loadAiPromptPrefs(), []);
  const [preset, setPreset] = useState<AiPromptPresetId>(initialPrefs.preset);
  const [windowDays, setWindowDays] = useState<7 | 30>(initialPrefs.windowDays);
  const [favoriteProvider, setFavoriteProvider] = useState<AiProviderId>(
    initialPrefs.provider,
  );
  const [sections, setSections] = useState<AiPromptContextSections>(
    DEFAULT_AI_CONTEXT_SECTIONS,
  );
  const [extraNotes, setExtraNotes] = useState("");
  const [customPrompt, setCustomPrompt] = useState<string | null>(null);

  const [tiendanubeRaw, setTiendanubeRaw] = useState<TiendanubeApiResponse | null>(null);
  const [tiendanubeLoading, setTiendanubeLoading] = useState(true);
  const [entitySpendRows, setEntitySpendRows] = useState<MetaEntitySpendInput[]>([]);
  const [competitors, setCompetitors] = useState<AiCompetitorSnapshot[]>([]);
  const [competitorsLoading, setCompetitorsLoading] = useState(true);
  const [metaChanges, setMetaChanges] = useState<AiMetaChangeSnapshot[]>([]);
  const [metaChangesLoading, setMetaChangesLoading] = useState(true);

  const [copied, setCopied] = useState(false);
  const [launchNotice, setLaunchNotice] = useState<string | null>(null);

  // Bloque colapsable para guardar la respuesta de la IA como nota del cliente
  const [saveReplyOpen, setSaveReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [savingReply, setSavingReply] = useState(false);
  const [replySaved, setReplySaved] = useState(false);

  const metaOverview = useClientMetaOverview(client.id, client.dossier, windowDays);

  const notesForClient = useMemo<AiClientNoteSnapshot[]>(
    () =>
      clientNotes
        .filter((n) => n.clientId === client.id)
        .map((n) => ({
          body: n.body,
          authorName: n.authorName,
          pinned: n.pinned,
          createdAt: n.createdAt,
        })),
    [clientNotes, client.id],
  );

  // Cerrar con Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  // Cargar caché de Tiendanube y Competidores en paralelo (0 requests a APIs externas)
  useEffect(() => {
    let cancelled = false;
    setTiendanubeLoading(true);
    setCompetitorsLoading(true);

    void fetch(`/api/clients/${encodeURIComponent(client.id)}/tiendanube/metrics`, {
      cache: "no-store",
      credentials: "same-origin",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json: TiendanubeApiResponse | null) => {
        if (!cancelled) setTiendanubeRaw(json);
      })
      .catch(() => {
        if (!cancelled) setTiendanubeRaw(null);
      })
      .finally(() => {
        if (!cancelled) setTiendanubeLoading(false);
      });

    void fetch(`/api/clients/${encodeURIComponent(client.id)}/competitors`, {
      cache: "no-store",
      credentials: "same-origin",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json: CompetitorsApiResponse | null) => {
        if (!cancelled && json?.ok && Array.isArray(json.competitors)) {
          setCompetitors(json.competitors);
        }
      })
      .catch(() => {
        if (!cancelled) setCompetitors([]);
      })
      .finally(() => {
        if (!cancelled) setCompetitorsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [client.id]);

  // Cargar cambios recientes de estructura de Meta Ads según ventana (solo lectura Supabase)
  useEffect(() => {
    let cancelled = false;
    setMetaChangesLoading(true);
    void fetchClientMetaStructureHistory(client.id, { range: windowDays, limit: 20 })
      .then(({ rows }) => {
        if (cancelled) return;
        const mapped: AiMetaChangeSnapshot[] = rows.map((row) => ({
          syncDate: row.sync_date,
          entityLevel: ENTITY_LEVEL_LABEL[row.entity_level] ?? row.entity_level,
          entityName: row.entity_name,
          changeKind: CHANGE_KIND_META[row.change_kind]?.label ?? row.change_kind,
          detail: formatChangeDetails(row).join(" · "),
          actorName: row.actor_name,
        }));
        setMetaChanges(mapped);
      })
      .catch(() => {
        if (!cancelled) setMetaChanges([]);
      })
      .finally(() => {
        if (!cancelled) setMetaChangesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [client.id, windowDays]);

  const scopedWebDaily = useMemo<WebDailyInput[]>(() => {
    if (!tiendanubeRaw?.connected) return [];
    const allWeb: WebDailyInput[] = (tiendanubeRaw.metrics ?? []).map((m) => ({
      day: m.day,
      ordersCount: Number(m.ordersCount ?? 0),
      grossSales: Number(m.grossSales ?? 0),
      shippingTotal: Number(m.shippingTotal ?? 0),
      currency: m.currency,
    }));
    return sliceRecentDays(allWeb, windowDays);
  }, [tiendanubeRaw, windowDays]);

  const webDateBounds = useMemo(() => {
    if (scopedWebDaily.length === 0) return null;
    const days = scopedWebDaily.map((w) => w.day).sort();
    return { minDay: days[0], maxDay: days[days.length - 1] };
  }, [scopedWebDaily]);

  // Gasto diario por anuncio para calcular ROAS solo-ventas exacto (igual que ClientWebMetaRoasPanel)
  useEffect(() => {
    if (!webDateBounds || !isSupabaseConfigured()) {
      setEntitySpendRows([]);
      return;
    }
    const supabase = getSupabaseClient();
    if (!supabase) return;
    let cancelled = false;
    void (async () => {
      const { data } = await supabase
        .from("client_ad_entity_metrics_daily")
        .select("entity_id, metric_date, spend")
        .eq("client_id", client.id)
        .eq("source", "meta")
        .eq("entity_level", "ad")
        .gte("metric_date", webDateBounds.minDay)
        .lte("metric_date", webDateBounds.maxDay);
      if (cancelled) return;
      setEntitySpendRows(
        (data ?? []).map((r) => ({
          entity_id: String(r.entity_id),
          metric_date: String(r.metric_date),
          spend: Number(r.spend ?? 0),
        })),
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [client.id, webDateBounds]);

  const tiendanubeSnapshot = useMemo<AiTiendanubeSnapshot | null>(() => {
    if (!tiendanubeRaw?.connected) return null;
    const currency =
      scopedWebDaily[scopedWebDaily.length - 1]?.currency ||
      metaOverview.currency ||
      "ARS";

    const metaForRange = webDateBounds
      ? metaOverview.allRows.filter(
          (r) =>
            r.metric_date >= webDateBounds.minDay &&
            r.metric_date <= webDateBounds.maxDay,
        )
      : metaOverview.windowRows;

    const roas =
      scopedWebDaily.length > 0
        ? computeWebMetaRoas({
            webDaily: scopedWebDaily,
            metaDaily: metaForRange.length > 0 ? metaForRange : metaOverview.windowRows,
            campaigns: client.dossier?.activeCampaigns ?? [],
            entitySpendRows,
            excludeShipping: true,
          })
        : null;

    return {
      connected: true,
      storeName: tiendanubeRaw.storeName ?? null,
      currency,
      roas,
    };
  }, [
    tiendanubeRaw,
    scopedWebDaily,
    webDateBounds,
    metaOverview.allRows,
    metaOverview.windowRows,
    metaOverview.currency,
    client.dossier?.activeCampaigns,
    entitySpendRows,
  ]);

  const generatedPrompt = useMemo(
    () =>
      buildClientAiPrompt(preset, {
        client,
        windowDays,
        meta: metaOverview,
        metaChanges,
        tiendanube: tiendanubeSnapshot,
        competitors,
        tasks: clientTasks,
        notes: notesForClient,
        sections,
        extraNotes,
      }),
    [
      preset,
      client,
      windowDays,
      metaOverview,
      metaChanges,
      tiendanubeSnapshot,
      competitors,
      clientTasks,
      notesForClient,
      sections,
      extraNotes,
    ],
  );

  const activePrompt = customPrompt ?? generatedPrompt;
  const isEdited = customPrompt !== null && customPrompt !== generatedPrompt;
  const isLoadingContext =
    metaOverview.loading ||
    tiendanubeLoading ||
    competitorsLoading ||
    metaChangesLoading;

  const handleSelectPreset = (nextPreset: AiPromptPresetId) => {
    setPreset(nextPreset);
    saveAiPromptPrefs({ preset: nextPreset });
    setCustomPrompt(null);
    setLaunchNotice(null);
  };

  const handleSelectWindow = (days: 7 | 30) => {
    setWindowDays(days);
    saveAiPromptPrefs({ windowDays: days });
    setCustomPrompt(null);
  };

  const toggleSection = (key: keyof AiPromptContextSections) => {
    setSections((prev) => ({ ...prev, [key]: !prev[key] }));
    setCustomPrompt(null);
  };

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(activePrompt);
    if (ok) {
      setCopied(true);
      setLaunchNotice(null);
      window.setTimeout(() => setCopied(false), 2200);
    }
  };

  const handleOpenProvider = async (providerId: AiProviderId) => {
    setFavoriteProvider(providerId);
    saveAiPromptPrefs({ provider: providerId });

    const providerMeta = AI_PROVIDERS.find((p) => p.id === providerId);
    const { url, passedViaUrl } = buildAiProviderLaunch(providerId, activePrompt);
    await copyTextToClipboard(activePrompt);
    window.open(url, "_blank", "noopener,noreferrer");

    if (passedViaUrl) {
      setLaunchNotice(
        `Abriendo ${providerMeta?.label ?? "IA"} con el prompt cargado (también quedó copiado al portapapeles).`,
      );
    } else {
      setLaunchNotice(
        `Prompt copiado al portapapeles — pegalo con Ctrl+V en ${providerMeta?.label ?? "la IA"}.`,
      );
    }
  };

  const handleSaveReplyAsNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed || savingReply) return;
    setSavingReply(true);
    setReplySaved(false);
    const presetMeta = AI_PROMPT_PRESETS.find((p) => p.id === preset);
    const dateTag = new Date().toLocaleDateString("es-AR", {
      day: "2-digit",
      month: "2-digit",
    });
    const noteBody = `[IA · ${presetMeta?.shortLabel ?? "Análisis"} · ${dateTag}]\n${trimmed}`;
    const targetSection = preset === "pauta_diagnostico" ? "marketing" : "summary";
    const ok = await addDirectClientNote(client.id, noteBody, targetSection, false);
    setSavingReply(false);
    if (ok) {
      setReplyText("");
      setReplySaved(true);
      window.setTimeout(() => setReplySaved(false), 3000);
    }
  };

  const hasMetaData = metaOverview.hasLinks !== false && metaOverview.windowRows.length > 0;
  const hasTiendanubeData = Boolean(tiendanubeSnapshot?.roas);

  const contextChips: {
    key: keyof AiPromptContextSections;
    label: string;
    detail: string;
    available: boolean;
  }[] = [
    {
      key: "meta",
      label: "Meta Ads",
      detail: metaOverview.loading
        ? "…"
        : hasMetaData
          ? `${metaOverview.windowRows.length}d${metaChanges.length > 0 ? ` · ${metaChanges.length} camb.` : ""}`
          : "sin datos",
      available: hasMetaData || Boolean(client.dossier?.activeCampaigns?.length),
    },
    {
      key: "tiendanube",
      label: "Tiendanube ROAS",
      detail: tiendanubeLoading
        ? "…"
        : hasTiendanubeData
          ? tiendanubeSnapshot?.roas?.realRoas != null
            ? `${tiendanubeSnapshot.roas.realRoas.toFixed(2)}x`
            : "conectada"
          : "sin tienda",
      available: hasTiendanubeData,
    },
    {
      key: "competitors",
      label: "Competidores",
      detail: competitorsLoading ? "…" : `${competitors.length}`,
      available: competitors.length > 0,
    },
    {
      key: "tasks",
      label: "Tareas",
      detail: `${clientTasks.length}`,
      available: clientTasks.length > 0,
    },
    {
      key: "notes",
      label: "Notas",
      detail: `${notesForClient.length}`,
      available: notesForClient.length > 0,
    },
    {
      key: "strategy",
      label: "Estrategia",
      detail: "dossier",
      available: true,
    },
  ];

  // Mostrar primero el proveedor favorito
  const orderedProviders = useMemo(() => {
    const fav = AI_PROVIDERS.find((p) => p.id === favoriteProvider);
    const rest = AI_PROVIDERS.filter((p) => p.id !== favoriteProvider);
    return fav ? [fav, ...rest] : AI_PROVIDERS;
  }, [favoriteProvider]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`Analizar ${client.name} en tu IA`}
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-6 pt-5 pb-4 border-b border-[var(--border-subtle)]">
          <div className="space-y-0.5 min-w-0">
            <h2 className="inline-flex items-center gap-2 font-editorial text-xl font-bold text-[var(--text-primary)]">
              <Sparkles className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
              Analizar en tu IA · {client.name}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Armá el prompt con el contexto real del cliente (métricas, cambios Meta, top anuncios, ROAS, notas y tareas) y abrilo en tu IA favorita.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-full p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-canvas)] cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {/* Presets */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {AI_PROMPT_PRESETS.map((item) => {
              const active = preset === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectPreset(item.id)}
                  className={`text-left rounded-2xl border p-3 transition-all cursor-pointer ${
                    active
                      ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/8 shadow-xs"
                      : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 hover:border-[var(--text-muted)]/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[var(--text-primary)]">
                      {item.label}
                    </span>
                    {active && (
                      <span className="w-2 h-2 rounded-full bg-[var(--accent-primary)] shrink-0" />
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--text-muted)] leading-snug">
                    {item.description}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Ventana + Contexto incluido */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {contextChips.map((chip) => {
                const enabled = sections[chip.key];
                return (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => toggleSection(chip.key)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                      enabled && chip.available
                        ? "border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/10 text-[var(--text-primary)]"
                        : enabled
                          ? "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]"
                          : "border-[var(--border-subtle)] bg-transparent text-[var(--text-muted)] opacity-55 line-through"
                    }`}
                    title={
                      enabled
                        ? `Quitar ${chip.label} del prompt`
                        : `Incluir ${chip.label} en el prompt`
                    }
                  >
                    <span>{chip.label}</span>
                    <span className="text-[10px] opacity-75">({chip.detail})</span>
                  </button>
                );
              })}
            </div>

            <div className="inline-flex rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-[11px] font-bold shrink-0">
              {([7, 30] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => handleSelectWindow(days)}
                  className={`rounded-full px-2.5 py-1 transition-colors cursor-pointer ${
                    windowDays === days
                      ? "bg-[var(--text-primary)] text-[var(--bg-surface)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {days}d
                </button>
              ))}
            </div>
          </div>

          {/* Nota adicional opcional */}
          <div>
            <input
              type="text"
              value={extraNotes}
              onChange={(e) => {
                setExtraNotes(e.target.value);
                setCustomPrompt(null);
              }}
              placeholder="Nota opcional para la IA (ej. «El cliente quiere subir presupuesto 20% en mayo»)"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </div>

          {/* Prompt preview / editor */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] inline-flex items-center gap-1.5">
                Prompt generado
                {isLoadingContext && (
                  <span className="inline-flex items-center gap-1 normal-case font-semibold text-[var(--accent-primary)]">
                    <Loader2 className="w-3 h-3 animate-spin" /> completando datos…
                  </span>
                )}
              </span>
              <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                {isEdited && (
                  <button
                    type="button"
                    onClick={() => setCustomPrompt(null)}
                    className="inline-flex items-center gap-1 font-bold text-[var(--accent-primary)] hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> Restablecer
                  </button>
                )}
                <span>{activePrompt.length.toLocaleString("es-AR")} caracteres</span>
              </div>
            </div>
            <textarea
              value={activePrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              rows={10}
              spellCheck={false}
              className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 font-mono text-[11.5px] leading-relaxed text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)] resize-y"
            />
          </div>

          {launchNotice && (
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              {launchNotice}
            </div>
          )}

          {/* Bloque colapsable: guardar respuesta de la IA como nota del cliente */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 overflow-hidden">
            <button
              type="button"
              onClick={() => setSaveReplyOpen((v) => !v)}
              className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
            >
              <span className="inline-flex items-center gap-1.5">
                <BookmarkPlus className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                Guardar respuesta de la IA en las notas del cliente
              </span>
              {saveReplyOpen ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
            {saveReplyOpen && (
              <form
                onSubmit={handleSaveReplyAsNote}
                className="px-3.5 pb-3.5 space-y-2 border-t border-[var(--border-subtle)] pt-3"
              >
                <textarea
                  rows={4}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Pegá acá el diagnóstico o resumen que te devolvió ChatGPT, Claude o Gemini para dejarlo guardado en la ficha…"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-primary)] resize-y"
                />
                <div className="flex items-center justify-between gap-2">
                  {replySaved ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                      <Check className="w-3.5 h-3.5" /> Guardada en las notas del cliente
                    </span>
                  ) : (
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Se guarda en el panel de Notas rápidas visible para el equipo.
                    </span>
                  )}
                  <button
                    type="submit"
                    disabled={savingReply || !replyText.trim()}
                    className="rounded-full bg-[var(--accent-primary)] text-white px-3.5 py-1.5 text-[11px] font-bold hover:opacity-90 disabled:opacity-40 cursor-pointer transition-opacity"
                  >
                    {savingReply ? "Guardando…" : "Guardar como nota"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-6 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/40">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--text-primary)] text-[var(--bg-surface)] px-4 py-2 text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5" /> Prompt copiado
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" /> Copiar prompt
              </>
            )}
          </button>

          <div className="flex flex-wrap items-center gap-1.5">
            {orderedProviders.map((provider) => {
              const isFav = provider.id === favoriteProvider;
              return (
                <button
                  key={provider.id}
                  type="button"
                  onClick={() => void handleOpenProvider(provider.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                    isFav
                      ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/12 text-[var(--text-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent-primary)] text-[var(--text-primary)]"
                  }`}
                  title={
                    provider.supportsQueryParam
                      ? `Abrir en ${provider.label} (y copiar al portapapeles)`
                      : `Copiar prompt y abrir ${provider.label}`
                  }
                >
                  {isFav && (
                    <Star className="w-3 h-3 fill-current text-[var(--accent-primary)]" />
                  )}
                  <span>{provider.label}</span>
                  <ExternalLink className="w-3 h-3 opacity-70" />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
