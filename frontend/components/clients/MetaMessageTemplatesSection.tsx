"use client";

import React, { useMemo, useState } from "react";
import { Loader2, MessageSquareText, RefreshCw } from "lucide-react";
import { organicUsesMetaGraph } from "@/lib/meta/organicExternalFallback";
import type { ClientAdMessageTemplate } from "@/lib/types";

type MetaWelcomeFlow = {
  id: string;
  name?: string;
  is_used_in_ad?: boolean;
  eligible_platforms?: string[];
  last_update_time?: string;
  welcome_message_sequence?: unknown;
};

type MetaTemplatesResponse = {
  ok: boolean;
  error?: string;
  matched?: boolean;
  pageId?: string;
  pageName?: string;
  flows?: MetaWelcomeFlow[];
};

export type AdTemplateRef = {
  adName: string;
  template: ClientAdMessageTemplate;
};

function extractSequencePreview(seq: unknown): { text?: string; faqs: string[] } {
  const faqs: string[] = [];
  let text: string | undefined;

  const visit = (node: unknown, depth = 0) => {
    if (!node || depth > 5) return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item, depth + 1);
      return;
    }
    if (typeof node !== "object") return;
    const rec = node as Record<string, unknown>;
    if (!text) {
      for (const key of ["text", "greeting_text", "welcome_message", "content"]) {
        if (typeof rec[key] === "string" && rec[key].trim()) {
          text = rec[key].trim();
          break;
        }
      }
    }
    for (const key of ["ice_breakers", "quick_replies", "frequently_asked_questions"]) {
      const list = rec[key];
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        if (typeof item === "string" && item.trim()) {
          faqs.push(item.trim());
        } else if (item && typeof item === "object") {
          const itemRec = item as Record<string, unknown>;
          const label = itemRec.title ?? itemRec.question ?? itemRec.text ?? itemRec.content;
          if (typeof label === "string" && label.trim()) faqs.push(label.trim());
        }
      }
    }
    for (const val of Object.values(rec)) {
      if (val && typeof val === "object") visit(val, depth + 1);
    }
  };

  visit(seq);
  return { text, faqs: [...new Set(faqs)].slice(0, 6) };
}

interface MetaMessageTemplatesSectionProps {
  clientId: string;
  flavor?: string | null;
  adTemplates?: AdTemplateRef[];
}

export function MetaMessageTemplatesSection({
  clientId,
  flavor,
  adTemplates = [],
}: MetaMessageTemplatesSectionProps) {
  const usesMetaGraph = organicUsesMetaGraph(flavor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<MetaTemplatesResponse | null>(null);

  const flowById = useMemo(() => {
    const map = new Map<string, MetaWelcomeFlow>();
    for (const f of data?.flows ?? []) map.set(f.id, f);
    return map;
  }, [data?.flows]);

  if (!usesMetaGraph) return null;

  const loadFlows = async () => {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/clients/${encodeURIComponent(clientId)}/meta-message-templates`,
        { method: "GET", credentials: "same-origin" },
      );
      const json = (await res.json()) as MetaTemplatesResponse;
      if (!res.ok || !json.ok) {
        setError(json.error ?? "No se pudieron consultar las plantillas guardadas de Meta.");
        return;
      }
      setData(json);
    } catch {
      setError("Error de red consultando plantillas guardadas de Meta.");
    } finally {
      setLoading(false);
    }
  };

  const flows = data?.flows ?? [];

  return (
    <section className="rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] inline-flex items-center gap-1.5">
            <MessageSquareText className="w-3.5 h-3.5" />
            Plantillas en Meta Ads y Página (solo lectura)
          </h3>
          {data?.pageName && (
            <p className="text-[11px] text-[var(--text-muted)]">
              Página vinculada: <span className="font-semibold text-[var(--text-secondary)]">{data.pageName}</span>
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => void loadFlows()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-[11px] font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)] disabled:opacity-50 cursor-pointer"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          <span>{data ? "Actualizar de Meta" : "Consultar plantillas guardadas"}</span>
        </button>
      </div>

      {error && (
        <p className="text-xs text-amber-800 dark:text-amber-200 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2">
          {error}
        </p>
      )}

      {adTemplates.length > 0 && (
        <div className="space-y-2">
          <p className="text-[10.5px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
            Detectadas en anuncios sincronizados ({adTemplates.length})
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {adTemplates.map(({ adName, template }, idx) => {
              const matchedFlow = template.id ? flowById.get(template.id) : undefined;
              const seqPreview = matchedFlow
                ? extractSequencePreview(matchedFlow.welcome_message_sequence)
                : undefined;
              const displayName = template.name ?? matchedFlow?.name ?? "Plantilla sin nombre";
              const displayText = template.text ?? seqPreview?.text;
              const displayFaqs =
                template.iceBreakers && template.iceBreakers.length > 0
                  ? template.iceBreakers
                  : (seqPreview?.faqs ?? []);

              return (
                <div
                  key={`${adName}-${template.id ?? idx}`}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                      {displayName}
                    </span>
                    {template.source && (
                      <span className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-muted)]">
                        {template.source}
                      </span>
                    )}
                  </div>
                  <p className="text-[10.5px] text-[var(--text-muted)] truncate">
                    Anuncio: {adName}
                    {template.id ? ` · ID ${template.id}` : ""}
                  </p>
                  {displayText && (
                    <p className="text-xs text-[var(--text-secondary)] whitespace-pre-wrap">
                      {displayText}
                    </p>
                  )}
                  {displayFaqs.length > 0 && (
                    <ul className="flex flex-wrap gap-1 pt-1">
                      {displayFaqs.map((faq) => (
                        <li
                          key={faq}
                          className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]"
                        >
                          {faq}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {data && (
        <div className="space-y-2">
          <p className="text-[10.5px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
            Guardadas en la Página ({flows.length})
          </p>
          {!data.matched ? (
            <p className="text-xs text-[var(--text-muted)]">
              No se encontró una Página de Facebook vinculada a este perfil de Instagram en el Business Portfolio.
            </p>
          ) : flows.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              La Página no devolvió flujos de bienvenida guardados (`welcome_message_flows` vacío).
            </p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {flows.map((flow) => {
                const preview = extractSequencePreview(flow.welcome_message_sequence);
                return (
                  <div
                    key={flow.id}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--text-primary)]">
                        {flow.name ?? `Flujo ${flow.id}`}
                      </span>
                      {flow.is_used_in_ad && (
                        <span className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                          En uso en anuncio
                        </span>
                      )}
                    </div>
                    <p className="text-[10.5px] text-[var(--text-muted)]">
                      ID: {flow.id}
                      {flow.eligible_platforms?.length
                        ? ` · ${flow.eligible_platforms.join(", ")}`
                        : ""}
                    </p>
                    {preview.text && (
                      <p className="text-xs text-[var(--text-secondary)] whitespace-pre-wrap">
                        {preview.text}
                      </p>
                    )}
                    {preview.faqs.length > 0 && (
                      <ul className="flex flex-wrap gap-1 pt-1">
                        {preview.faqs.map((faq) => (
                          <li
                            key={faq}
                            className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]"
                          >
                            {faq}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
