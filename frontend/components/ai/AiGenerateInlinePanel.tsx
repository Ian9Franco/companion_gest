"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BookmarkPlus, Check, Copy, KeyRound, Loader2, Sparkles } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { copyTextToClipboard } from "@/lib/ai/useClientAiContext";
import {
  AiCredentialsModal,
  type AiCredentialsStatus,
} from "./AiCredentialsModal";

interface AiGenerateInlinePanelProps {
  clientId: string;
  preset: string;
  windowDays: number;
  prompt: string;
  onSaveResult: (text: string) => Promise<boolean>;
}

/**
 * Panel reutilizable "Generar acá" (Etapa 2B).
 * Si el flavor tiene una API key BYOK activa, ejecuta el prompt server-side
 * vía `/api/ai/generate` y guarda el run en `client_ai_runs`.
 * Si no, mantiene intacto el flujo gratuito de Etapa 1 (copiar / abrir en ChatGPT/Claude/Gemini).
 */
export function AiGenerateInlinePanel({
  clientId,
  preset,
  windowDays,
  prompt,
  onSaveResult,
}: AiGenerateInlinePanelProps) {
  const { currentUser, activeFlavor } = useAppStore();
  const isAdmin = currentUser?.appRole === "admin";

  const [status, setStatus] = useState<AiCredentialsStatus | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<{
    text: string;
    modelId: string;
    latencyMs?: number | null;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/ai/credentials", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as AiCredentialsStatus;
      setStatus(data);
    } catch {
      /* fallback silencioso a Etapa 1 */
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/ai/credentials", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: AiCredentialsStatus | null) => {
        if (!cancelled && data) setStatus(data);
      })
      .catch(() => {
        /* fallback silencioso a Etapa 1 */
      });
    return () => {
      cancelled = true;
    };
  }, [activeFlavor.id]);

  const handleGenerate = async () => {
    if (!prompt.trim() || loading) return;
    setLoading(true);
    setError(null);
    setSaved(false);
    try {
      const res = await fetch("/api/ai/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId,
          preset,
          windowDays,
          prompt,
          outputFormat: "markdown",
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        text?: string;
        modelId?: string;
        error?: string;
        usage?: { latencyMs?: number | null };
      };
      if (!res.ok || !data.ok || !data.text) {
        setError(data.error || "No se pudo generar la respuesta.");
        return;
      }
      setOutput({
        text: data.text,
        modelId: data.modelId ?? status?.modelId ?? "IA",
        latencyMs: data.usage?.latencyMs ?? null,
      });
      void loadStatus();
    } catch {
      setError("Error de red al ejecutar IA in-app.");
    } finally {
      setLoading(false);
    }
  };

  const canGenerate = Boolean(status?.configured && status?.enabled);

  return (
    <>
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
              <Sparkles className="h-3.5 w-3.5 text-[var(--ui-accent-ink)]" />
              IA in-app ({activeFlavor.agencyName})
            </p>
            <p className="text-[10.5px] text-[var(--text-muted)]">
              {canGenerate
                ? `${status?.provider} · ${status?.modelId} · ${status?.todayCount ?? 0}/${status?.dailyRequestLimit ?? 100} hoy`
                : "Sin API key activa. Podés seguir copiando el prompt abajo (Etapa 1)."}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            {isAdmin ? (
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <KeyRound className="h-3 w-3" />
                {status?.configured ? "API Key" : "Conectar key"}
              </button>
            ) : null}

            <button
              type="button"
              disabled={!canGenerate || loading || !prompt.trim()}
              onClick={() => void handleGenerate()}
              className="ui-action inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold disabled:cursor-not-allowed disabled:opacity-45"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              {loading ? "Generando…" : "Generar acá"}
            </button>
          </div>
        </div>

        {error ? (
          <p role="alert" className="text-[11px] font-semibold text-rose-500">
            {error}
          </p>
        ) : null}

        {output ? (
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Respuesta · {output.modelId}
                {output.latencyMs ? ` · ${(output.latencyMs / 1000).toFixed(1)}s` : ""}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextToClipboard(output.text);
                    if (ok) {
                      setCopied(true);
                      window.setTimeout(() => setCopied(false), 1800);
                    }
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[10.5px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  {copied ? "Copiado" : "Copiar"}
                </button>
                <button
                  type="button"
                  disabled={saved}
                  onClick={async () => {
                    const ok = await onSaveResult(output.text);
                    if (ok) setSaved(true);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[10.5px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-60"
                >
                  {saved ? (
                    <Check className="h-3 w-3 text-emerald-500" />
                  ) : (
                    <BookmarkPlus className="h-3 w-3" />
                  )}
                  {saved ? "Guardada" : "Guardar nota"}
                </button>
              </div>
            </div>
            <div className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs leading-relaxed text-[var(--text-primary)]">
              {output.text}
            </div>
          </div>
        ) : null}
      </div>

      {isAdmin ? (
        <AiCredentialsModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          onUpdated={() => void loadStatus()}
          flavorName={activeFlavor.agencyName}
        />
      ) : null}
    </>
  );
}
