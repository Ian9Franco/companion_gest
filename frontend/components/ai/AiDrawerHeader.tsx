"use client";

import React from "react";
import { Bot, BrainCircuit, Building2, Layers, Sparkles, X } from "lucide-react";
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
  return (
    <header className="centro-ia-header relative z-30 shrink-0 px-5 pt-4.5 pb-4 space-y-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="ai-metal-border centro-ia-icon-glow mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-2xl text-[var(--ui-accent-ink)]">
            <BrainCircuit className="relative z-10 w-5 h-5" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-editorial text-xl font-bold tracking-tight text-[var(--text-primary)] leading-none">
                Centro IA
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--ui-accent-border)] bg-[var(--ui-accent-soft)] px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wider text-[var(--ui-accent-ink)]">
                <span className="size-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]" />
                {agencyName}
              </span>
            </div>
            <p className="text-[11.5px] text-[var(--text-secondary)] leading-snug">
              {hubTab === "agents"
                ? "Tokens MCP, canal entre agentes y biblioteca de skills compartibles."
                : scope === "portfolio"
                  ? `Análisis transversal de cartera (${clients.length} clientes activos).`
                  : "Prompts, collage visual y chat agéntico con datos vivos."}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar Centro IA"
          {...edgeLightProps<HTMLButtonElement>()}
          className="ui-edge-light centro-ia-card shrink-0 rounded-full p-2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Selector principal del Centro IA: Prompts vs. Agentes & Skills */}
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
