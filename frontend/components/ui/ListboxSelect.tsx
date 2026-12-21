"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown } from "lucide-react";
import { MOTION_SPRINGS } from "@/lib/motion/presets";

export type ListboxOption<T extends string | number> = {
  value: T;
  label: string;
};

interface ListboxSelectProps<T extends string | number> {
  value: T;
  onChange: (value: T) => void;
  options: ListboxOption<T>[];
  ariaLabel: string;
  className?: string;
  triggerClassName?: string;
  triggerStyle?: React.CSSProperties;
  /** Muestra el label completo en el botón (sin truncate). */
  fullLabel?: boolean;
  mono?: boolean;
}

type MenuPos = {
  top: number;
  left: number;
  minWidth: number;
  openUp: boolean;
};

/**
 * Selector compacto tipo píldora con panel listbox (accesible, teclado y clic fuera).
 * El panel se renderiza en portal para no quedar recortado por overflow de filas del planificador.
 */
export function ListboxSelect<T extends string | number>({
  value,
  onChange,
  options,
  ariaLabel,
  className = "",
  triggerClassName = "",
  triggerStyle,
  fullLabel = false,
  mono = false,
}: ListboxSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [menuPos, setMenuPos] = useState<MenuPos | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listboxId = useId();

  const selectedIndex = options.findIndex((o) => o.value === value);
  const selected = options[selectedIndex] ?? options[0];

  const updateMenuPos = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const estHeight = Math.min(260, options.length * 34 + 20);
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < estHeight && rect.top > estHeight;
    setMenuPos({
      top: openUp ? rect.top - 6 : rect.bottom + 6,
      left: rect.left,
      minWidth: Math.max(rect.width, 168),
      openUp,
    });
  }, [options.length]);

  useEffect(() => {
    if (!open) return;
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
    updateMenuPos();
  }, [open, selectedIndex, updateMenuPos]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (rootRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onScrollOrResize = () => updateMenuPos();
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [open, updateMenuPos]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    listRef.current.focus();
    const active = listRef.current.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    active?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex]);

  const choose = (index: number) => {
    const opt = options[index];
    if (!opt) return;
    onChange(opt.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const onTriggerKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      e.stopPropagation();
      if (!open) {
        setOpen(true);
        setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
      }
    }
    if (e.key === "Escape" && open) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    }
  };

  const onListKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(options.length - 1, i + 1));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      choose(activeIndex);
    }
    if (e.key === "Home") {
      e.preventDefault();
      setActiveIndex(0);
    }
    if (e.key === "End") {
      e.preventDefault();
      setActiveIndex(options.length - 1);
    }
  };

  const panel =
    typeof document !== "undefined" ? (
      <AnimatePresence>
        {open && menuPos && (
          <motion.div
            ref={panelRef}
            initial={{ opacity: 0, y: menuPos.openUp ? 4 : -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: menuPos.openUp ? 4 : -4, scale: 0.98 }}
            transition={MOTION_SPRINGS.snappy}
            style={{
              position: "fixed",
              top: menuPos.top,
              left: menuPos.left,
              minWidth: menuPos.minWidth,
              transform: menuPos.openUp ? "translateY(-100%)" : undefined,
              zIndex: 260,
            }}
            className="pointer-events-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <ul
              ref={listRef}
              id={listboxId}
              role="listbox"
              aria-label={ariaLabel}
              tabIndex={-1}
              onKeyDown={onListKeyDown}
              className="ui-panel max-h-60 overflow-y-auto overscroll-contain rounded-xl border border-[#E6E2D8] bg-white p-1 shadow-[var(--shadow-float)] outline-none"
            >
              {options.map((opt, index) => {
                const isSelected = opt.value === value;
                const isActive = index === activeIndex;
                return (
                  <li key={String(opt.value)} role="none">
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      data-index={index}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => choose(index)}
                      className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-bold transition-colors ${
                        isSelected
                          ? "ui-accent"
                          : isActive
                            ? "bg-[var(--bg-canvas)] text-[#141413]"
                            : "text-[#141413] hover:bg-[var(--bg-canvas)]"
                      }`}
                    >
                      <span className={mono ? "font-mono tabular-nums" : ""}>{opt.label}</span>
                      {isSelected && <Check className="size-3.5 shrink-0" aria-hidden />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    ) : null;

  return (
    <div ref={rootRef} className={`relative ${open ? "z-[40]" : "z-[1]"} ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? listboxId : undefined}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        onKeyDown={onTriggerKeyDown}
        style={triggerStyle}
        className={`inline-flex min-h-7 items-center gap-0.5 rounded-lg border-2 px-2 py-1 text-[10.5px] font-extrabold shadow-[inset_0_1px_0_rgba(255,255,255,0.4)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ui-accent-ink)]/35 cursor-pointer ${
          fullLabel ? "w-full min-w-0 max-w-full justify-between" : "max-w-[9.5rem]"
        } ${mono ? "font-mono tabular-nums" : ""} ${triggerClassName}`}
      >
        <span
          className={
            fullLabel ? "min-w-0 truncate text-left" : "truncate"
          }
          title={selected?.label}
        >
          {selected?.label}
        </span>
        <ChevronDown
          className={`size-3 shrink-0 text-[#5C5A55] transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>

      {panel && createPortal(panel, document.body)}
    </div>
  );
}