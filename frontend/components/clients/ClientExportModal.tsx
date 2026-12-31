"use client";

import React, { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy, Download, FileDown, X } from "lucide-react";
import type { Client, ClientSavedNote } from "@/lib/types";

interface ClientExportModalProps {
  open: boolean;
  onClose: () => void;
  client: Client;
  notes: ClientSavedNote[];
}

interface ExportOptions {
  identity: boolean;
  strategy: boolean;
  promosAndProtocol: boolean;
  campaigns: boolean;
  notes: boolean;
  history: boolean;
  onlyAgentsHistory: boolean;
}

export function isAgentAuthor(authorName?: string, viaAgent?: boolean): boolean {
  if (viaAgent) return true;
  return /·\s*agente\b|\bagente\s*\(/i.test(authorName ?? "");
}

/**
 * Exportación selectiva del dossier de un cliente en Markdown limpio
 * (copiable o descargable como `.md`), con checkboxes claros en vez de selección manual.
 */
export function ClientExportModal({
  open,
  onClose,
  client,
  notes,
}: ClientExportModalProps) {
  const [opts, setOpts] = useState<ExportOptions>({
    identity: true,
    strategy: true,
    promosAndProtocol: true,
    campaigns: false,
    notes: false,
    history: false,
    onlyAgentsHistory: false,
  });
  const [copied, setCopied] = useState(false);

  const toggle = (key: keyof ExportOptions) => {
    setOpts((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const markdown = useMemo(() => {
    const parts: string[] = [`# ${client.name}`, `> Exportado desde Companion Gest · ${new Date().toLocaleDateString("es-AR")}`];
    const d = client.dossier;

    if (opts.identity) {
      const lines = [
        `- **Rubro:** ${client.industryCategory || client.industry || "—"}`,
        client.websiteUrl ? `- **Web:** ${client.websiteUrl}` : null,
        client.nextMilestone ? `- **Próximo hito:** ${client.nextMilestone}` : null,
        client.description ? `- **Descripción:** ${client.description}` : null,
      ].filter(Boolean);
      parts.push(`## Identidad\n${lines.join("\n")}`);
    }

    if (opts.strategy && (d.brief || d.communicationStrategy)) {
      const lines: string[] = [];
      if (d.brief) lines.push(`### Brief\n${d.brief}`);
      if (d.communicationStrategy) {
        lines.push(`### Estrategia de comunicación\n${d.communicationStrategy}`);
      }
      parts.push(`## Estrategia\n${lines.join("\n\n")}`);
    }

    if (opts.promosAndProtocol && (d.activePromos || d.responseProtocol || d.marketingBudget)) {
      const lines: string[] = [];
      if (d.activePromos) lines.push(`- **Promos activas:** ${d.activePromos}`);
      if (d.responseProtocol) lines.push(`- **Protocolo de respuesta:** ${d.responseProtocol}`);
      if (d.marketingBudget) lines.push(`- **Presupuesto declarado:** ${d.marketingBudget}`);
      parts.push(`## Operativa\n${lines.join("\n")}`);
    }

    if (opts.campaigns && (d.activeCampaigns ?? []).length > 0) {
      const lines = (d.activeCampaigns ?? []).map(
        (c) => `- **${c.name}** [${c.status}] · ${c.channel}${c.dailyBudget ? ` · Diario: ${c.dailyBudget}` : ""}`,
      );
      parts.push(`## Campañas\n${lines.join("\n")}`);
    }

    if (opts.notes && notes.length > 0) {
      const lines = notes.slice(0, 20).map((n) => `- ${n.pinned ? "📌 " : ""}**${n.authorName || "Equipo"}:** ${n.body}`);
      parts.push(`## Notas\n${lines.join("\n")}`);
    }

    if (opts.history) {
      const hist = ((d as { history?: Array<{ sectionLabel?: string; authorName?: string; viaAgent?: boolean; createdAt?: string; newText?: string }> }).history ?? []).filter(
        (h) => !opts.onlyAgentsHistory || isAgentAuthor(h.authorName, h.viaAgent),
      );
      if (hist.length > 0) {
        const lines = hist.slice(0, 40).map(
          (h) =>
            `- [${h.createdAt ? new Date(h.createdAt).toLocaleDateString("es-AR") : "—"}] **${h.sectionLabel ?? "Ficha"}** (${h.authorName ?? "Equipo"}): ${h.newText ?? ""}`,
        );
        parts.push(`## Historial Git${opts.onlyAgentsHistory ? " (Solo Agentes)" : ""}\n${lines.join("\n")}`);
      }
    }

    return parts.join("\n\n");
  }, [client, notes, opts]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore */
    }
  };

  const handleDownload = () => {
    const slug = client.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "cliente";
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ficha-${slug}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[150] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
            className="ui-modal-surface flex max-h-[86vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-[var(--border-subtle)] shadow-2xl"
          >
            <header className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-3.5">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-[var(--text-primary)]">
                <FileDown className="size-4 text-[var(--ui-accent-ink)]" />
                Exportar ficha · {client.name}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar exportación"
                className="grid size-8 cursor-pointer place-items-center rounded-xl border border-[var(--border-subtle)] text-[var(--text-secondary)]"
              >
                <X className="size-4" />
              </button>
            </header>

            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {(
                  [
                    ["identity", "Identidad y web"],
                    ["strategy", "Brief y estrategia"],
                    ["promosAndProtocol", "Promos y protocolo"],
                    ["campaigns", "Campañas activas"],
                    ["notes", `Notas (${notes.length})`],
                    ["history", "Historial Git"],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
                  >
                    <input
                      type="checkbox"
                      checked={opts[key]}
                      onChange={() => toggle(key)}
                      className="accent-[var(--ui-accent)]"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>

              {opts.history ? (
                <label className="flex cursor-pointer items-center gap-2 px-1 text-[11.5px] font-semibold text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={opts.onlyAgentsHistory}
                    onChange={() => toggle("onlyAgentsHistory")}
                    className="accent-[var(--ui-accent)]"
                  />
                  <span>Incluir solo cambios hechos por agentes MCP</span>
                </label>
              ) : null}

              <textarea
                readOnly
                rows={8}
                value={markdown}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono text-[10.5px] leading-relaxed text-[var(--text-secondary)]"
              />
            </div>

            <footer className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] px-5 py-3">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-xs font-bold text-[var(--text-primary)]"
              >
                {copied ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
                {copied ? "Copiado" : "Copiar Markdown"}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="ui-action inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold"
              >
                <Download className="size-3.5" />
                Descargar .md
              </button>
            </footer>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
