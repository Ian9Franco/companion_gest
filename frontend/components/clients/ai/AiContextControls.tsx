"use client";

import React from "react";
import { Minimize2 } from "lucide-react";
import { SlidingGroup } from "@/components/ui/SlidingGroup";
import { edgeLightProps } from "@/components/ui/EdgeLight";
import {
  AI_OUTPUT_TONES,
  AI_TIME_WINDOWS,
  type AiOutputToneId,
  type AiPromptContextSections,
  type AiTimeWindowId,
} from "@/lib/ai/clientPromptBuilder";
import type { AiContextChipMeta } from "@/lib/ai/useClientAiContext";

interface AiContextControlsProps {
  chips?: AiContextChipMeta[];
  sections?: AiPromptContextSections;
  onToggleSection?: (key: keyof AiPromptContextSections) => void;
  windowPreset?: AiTimeWindowId;
  onChangeWindowPreset?: (next: AiTimeWindowId) => void;
  tone: AiOutputToneId;
  onChangeTone: (next: AiOutputToneId) => void;
  compact: boolean;
  onToggleCompact: () => void;
  extraNotes: string;
  onChangeExtraNotes: (value: string) => void;
  showCustomQuestion?: boolean;
  customQuestion?: string;
  onChangeCustomQuestion?: (value: string) => void;
  customQuestionPlaceholder?: string;
}

export function AiContextControls({
  chips,
  sections,
  onToggleSection,
  windowPreset,
  onChangeWindowPreset,
  tone,
  onChangeTone,
  compact,
  onToggleCompact,
  extraNotes,
  onChangeExtraNotes,
  showCustomQuestion = false,
  customQuestion = "",
  onChangeCustomQuestion,
  customQuestionPlaceholder = "Escribí tu consulta puntual (ej. «¿Conviene subir presupuesto 20% o abrir campaña de mensajes?»)",
}: AiContextControlsProps) {
  return (
    <div className="space-y-3">
      {/* Chips de contexto (solo en alcance Cliente) */}
      {chips && sections && onToggleSection && (
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map((chip) => {
            const enabled = sections[chip.key];
            const state = !enabled ? "off" : chip.available ? "active" : "empty";
            return (
              <button
                key={chip.key}
                type="button"
                data-state={state}
                aria-pressed={enabled}
                onClick={() => onToggleSection(chip.key)}
                {...edgeLightProps<HTMLButtonElement>()}
                className="ui-edge-light ai-context-chip inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                title={
                  enabled
                    ? `Quitar ${chip.label} del prompt`
                    : `Incluir ${chip.label} en el prompt`
                }
              >
                <span>{chip.label}</span>
                <span className="text-[10px] opacity-75">({chip.detail})</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Ventana + Tono + Modo compacto */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {windowPreset !== undefined && onChangeWindowPreset && (
          <SlidingGroup
            aria-label="Ventana de análisis"
            className="inline-flex flex-wrap items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-0.5 text-[11px] font-bold"
          >
            {AI_TIME_WINDOWS.map((win) => (
              <button
                key={String(win.id)}
                type="button"
                title={win.title}
                aria-pressed={windowPreset === win.id}
                onClick={() => onChangeWindowPreset(win.id)}
                className="ui-option rounded-lg px-2 py-1 text-[10.5px] font-bold cursor-pointer whitespace-nowrap"
              >
                {win.label}
              </button>
            ))}
          </SlidingGroup>
        )}

        <div className="flex flex-wrap items-center gap-1.5 ml-auto">
          <SlidingGroup
            aria-label="Tono y profundidad"
            className="inline-flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-0.5 text-[11px] font-bold"
          >
            {AI_OUTPUT_TONES.map((t) => (
              <button
                key={t.id}
                type="button"
                title={t.title}
                aria-pressed={tone === t.id}
                onClick={() => onChangeTone(t.id)}
                className="ui-option rounded-lg px-2 py-1 text-[10.5px] font-bold cursor-pointer whitespace-nowrap"
              >
                {t.label}
              </button>
            ))}
          </SlidingGroup>

          <button
            type="button"
            aria-pressed={compact}
            data-state={compact ? "active" : "empty"}
            onClick={onToggleCompact}
            title="Reduce el tamaño del prompt para priorizar apertura directa por URL en ChatGPT / Claude"
            className="ai-context-chip inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[10.5px] font-bold cursor-pointer whitespace-nowrap"
          >
            <Minimize2 className="w-3 h-3" />
            Compacto
          </button>
        </div>
      </div>

      {/* Pregunta libre destacada o nota adicional opcional */}
      {showCustomQuestion && onChangeCustomQuestion ? (
        <textarea
          rows={2}
          value={customQuestion}
          onChange={(e) => onChangeCustomQuestion(e.target.value)}
          placeholder={customQuestionPlaceholder}
          className="ai-prompt-surface w-full rounded-xl px-3.5 py-2.5 text-xs placeholder:text-[var(--text-muted)] resize-y"
        />
      ) : (
        <input
          type="text"
          value={extraNotes}
          onChange={(e) => onChangeExtraNotes(e.target.value)}
          placeholder="Nota opcional para la IA (ej. «El cliente quiere subir presupuesto 20% en mayo»)"
          className="ai-prompt-surface w-full rounded-xl px-3.5 py-2 text-xs placeholder:text-[var(--text-muted)]"
        />
      )}
    </div>
  );
}
