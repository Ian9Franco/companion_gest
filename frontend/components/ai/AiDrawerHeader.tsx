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
    <header className="ui-modal-header relative z-30 shrink-0 px-5 pt-4 pb-3.5 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="ui-modal-icon-badge mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-2xl">
            <BrainCircuit className="w-4 h-4" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <h2 className="font-editorial text-lg font-bold text-[var(--text-primary)] leading-tight">
              Centro IA
            </h2>
            <p className="text-[11.5px] text-[var(--text-muted)] leading-snug">
              {hubTab === "agents"
                ? `Tokens MCP, canal entre agentes y skills compartibles de ${agencyName}.`
                : scope === "portfolio"
                  ? `Vista transversal de ${agencyName} (${clients.length} clientes activos).`
                  : "Prompts, collage visual y contexto real sin tapar tu pantalla."}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar Centro IA"
          {...edgeLightProps<HTMLButtonElement>()}
          className="ui-edge-light ui-row-control shrink-0 rounded-full border border-transparent p-1.5 text-[var(--text-muted)] hover:border-[var(--border-subtle)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Selector principal del Centro IA: Prompts vs. Agentes & Skills */}
      <div className="flex flex-wrap items-center gap-2">
        <SlidingGroup
          aria-label="Sección del Centro IA"
          className="inline-flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-0.5 text-[11px] font-bold shrink-0"
        >
          <button
            type="button"
            aria-pressed={hubTab === "prompts"}
            onClick={() => onChangeHubTab("prompts")}
            className="ui-option inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer"
          >
            <Sparkles className="w-3 h-3" />
            Prompts
          </button>
          <button
            type="button"
            aria-pressed={hubTab === "agents"}
            onClick={() => onChangeHubTab("agents")}
            className="ui-option inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer"
          >
            <Bot className="w-3 h-3" />
            Agentes & Skills
          </button>
        </SlidingGroup>

        {hubTab === "prompts" && (
          <SlidingGroup
            aria-label="Alcance del prompt"
            className="inline-flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-0.5 text-[11px] font-bold shrink-0"
          >
            <button
              type="button"
              aria-pressed={scope === "client"}
              disabled={clients.length === 0}
              onClick={() => onChangeScope("client")}
              className="ui-option inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer disabled:opacity-45"
            >
              <Building2 className="w-3 h-3" />
              Cliente
            </button>
            <button
              type="button"
              aria-pressed={scope === "portfolio"}
              onClick={() => onChangeScope("portfolio")}
              className="ui-option inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer"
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
