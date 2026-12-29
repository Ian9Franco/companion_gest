"use client";

import React from "react";
import { BrainCircuit, Building2, Layers, X } from "lucide-react";
import { SlidingGroup } from "@/components/ui/SlidingGroup";
import { edgeLightProps } from "@/components/ui/EdgeLight";
import type { Client } from "@/lib/types";

interface AiDrawerHeaderProps {
  scope: "client" | "portfolio";
  onChangeScope: (next: "client" | "portfolio") => void;
  clients: Client[];
  selectedClientId: string | null;
  onSelectClient: (clientId: string) => void;
  agencyName: string;
  onClose: () => void;
}

export function AiDrawerHeader({
  scope,
  onChangeScope,
  clients,
  selectedClientId,
  onSelectClient,
  agencyName,
  onClose,
}: AiDrawerHeaderProps) {
  return (
    <header className="ui-modal-header shrink-0 px-5 pt-4 pb-3.5 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="ui-modal-icon-badge mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-2xl">
            <BrainCircuit className="w-4 h-4" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <h2 className="font-editorial text-lg font-bold text-[var(--text-primary)] leading-tight">
              Estudio de Prompts IA
            </h2>
            <p className="text-[11.5px] text-[var(--text-muted)] leading-snug">
              {scope === "portfolio"
                ? `Vista transversal de ${agencyName} (${clients.length} clientes activos).`
                : "Contexto real del cliente sin tapar la pantalla que estás analizando."}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar estudio de prompts"
          {...edgeLightProps<HTMLButtonElement>()}
          className="ui-edge-light ui-row-control shrink-0 rounded-full border border-transparent p-1.5 text-[var(--text-muted)] hover:border-[var(--border-subtle)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Selector de alcance (Cliente / Cartera) + dropdown de cliente */}
      <div className="flex flex-wrap items-center gap-2">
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

        {scope === "client" && clients.length > 0 && (
          <select
            value={selectedClientId ?? clients[0]?.id ?? ""}
            onChange={(e) => onSelectClient(e.target.value)}
            aria-label="Elegir cliente"
            className="ai-prompt-surface min-w-[160px] flex-1 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer"
          >
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.industryCategory}
              </option>
            ))}
          </select>
        )}
      </div>
    </header>
  );
}
