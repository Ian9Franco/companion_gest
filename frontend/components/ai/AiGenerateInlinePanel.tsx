"use client";

import React, { useCallback, useEffect, useState } from "react";
import { KeyRound, PlugZap } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { AiProviderLogo } from "@/components/ui/AiProviderLogo";
import { openAiAgentDrawer } from "@/lib/ai/aiDrawerEvents";
import {
  AiCredentialsModal,
  type AiCredentialsStatus,
} from "./AiCredentialsModal";
import { McpKeysModal } from "./McpKeysModal";

interface AiGenerateInlinePanelProps {
  clientId: string;
  clientName: string;
  preset: string;
  presetLabel: string;
  windowDays: number;
  prompt: string;
}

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

/**
 * Lanzador compacto "Generar acá" dentro del Estudio de Prompts IA.
 * Al tocarlo, cierra el sidebar actual y abre el sidebar agéntico de respuesta
 * (`AiAgentSessionDrawer`) con streaming SSE, razonamiento y `MetalPromptBar`.
 */
export function AiGenerateInlinePanel({
  clientId,
  clientName,
  preset,
  presetLabel,
  windowDays,
  prompt,
}: AiGenerateInlinePanelProps) {
  const { activeFlavor } = useAppStore();

  const [status, setStatus] = useState<AiCredentialsStatus | null>(null);
  const [selectedCredId, setSelectedCredId] = useState<string | null>(() =>
    readSelectedCred(activeFlavor.id),
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [mcpModalOpen, setMcpModalOpen] = useState(false);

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

  const handleLaunchAgent = () => {
    if (!activeCred) return;
    openAiAgentDrawer({
      clientId,
      clientName,
      preset,
      presetLabel,
      windowDays,
      prompt: prompt.trim() || undefined,
      credentialId: activeCred.id,
      provider: activeCred.provider,
      modelId: activeCred.modelId,
      usageLabel,
      autoSend: false,
    });
  };

  return (
    <>
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
              <AiProviderLogo provider={activeCred?.provider ?? "gemini"} className="h-3.5 w-3.5" />
              IA in-app ({activeFlavor.agencyName})
            </p>
            <p className="text-[10.5px] text-[var(--text-muted)]">{usageLabel}</p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMcpModalOpen(true)}
              title="Conectar agentes externos vía MCP (Antigravity, Cursor, Claude, Grok)"
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <PlugZap className="h-3 w-3" />
              MCP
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
              disabled={!canGenerate || !prompt.trim()}
              onClick={handleLaunchAgent}
              className="ui-action inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold disabled:cursor-not-allowed disabled:opacity-45"
            >
              <AiProviderLogo provider={activeCred?.provider ?? "gemini"} className="h-3.5 w-3.5" />
              Generar acá
            </button>
          </div>
        </div>
      </div>

      <AiCredentialsModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onUpdated={() => void loadStatus()}
        flavorName={activeFlavor.agencyName}
        selectedCredentialId={selectedCredId}
        onSelectCredential={handleSelectCred}
      />

      <McpKeysModal
        open={mcpModalOpen}
        onClose={() => setMcpModalOpen(false)}
        flavorName={activeFlavor.agencyName}
      />
    </>
  );
}
