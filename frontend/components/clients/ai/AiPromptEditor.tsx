"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Clipboard, Link2, Loader2, RotateCcw } from "lucide-react";
import { EXPAND_PANEL_VARIANTS } from "@/lib/motion/presets";
import { MAX_PROMPT_URL_LENGTH } from "@/lib/ai/clientPromptBuilder";

interface AiPromptEditorProps {
  value: string;
  onChange: (next: string) => void;
  isLoadingContext: boolean;
  isEdited: boolean;
  onReset: () => void;
  launchNotice: string | null;
}

export function AiPromptEditor({
  value,
  onChange,
  isLoadingContext,
  isEdited,
  onReset,
  launchNotice,
}: AiPromptEditorProps) {
  const fitsInUrl = value.length <= MAX_PROMPT_URL_LENGTH - 80;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] inline-flex items-center gap-1.5">
          Prompt generado
          {isLoadingContext && (
            <span
              className="inline-flex items-center gap-1 normal-case font-semibold"
              style={{ color: "var(--ui-accent-ink)" }}
            >
              <Loader2 className="w-3 h-3 animate-spin" /> completando datos…
            </span>
          )}
        </span>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
          {isEdited && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1 font-bold hover:underline cursor-pointer"
              style={{ color: "var(--ui-accent-ink)" }}
            >
              <RotateCcw className="w-3 h-3" /> Restablecer
            </button>
          )}
          <span
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 px-2 py-0.5 text-[10px] font-bold"
            title={
              fitsInUrl
                ? "Entra directo por URL en ChatGPT y Claude"
                : "Supera el límite seguro de URL: se copiará al portapapeles para pegar con Ctrl+V"
            }
          >
            {fitsInUrl ? (
              <>
                <Link2 className="w-2.5 h-2.5" style={{ color: "var(--ui-accent-ink)" }} />
                Directo URL
              </>
            ) : (
              <>
                <Clipboard className="w-2.5 h-2.5" />
                Vía portapapeles
              </>
            )}
          </span>
          <span className="tabular-nums">
            {value.length.toLocaleString("es-AR")} caracteres
          </span>
        </div>
      </div>

      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={10}
        spellCheck={false}
        className="ai-prompt-surface w-full rounded-2xl p-3.5 font-mono text-[11.5px] leading-relaxed resize-y"
      />

      <AnimatePresence initial={false}>
        {launchNotice && (
          <motion.div
            key="ai-launch-notice"
            variants={EXPAND_PANEL_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="ai-status-banner flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold"
          >
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>{launchNotice}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
