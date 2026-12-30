"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, Building2 } from "lucide-react";
import { edgeLightProps } from "@/components/ui/EdgeLight";
import type { Client } from "@/lib/types";

interface AiClientDropdownProps {
  clients: Client[];
  selectedClientId: string | null;
  onSelect: (clientId: string) => void;
}

/**
 * Selector de cliente estilizado compatible con todos los themes, flavors y Liquid Glass
 * (reemplaza al `<select>` nativo en el Estudio de Prompts IA).
 */
export function AiClientDropdown({
  clients,
  selectedClientId,
  onSelect,
}: AiClientDropdownProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const selected =
    clients.find((c) => c.id === selectedClientId) ?? clients[0] ?? null;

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

  if (!selected) return null;

  return (
    <div ref={rootRef} className="relative min-w-[170px] flex-1">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Elegir cliente"
        onClick={() => setOpen((v) => !v)}
        {...edgeLightProps<HTMLButtonElement>()}
        className="ui-edge-light ai-prompt-surface flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-left text-xs font-bold transition-all hover:border-[var(--ui-accent)]/55"
      >
        <span className="flex min-w-0 items-center gap-2">
          <Building2 className="size-3.5 shrink-0 text-[var(--ui-accent-ink)]" />
          <span className="truncate text-[var(--text-primary)]">
            {selected.name}
          </span>
          <span className="hidden truncate text-[10.5px] font-semibold text-[var(--text-muted)] sm:inline">
            · {selected.industryCategory}
          </span>
        </span>
        <ChevronDown
          className={`size-3.5 shrink-0 text-[var(--text-muted)] transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      <AnimatePresence>
        {open ? (
          <motion.ul
            role="listbox"
            aria-label="Clientes activos"
            initial={{ opacity: 0, y: 4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 3, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className="absolute left-0 right-0 top-full z-50 mt-1.5 max-h-64 overflow-y-auto rounded-2xl border border-[var(--border-subtle)] p-1.5 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.45)] backdrop-blur-2xl"
            style={{
              backgroundColor:
                "color-mix(in srgb, var(--bg-surface) 95%, var(--bg-canvas))",
            }}
          >
            {clients.map((c) => {
              const isSelected = c.id === selected.id;
              return (
                <li key={c.id} role="option" aria-selected={isSelected}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelect(c.id);
                      setOpen(false);
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors ${
                      isSelected
                        ? "bg-[var(--ui-accent-soft)]/75 text-[var(--ui-accent-ink)]"
                        : "text-[var(--text-primary)] hover:bg-[var(--bg-canvas)]"
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-bold">
                        {c.name}
                      </span>
                      <span className="block truncate text-[10px] font-medium text-[var(--text-muted)]">
                        {c.industryCategory}
                      </span>
                    </span>
                    {isSelected ? (
                      <Check className="size-3.5 shrink-0 text-[var(--ui-accent-ink)]" />
                    ) : null}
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
