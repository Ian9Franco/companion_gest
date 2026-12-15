"use client";

import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Clock, StickyNote, X } from "lucide-react";
import type { ClientPublicationPreset, ClientPublishLinkSlot } from "@/lib/types";
import { expandPublicationTemplate } from "@/lib/publicationPresets";

export type PresetPickerMode = "draft" | "internal_note";

export function PublicationPresetPickerModal({
  open,
  day,
  month,
  year,
  mode,
  presets,
  slots,
  onPick,
  onClose,
}: {
  open: boolean;
  day: number;
  month: number;
  year: number;
  mode: PresetPickerMode;
  presets: ClientPublicationPreset[];
  slots: ClientPublishLinkSlot[];
  onPick: (preset: ClientPublicationPreset | null) => void;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const title =
    mode === "draft"
      ? `Elegí rutina para el ${String(day).padStart(2, "0")}/${String(month + 1).padStart(2, "0")}`
      : `Nota interna — ${String(day).padStart(2, "0")}/${String(month + 1).padStart(2, "0")}`;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="preset-picker-backdrop"
          className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-3 sm:p-6 bg-black/35"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-labelledby="preset-picker-title"
            className="w-full max-w-md rounded-2xl bg-white border border-[#E6E2D8] shadow-xl overflow-hidden"
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#E6E2D8] px-4 py-3">
              <div className="min-w-0">
                <h2 id="preset-picker-title" className="font-editorial text-sm font-bold truncate">
                  {title}
                </h2>
                <p className="text-[10px] text-[#9A968E]">
                  Se creará una entrada en la agenda (estado borrador) con ese preset
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 hover:bg-[#F2EFE9] cursor-pointer shrink-0"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ul className="max-h-[min(60vh,420px)] overflow-y-auto p-2 space-y-1.5">
              {presets.map((preset) => {
                const preview = expandPublicationTemplate(
                  preset.internalNotes,
                  slots,
                  preset.startTime
                );
                const firstLine = preview.split("\n")[0] || preset.name;
                return (
                  <li key={preset.id}>
                    <button
                      type="button"
                      onClick={() => onPick(preset)}
                      className="w-full text-left rounded-xl border border-[#E6E2D8] hover:border-[#141413] bg-[#FAF8F3] px-3 py-2.5 transition-colors cursor-pointer space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#141413] truncate">
                          {preset.name}
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-mono font-bold text-[#5C5A55] shrink-0">
                          <Clock className="w-3 h-3" />
                          {preset.startTime}
                        </span>
                      </div>
                      <p className="text-[10px] text-[#5C5A55] line-clamp-2 whitespace-pre-wrap">
                        {firstLine}
                      </p>
                      <p className="text-[9.5px] font-bold text-[#9A968E]">
                        {(preset.platforms ?? ["IG"]).join(" · ")}
                        {preset.contentType ? ` · ${preset.contentType}` : ""}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>

            <div className="border-t border-[#E6E2D8] p-2.5 space-y-1.5">
              <button
                type="button"
                onClick={() => onPick(null)}
                className="w-full rounded-xl border border-dashed border-[#CFC9BC] px-3 py-2.5 text-xs font-bold text-[#5C5A55] hover:border-[#141413] hover:text-[#141413] cursor-pointer"
              >
                {mode === "draft" ? "Entrada sin preset (solo fecha/hora base)" : "Nota interna vacía"}
              </button>
              {mode === "internal_note" && (
                <p className="text-[10px] text-[#9A968E] px-1 inline-flex items-center gap-1">
                  <StickyNote className="w-3 h-3" />
                  Las opciones de arriba traen horario e instructivo del preset.
                </p>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}