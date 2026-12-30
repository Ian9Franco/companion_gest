"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BookmarkPlus,
  Brain,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  KeyRound,
  Loader2,
  Sparkles,
} from "lucide-react";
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

const SHOW_THINKING_KEY = "companion:ai-show-thinking";

function prefKey(flavorId: string): string {
  return `companion:ai-selected-cred:${flavorId}`;
}

function readSelectedCred(flavorId: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(prefKey(flavorId)) || null;
  } catch {
    return null;
  }
}

function writeSelectedCred(flavorId: string, id: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (id) window.localStorage.setItem(prefKey(flavorId), id);
    else window.localStorage.removeItem(prefKey(flavorId));
  } catch {
    /* ignore */
  }
}

function readShowThinking(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(SHOW_THINKING_KEY);
    return raw !== "0";
  } catch {
    return true;
  }
}

/**
 * Panel reutilizable "Generar acá" con streaming SSE en tiempo real
 * y vista opcional del razonamiento interno del modelo.
 */
export function AiGenerateInlinePanel({
  clientId,
  preset,
  windowDays,
  prompt,
  onSaveResult,
}: AiGenerateInlinePanelProps) {
  const { activeFlavor } = useAppStore();

  const [status, setStatus] = useState<AiCredentialsStatus | null>(null);
  const [selectedCredId, setSelectedCredId] = useState<string | null>(() =>
    readSelectedCred(activeFlavor.id),
  );
  const [showThinking, setShowThinking] = useState<boolean>(() => readShowThinking());
  const [thinkingExpanded, setThinkingExpanded] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [thinkingText, setThinkingText] = useState("");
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

  const handleSelectCred = (id: string | null) => {
    setSelectedCredId(id);
    writeSelectedCred(activeFlavor.id, id);
  };

  const toggleShowThinking = () => {
    setShowThinking((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SHOW_THINKING_KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const activeCred =
    status?.credentials.find((c) => c.enabled && c.id === selectedCredId) ??
    status?.credentials.find((c) => c.enabled && c.isMine) ??
    status?.credentials.find((c) => c.enabled) ??
    null;

  const canGenerate = Boolean(activeCred);

  const usageLabel = activeCred
    ? activeCred.isMine
      ? `Usando tu API (${activeCred.provider} · ${activeCred.modelId})`
      : `Usando API de ${activeCred.ownerName ?? "Equipo"} (${activeCred.provider} · ${activeCred.modelId})`
    : "Sin API key activa. Cargá la tuya o seguí copiando el prompt (Etapa 1).";

  const handleGenerate = async () => {
    if (!prompt.trim() || loading || !activeCred) return;
    setLoading(true);
    setError(null);
    setSaved(false);
    setThinkingText("");
    setThinkingExpanded(true);
    setOutput({ text: "", modelId: activeCred.modelId ?? "IA", latencyMs: null });

    try {
      const res = await fetch("/api/ai/generate/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          credentialId: activeCred.id,
          clientId,
          preset,
          windowDays,
          prompt,
        }),
      });

      if (!res.ok || !res.body) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error || "No se pudo iniciar el streaming de IA.");
        setOutput(null);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let currentEvent = "message";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (line.startsWith("event:")) {
            currentEvent = line.slice(6).trim();
            continue;
          }
          if (!line.startsWith("data:")) continue;
          const raw = line.slice(5).trim();
          if (!raw) continue;
          try {
            const payload = JSON.parse(raw) as {
              delta?: string;
              modelId?: string;
              latencyMs?: number;
              error?: string;
            };
            if (currentEvent === "meta" && payload.modelId) {
              setOutput((prev) => ({
                text: prev?.text ?? "",
                modelId: payload.modelId!,
                latencyMs: null,
              }));
            } else if (currentEvent === "thinking" && payload.delta) {
              setThinkingText((prev) => prev + payload.delta);
            } else if (currentEvent === "text" && payload.delta) {
              setOutput((prev) => ({
                text: (prev?.text ?? "") + payload.delta,
                modelId: prev?.modelId ?? activeCred.modelId ?? "IA",
                latencyMs: prev?.latencyMs ?? null,
              }));
            } else if (currentEvent === "done") {
              setOutput((prev) =>
                prev ? { ...prev, latencyMs: payload.latencyMs ?? null } : prev,
              );
            } else if (currentEvent === "error" && payload.error) {
              setError(payload.error);
            }
          } catch {
            /* skip malformed chunk */
          }
        }
      }

      void loadStatus();
    } catch {
      setError("Error de red durante el streaming de IA.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
              <Sparkles className="h-3.5 w-3.5 text-[var(--ui-accent-ink)]" />
              IA in-app ({activeFlavor.agencyName})
            </p>
            <p className="text-[10.5px] text-[var(--text-muted)]">{usageLabel}</p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={toggleShowThinking}
              title="Mostrar u ocultar el razonamiento en tiempo real"
              className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1.5 text-[10.5px] font-bold transition-colors ${
                showThinking
                  ? "border-[var(--ui-accent)]/60 bg-[var(--ui-accent-soft)]/50 text-[var(--ui-accent-ink)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]"
              }`}
            >
              <Brain className="h-3 w-3" />
              <span className="hidden sm:inline">Razonamiento</span>
            </button>

            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <KeyRound className="h-3 w-3" />
              {status?.configured ? "API Keys" : "Conectar key"}
            </button>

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

        {showThinking && thinkingText ? (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/75 overflow-hidden">
            <button
              type="button"
              onClick={() => setThinkingExpanded((v) => !v)}
              className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-1.5 text-left text-[10.5px] font-bold text-[var(--text-secondary)]"
            >
              <span className="inline-flex items-center gap-1.5">
                <Brain className={`h-3 w-3 text-[var(--ui-accent-ink)] ${loading ? "animate-pulse" : ""}`} />
                {loading ? "Razonando en vivo…" : "Razonamiento"}
              </span>
              {thinkingExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>
            {thinkingExpanded ? (
              <div className="max-h-32 overflow-y-auto whitespace-pre-wrap border-t border-[var(--border-subtle)] px-3 py-2 text-[10.5px] italic leading-relaxed text-[var(--text-muted)]">
                {thinkingText}
              </div>
            ) : null}
          </div>
        ) : null}

        {output && (output.text || loading) ? (
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Respuesta · {output.modelId}
                {output.latencyMs ? ` · ${(output.latencyMs / 1000).toFixed(1)}s` : loading ? " · en vivo" : ""}
              </span>
              {output.text ? (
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
              ) : null}
            </div>
            <div className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs leading-relaxed text-[var(--text-primary)]">
              {output.text || (loading ? "Esperando respuesta…" : "")}
            </div>
          </div>
        ) : null}
      </div>

      <AiCredentialsModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onUpdated={() => void loadStatus()}
        flavorName={activeFlavor.agencyName}
        selectedCredentialId={selectedCredId}
        onSelectCredential={handleSelectCred}
      />
    </>
  );
}
