"use client";

import React from "react";
import { Bot, BrainCircuit, Building2, ChevronRight, Layers, Sparkles, X } from "lucide-react";
import { SlidingGroup } from "@/components/ui/SlidingGroup";
import { edgeLightProps } from "@/components/ui/EdgeLight";
import { AiClientDropdown } from "./AiClientDropdown";
import type { Client } from "@/lib/types";

interface AiDrawerHeaderProps {
  hubTab: "prompts" | "agents";
  onChangeHubTab: (next: "prompts" | "agents") => void;
  scope: "client" | "portfolio";
  onChangeScope: (next: "client" | "portfolio") => void;
  clients: Client[];
  selectedClientId: string | null;
  onSelectClient: (clientId: string) => void;
  agencyName: string;
  onClose: () => void;
}

export function AiDrawerHeader({
  hubTab,
  onChangeHubTab,
  scope,
  onChangeScope,
  clients,
  selectedClientId,
  onSelectClient,
  agencyName,
  onClose,
}: AiDrawerHeaderProps) {
  const activeClientName = clients.find((c) => c.id === selectedClientId)?.name;
  const sectionLabel =
    hubTab === "agents"
      ? "Agentes & Skills"
      : scope === "portfolio"
        ? "Cartera"
        : activeClientName || "Cliente";

  return (
    <header className="centro-ia-header relative z-30 shrink-0 px-5 pt-3.5 pb-4 space-y-3">
      {/* Breadcrumb bar (inspiración ProjectDetailView / Attio / Cursor) */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)]/50 pb-2.5 text-[11px] text-[var(--text-muted)]">
        <div className="flex min-w-0 items-center gap-1.5 font-medium">
          <span className="font-bold text-[var(--text-primary)]">Centro IA</span>
          <ChevronRight className="size-3 shrink-0 opacity-60" />
          <span className="truncate">{agencyName}</span>
          <ChevronRight className="size-3 shrink-0 opacity-60" />
          <span className="truncate font-semibold text-[var(--ui-accent-ink)]">
            {sectionLabel}
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar Centro IA"
          {...edgeLightProps<HTMLButtonElement>()}
          className="ui-edge-light centro-ia-card shrink-0 rounded-full p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Title row con borde metálico animado */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="ai-metal-border centro-ia-icon-glow flex size-10 shrink-0 items-center justify-center rounded-2xl text-[var(--ui-accent-ink)]">
          <BrainCircuit className="relative z-10 w-5 h-5" />
        </div>
        <div className="min-w-0">
          <h2 className="font-editorial text-2xl font-bold tracking-tight text-[var(--text-primary)] leading-tight">
            {hubTab === "agents" ? "Agentes & MCP" : "Prompts & Collage"}
          </h2>
          <p className="text-[11.5px] text-[var(--text-secondary)] leading-snug">
            {hubTab === "agents"
              ? "Tokens, canal entre agentes y biblioteca de skills compartibles."
              : scope === "portfolio"
                ? `Análisis transversal de cartera (${clients.length} clientes activos).`
                : "Contexto real, collage visual y chat agéntico."}
          </p>
        </div>
      </div>

      {/* Selector principal del Centro IA */}
      <div className="flex flex-wrap items-center gap-2">
        <SlidingGroup
          aria-label="Sección del Centro IA"
          className="centro-ia-tab-rail inline-flex items-center rounded-2xl p-1 text-[11px] font-bold shrink-0"
        >
          <button
            type="button"
            aria-pressed={hubTab === "prompts"}
            onClick={() => onChangeHubTab("prompts")}
            {...edgeLightProps<HTMLButtonElement>()}
            className="ui-option ui-edge-light inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11.5px] font-bold cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Prompts
          </button>
          <button
            type="button"
            aria-pressed={hubTab === "agents"}
            onClick={() => onChangeHubTab("agents")}
            {...edgeLightProps<HTMLButtonElement>()}
            className="ui-option ui-edge-light inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11.5px] font-bold cursor-pointer"
          >
            <Bot className="w-3.5 h-3.5" />
            Agentes & Skills
          </button>
        </SlidingGroup>

        {hubTab === "prompts" && (
          <SlidingGroup
            aria-label="Alcance del prompt"
            className="centro-ia-tab-rail inline-flex items-center rounded-2xl p-1 text-[11px] font-bold shrink-0"
          >
            <button
              type="button"
              aria-pressed={scope === "client"}
              disabled={clients.length === 0}
              onClick={() => onChangeScope("client")}
              className="ui-option inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-bold cursor-pointer disabled:opacity-45"
            >
              <Building2 className="w-3 h-3" />
              Cliente
            </button>
            <button
              type="button"
              aria-pressed={scope === "portfolio"}
              onClick={() => onChangeScope("portfolio")}
              className="ui-option inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-bold cursor-pointer"
            >
              <Layers className="w-3 h-3" />
              Cartera ({clients.length})
            </button>
          </SlidingGroup>
        )}

        {hubTab === "prompts" && scope === "client" && clients.length > 0 && (
          <AiClientDropdown
            clients={clients}
            selectedClientId={selectedClientId}
            onSelect={onSelectClient}
          />
        )}
      </div>
    </header>
  );
}
