"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown } from "lucide-react";
import { MOTION_SPRINGS } from "@/lib/motion/presets";

export type DossierHeaderSelectOption = {
  value: string;
  label: string;
};

type DossierHeaderSelectProps = {
  value: string;
  options: DossierHeaderSelectOption[];
  onChange: (value: string) => void;
  ariaLabel: string;
  maxWidthClass?: string;
};

/**
 * Selector compacto para la cabecera de Ficha 360 (cliente / rubro).
 */
export function DossierHeaderSelect({
  value,
  options,
  onChange,
  ariaLabel,
  maxWidthClass = "max-w-[13rem]",
}: DossierHeaderSelectProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const selected = options.find((opt) => opt.value === value);

  useEffect(() => {
    if (!open) return;
    const onDoc = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`relative ${maxWidthClass}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={listId}
        aria-haspopup="listbox"
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex w-full min-w-[7rem] items-center gap-1.5 rounded-full border border-white/15 bg-[var(--bg-sidebar-island)] px-3 py-1.5 text-[11px] font-bold text-[var(--text-sidebar)] shadow-sm hover:bg-[var(--bg-sidebar-hover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-sidebar-hover)]/60 cursor-pointer transition-[border-color,background-color,box-shadow] duration-200 ${
          open ? "bg-[var(--bg-sidebar-hover)] border-white/25" : ""
        }`}
      >
        <span className="min-w-0 flex-1 truncate text-left">{selected?.label ?? value}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
            open ? "rotate-180 opacity-100" : "opacity-75"
          }`}
        />
      </button>

      <AnimatePresence>
        {open ? (
          <motion.ul
            id={listId}
            role="listbox"
            aria-label={ariaLabel}
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={MOTION_SPRINGS.snappy}
            className="dossier-header-select-menu absolute left-0 z-[60] mt-1.5 max-h-64 min-w-full w-max max-w-[min(100vw-2rem,20rem)] overflow-y-auto overflow-x-hidden rounded-2xl border border-white/15 bg-[var(--bg-sidebar-island)] p-1.5 text-[var(--text-sidebar)] shadow-[0_16px_48px_rgba(0,0,0,0.28)] [scrollbar-width:thin]"
          >
            {options.map((opt) => {
              const active = opt.value === value;
              return (
                <li key={opt.value} role="presentation">
                  <button
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => {
                      if (opt.value !== value) onChange(opt.value);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[11px] cursor-pointer transition-colors ${
                      active
                        ? "bg-[var(--bg-sidebar-hover)] text-[var(--text-sidebar)] font-bold ring-1 ring-white/15"
                        : "text-[var(--text-sidebar)]/90 font-semibold hover:bg-[var(--bg-sidebar-hover)] hover:text-[var(--text-sidebar)]"
                    }`}
                  >
                    <span className="min-w-0 flex-1 truncate">{opt.label}</span>
                    {active ? <Check className="h-3.5 w-3.5 shrink-0" /> : null}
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