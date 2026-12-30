"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown } from "lucide-react";
import { AiProviderLogo } from "@/components/ui/AiProviderLogo";
import type { AiProviderId } from "@/lib/ai/providers/types";

interface AiModelDropdownProps {
  provider: AiProviderId;
  value: string;
  options: string[];
  onChange: (modelId: string) => void;
}

const MODEL_HINTS: Record<string, string> = {
  "gemini-3.5-flash-lite": "Rápido · default",
  "gemini-4-hydrogen": "Avanzado · reasoning",
  "gemini-3.5-flash": "Balanceado",
  "gemini-2.5-flash": "Legacy",
  "google/gemini-2.5-flash": "Rápido",
  "anthropic/claude-3.5-sonnet": "Redacción y análisis",
  "openai/gpt-4o-mini": "Económico",
};

/**
 * Selector de modelos estilizado con borde liquid-metal y menú animado
 * (reemplaza al `<select>` nativo dentro de Companion AI).
 */
export function AiModelDropdown({
  provider,
  value,
  options,
  onChange,
}: AiModelDropdownProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative inline-flex">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="ai-metal-btn inline-flex h-8 max-w-[200px] cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-[11px] font-bold text-[var(--text-primary)] transition-transform hover:-translate-y-px active:scale-95"
      >
        <AiProviderLogo provider={provider} className="size-3.5 shrink-0" />
        <span className="truncate">{value}</span>
        <ChevronDown
          className={`size-3 shrink-0 text-[var(--text-muted)] transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      <AnimatePresence>
        {open ? (
          <motion.ul
            role="listbox"
            aria-label="Seleccionar modelo de IA"
            initial={{ opacity: 0, y: 4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 3, scale: 0.97 }}
            transition={{ duration: 0.14 }}
            className="ai-metal-border absolute left-0 top-full z-50 mt-2 w-60 max-w-[calc(100vw-3rem)] rounded-2xl p-1.5 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] backdrop-blur-2xl"
            style={{ backgroundColor: "color-mix(in srgb, var(--bg-surface) 95%, var(--bg-canvas))" }}
          >
            {options.map((modelId) => {
              const selected = modelId === value;
              const hint = MODEL_HINTS[modelId];
              return (
                <li key={modelId} role="option" aria-selected={selected}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange(modelId);
                      setOpen(false);
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors ${
                      selected
                        ? "bg-[var(--ui-accent-soft)]/70 text-[var(--ui-accent-ink)]"
                        : "text-[var(--text-primary)] hover:bg-[var(--bg-canvas)]"
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[11.5px] font-bold">{modelId}</span>
                      {hint ? (
                        <span className="block truncate text-[9.5px] text-[var(--text-muted)]">
                          {hint}
                        </span>
                      ) : null}
                    </span>
                    {selected ? <Check className="size-3.5 shrink-0" /> : null}
                  </button>
                </li>
              );
            })}
          </motion.ul>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
