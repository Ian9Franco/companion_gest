"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  FileText,
  Lightbulb,
  MessageSquarePlus,
  MessageSquareText,
  Rocket,
  TrendingUp,
  Users,
  Wand2,
} from "lucide-react";
import { edgeLightProps } from "@/components/ui/EdgeLight";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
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
  value: AiPromptPresetId;
  onChange: (next: AiPromptPresetId) => void;
}

export function AiPresetSelector({ value, onChange }: AiPresetSelectorProps) {
  const corePresets = AI_PROMPT_PRESETS.filter((p) => p.category === "core");
  const morePresets = AI_PROMPT_PRESETS.filter((p) => p.category === "more");
  const activeMore = morePresets.find((p) => p.id === value) ?? null;

  return (
    <div className="space-y-2" role="radiogroup" aria-label="Tipo de análisis IA">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {corePresets.map((item) => {
          const active = value === item.id;
          const Icon = PRESET_ICON[item.id];
          return (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={active}
              data-active={active ? "true" : "false"}
              onClick={() => onChange(item.id)}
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

                {active && (
                  <motion.span
                    layoutId="ai-preset-active-dot"
                    transition={MOTION_SPRINGS.snappy}
                    className="size-2 rounded-full shrink-0"
                    style={{ backgroundColor: "var(--ui-accent-ink)" }}
                  />
                )}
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
          const active = value === item.id;
          const Icon = PRESET_ICON[item.id];
          return (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={active}
              data-active={active ? "true" : "false"}
              onClick={() => onChange(item.id)}
              title={item.description}
              {...edgeLightProps<HTMLButtonElement>()}
              className="ui-edge-light ai-preset-pill relative inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold cursor-pointer"
            >
              <Icon className="w-3 h-3 shrink-0" />
              <span>{item.shortLabel}</span>
              {active && (
                <motion.span
                  layoutId="ai-preset-active-dot"
                  transition={MOTION_SPRINGS.snappy}
                  className="size-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: "var(--ui-accent-ink)" }}
                />
              )}
            </button>
          );
        })}
      </div>

      {activeMore && (
        <p className="text-[11px] text-[var(--text-muted)] leading-snug px-0.5">
          <strong className="text-[var(--text-primary)]">{activeMore.label}:</strong>{" "}
          {activeMore.description}
        </p>
      )}
    </div>
  );
}
