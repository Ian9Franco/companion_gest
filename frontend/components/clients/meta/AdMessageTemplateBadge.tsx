"use client";

import React, { useState } from "react";
import { ChevronRight, Loader2, MessageSquareText } from "lucide-react";
import type { ClientAd } from "@/lib/types";
import {
  extractFlowDetails,
  TEMPLATE_SOURCE_LABEL,
  type RemoteTemplateFlow,
} from "@/lib/meta/campaignsPanelHelpers";

const templateFlowsCache = new Map<string, RemoteTemplateFlow[]>();

export function AdMessageTemplateBadge({
  template,
  clientId,
}: {
  template: NonNullable<ClientAd["messageTemplate"]>;
  clientId?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remote, setRemote] = useState<{
    name?: string;
    text?: string;
    iceBreakers: string[];
  } | null>(null);

  const displayName = remote?.name ?? template.name;
  const displayText = remote?.text ?? template.text;
  const displayIceBreakers =
    remote?.iceBreakers?.length ? remote.iceBreakers : template.iceBreakers ?? [];

  const title =
    displayName ||
    (template.id ? `ID ${template.id}` : displayText ? displayText.slice(0, 48) : "Plantilla");
  const hasInlineDetails = Boolean(displayText || displayIceBreakers.length > 0);
  const canFetchRemote = Boolean(template.id && clientId && !hasInlineDetails);
  const clickable = hasInlineDetails || canFetchRemote;
  const channel = template.source ? TEMPLATE_SOURCE_LABEL[template.source] : null;

  const handleToggle = async () => {
    if (!clickable) return;
    const nextExpanded = !expanded;
    setExpanded(nextExpanded);

    if (!nextExpanded || !canFetchRemote || remote || loading || !clientId || !template.id) {
      return;
    }

    const cached = templateFlowsCache.get(clientId);
    if (cached) {
      const match = cached.find((f) => String(f.id ?? "") === String(template.id));
      if (match) {
        setRemote(extractFlowDetails(match));
        return;
      }
      setError("No se encontró esta plantilla en la Página vinculada.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/clients/${encodeURIComponent(clientId)}/meta-message-templates`);
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        flows?: RemoteTemplateFlow[];
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "No se pudo obtener el contenido de la plantilla desde Meta.");
        return;
      }
      const flows = Array.isArray(data.flows) ? data.flows : [];
      templateFlowsCache.set(clientId, flows);
      const match = flows.find((f) => String(f.id ?? "") === String(template.id));
      if (!match) {
        setError("Meta no devolvió contenido para este ID en la Página vinculada.");
        return;
      }
      setRemote(extractFlowDetails(match));
    } catch {
      setError("Error de red al consultar la plantilla.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 px-2 py-1 text-[10px]">
      <button
        type="button"
        onClick={() => void handleToggle()}
        className={`flex w-full items-center gap-1.5 text-left ${clickable ? "cursor-pointer" : "cursor-default"}`}
        title={
          displayName
            ? `Plantilla de mensaje: ${displayName}`
            : canFetchRemote
              ? "Click para traer el contenido de esta plantilla desde Meta"
              : "Plantilla de mensaje detectada en Meta"
        }
      >
        <MessageSquareText className="size-3 shrink-0 text-[var(--text-muted)]" />
        <span className="shrink-0 font-bold text-[var(--text-secondary)]">Plantilla:</span>
        <span className="min-w-0 flex-1 truncate font-semibold text-[var(--text-primary)]">
          {title}
        </span>
        {canFetchRemote && !expanded && (
          <span className="shrink-0 text-[9px] font-bold text-[var(--accent-secondary)]">
            Ver
          </span>
        )}
        {channel && (
          <span className="shrink-0 rounded-full border border-[var(--border-subtle)] px-1.5 py-px text-[9px] font-bold text-[var(--text-muted)]">
            {channel}
          </span>
        )}
        {clickable && (
          <ChevronRight
            className={`size-3 shrink-0 text-[var(--text-muted)] transition-transform ${expanded ? "rotate-90" : ""}`}
          />
        )}
      </button>
      {expanded && (
        <div className="mt-1.5 space-y-1 border-t border-[var(--border-subtle)] pt-1.5 text-[10.5px] text-[var(--text-secondary)]">
          {template.id && displayName && (
            <p className="font-mono text-[9.5px] text-[var(--text-muted)]">ID: {template.id}</p>
          )}
          {loading && (
            <p className="inline-flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
              <Loader2 className="size-3 animate-spin" /> Consultando plantilla en Meta…
            </p>
          )}
          {error && <p className="text-[10px] text-amber-600 dark:text-amber-400">{error}</p>}
          {displayText && <p className="whitespace-pre-wrap">{displayText}</p>}
          {displayIceBreakers.length > 0 && (
            <ul className="space-y-0.5 pt-0.5">
              {displayIceBreakers.map((q, idx) => (
                <li
                  key={`${q}-${idx}`}
                  className="rounded-md bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10px] text-[var(--text-primary)]"
                >
                  • {q}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
