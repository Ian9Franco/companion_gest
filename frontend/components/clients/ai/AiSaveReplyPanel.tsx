"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BookmarkPlus, Check, ChevronDown, ChevronUp } from "lucide-react";
import { EdgeLightButton } from "@/components/ui/EdgeLight";
import { MOTION_EASING } from "@/lib/motion/presets";

interface AiSaveReplyPanelProps {
  onSave: (replyText: string) => Promise<boolean>;
}

export function AiSaveReplyPanel({ onSave }: AiSaveReplyPanelProps) {
  const [open, setOpen] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    setSaved(false);
    const ok = await onSave(trimmed);
    setSaving(false);
    if (ok) {
      setReplyText("");
      setSaved(true);
      window.setTimeout(() => setSaved(false), 3000);
    }
  };

  return (
    <div className="ai-preset-card rounded-2xl overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
      >
        <span className="inline-flex items-center gap-2">
          <BookmarkPlus
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: "var(--ui-accent-ink)" }}
          />
          Guardar respuesta de la IA en las notas del cliente
        </span>
        {open ? (
          <ChevronUp className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 shrink-0" />
        )}
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.form
            key="ai-save-reply-form"
            onSubmit={handleSubmit}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: MOTION_EASING.editorial }}
            className="overflow-hidden border-t border-[var(--border-subtle)]"
          >
            <div className="px-3.5 pb-3.5 pt-3 space-y-2.5">
              <textarea
                rows={4}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Pegá acá el diagnóstico o resumen que te devolvió ChatGPT, Claude o Gemini para dejarlo guardado en la ficha…"
                className="ai-prompt-surface w-full rounded-xl p-2.5 text-xs placeholder:text-[var(--text-muted)] resize-y"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                {saved ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                    <Check className="w-3.5 h-3.5" /> Guardada en las notas del cliente
                  </span>
                ) : (
                  <span className="text-[11px] text-[var(--text-muted)]">
                    Se guarda en el panel de Notas rápidas visible para el equipo.
                  </span>
                )}
                <EdgeLightButton
                  type="submit"
                  variant="action"
                  size="sm"
                  disabled={saving || !replyText.trim()}
                  className="rounded-full"
                >
                  {saving ? "Guardando…" : "Guardar como nota"}
                </EdgeLightButton>
              </div>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
}
