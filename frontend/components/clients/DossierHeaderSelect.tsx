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
    <div ref={rootRef} className={`relative keep-light ${maxWidthClass}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={listId}
        aria-haspopup="listbox"
        onClick={() => setOpen((prev) => !prev)}
        className="keep-light inline-flex w-full min-w-[7rem] items-center gap-1.5 rounded-full border border-black/12 bg-white px-3 py-1.5 text-[11px] font-bold text-[#141413] shadow-[0_1px_0_rgba(0,0,0,0.05)] hover:border-black/20 hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#141413]/12 cursor-pointer transition-[border-color,background-color,box-shadow] duration-200"
      >
        <span className="min-w-0 flex-1 truncate text-left">{selected?.label ?? value}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 opacity-50 transition-transform duration-200 ${
            open ? "rotate-180" : ""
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
            className="keep-light dossier-header-select-menu absolute left-0 z-50 mt-1.5 max-h-64 min-w-full w-max max-w-[min(100vw-2rem,20rem)] overflow-y-auto overflow-x-hidden rounded-2xl border border-black/10 bg-white p-2 text-[#141413] shadow-[0_16px_48px_rgba(0,0,0,0.14)] [scrollbar-width:thin]"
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
                    className={`keep-light flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-[11px] font-semibold cursor-pointer transition-colors ${
                      active
                        ? "keep-dark bg-[#141413] text-white"
                        : "text-[#141413] hover:bg-black/[0.06]"
                    }`}
                  >
                    <span className="min-w-0 flex-1 truncate">{opt.label}</span>
                    {active ? <Check className="h-3.5 w-3.5 shrink-0 opacity-90" /> : null}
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