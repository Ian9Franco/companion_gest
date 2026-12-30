"use client";

import React from "react";
import {
  Check,
  FileText,
  Layers,
  Lightbulb,
  MessageSquarePlus,
  MessageSquareText,
  Rocket,
  TrendingUp,
  Users,
  Wand2,
} from "lucide-react";
import { edgeLightProps } from "@/components/ui/EdgeLight";
import {
  AI_PROMPT_PRESETS,
  type AiPromptPresetId,
} from "@/lib/ai/clientPromptBuilder";

const PRESET_ICON: Record<AiPromptPresetId, React.ComponentType<{ className?: string }>> = {
  pauta_diagnostico: TrendingUp,
  mejoras_proactivas: Lightbulb,
  resumen_cliente: MessageSquareText,
  creativos_contenido: Wand2,
  pregunta_libre: MessageSquarePlus,
  prep_reunion: Users,
  informe_mensual: FileText,
  estrategia_kickoff: Rocket,
};

interface AiPresetSelectorProps {
  values: AiPromptPresetId[];
  onToggle: (id: AiPromptPresetId) => void;
}

export function AiPresetSelector({ values, onToggle }: AiPresetSelectorProps) {
  const corePresets = AI_PROMPT_PRESETS.filter((p) => p.category === "core");
  const morePresets = AI_PROMPT_PRESETS.filter((p) => p.category === "more");
  const selectedLabels = values
    .map((id) => AI_PROMPT_PRESETS.find((p) => p.id === id)?.shortLabel)
    .filter((x): x is string => Boolean(x));

  return (
    <div className="space-y-2" role="group" aria-label="Intenciones de análisis IA (combinables)">
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <span className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Intenciones (podés combinar varias)
        </span>
        {values.length > 1 ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--ui-accent)]/40 bg-[var(--ui-accent-soft)]/60 px-2 py-0.5 text-[10px] font-bold text-[var(--ui-accent-ink)]">
            <Layers className="size-2.5" />
            {values.length} combinadas · {selectedLabels.join(" + ")}
          </span>
        ) : null}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {corePresets.map((item) => {
          const active = values.includes(item.id);
          const Icon = PRESET_ICON[item.id];
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              data-active={active ? "true" : "false"}
              onClick={() => onToggle(item.id)}
              {...edgeLightProps<HTMLButtonElement>()}
              className="ui-edge-light ai-preset-card group relative text-left rounded-2xl p-3 cursor-pointer motion-safe:hover:-translate-y-0.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 min-w-0">
                  <span
                    className={`flex size-6 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                      active
                        ? "ui-modal-icon-badge"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 text-[var(--text-muted)] group-hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-xs font-extrabold text-[var(--text-primary)] leading-tight truncate">
                    {item.shortLabel}
                  </span>
                </span>

                <span
                  aria-hidden="true"
                  className={`flex size-4 shrink-0 items-center justify-center rounded-md border transition-colors ${
                    active
                      ? "border-[var(--ui-accent-ink)] bg-[var(--ui-accent-ink)] text-[var(--bg-surface)]"
                      : "border-[var(--border-subtle)] bg-transparent"
                  }`}
                >
                  {active ? <Check className="size-2.5 stroke-[3]" /> : null}
                </span>
              </div>

              <p className="mt-1.5 text-[11px] text-[var(--text-muted)] leading-snug line-clamp-2">
                {item.description}
              </p>
            </button>
          );
        })}
      </div>

      {/* Presets adicionales en pills compactos */}
      <div className="flex flex-wrap items-center gap-1.5">
        {morePresets.map((item) => {
          const active = values.includes(item.id);
          const Icon = PRESET_ICON[item.id];
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              data-active={active ? "true" : "false"}
              onClick={() => onToggle(item.id)}
              title={item.description}
              {...edgeLightProps<HTMLButtonElement>()}
              className="ui-edge-light ai-preset-pill relative inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold cursor-pointer"
            >
              <Icon className="w-3 h-3 shrink-0" />
              <span>{item.shortLabel}</span>
              {active ? <Check className="size-3 shrink-0 text-[var(--ui-accent-ink)]" /> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
