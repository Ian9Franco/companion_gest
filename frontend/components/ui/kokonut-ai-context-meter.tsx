"use client";

import React, { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { AnimatePresence, motion } from "framer-motion";

export interface ContextSegment {
  id: string;
  label: string;
  tokens: number;
  color?: string;
}

export interface AIContextMeterProps {
  segments: ContextSegment[];
  limit?: number;
  compactAt?: number;
  onCompact?: () => void;
  model?: string;
  defaultOpen?: boolean;
  className?: string;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function pixelMask(
  columns: number,
  rows: number,
  densityAt: (row: number) => number,
  cell: number,
): CSSProperties {
  let rects = "";
  for (let y = 0; y < rows; y++) {
    const on = Math.round(densityAt(y) * 16);
    for (let x = 0; x < columns; x++) {
      if (BAYER[(y % 4) * 4 + (x % 4)]! < on) {
        rects += `<rect x='${x}' y='${y}' width='1' height='1'/>`;
      }
    }
  }
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${columns}' height='${rows}' shape-rendering='crispEdges'>${rects}</svg>`;
  const image = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  const size = `${columns * cell}px ${rows * cell}px`;
  return {
    maskImage: image,
    WebkitMaskImage: image,
    maskSize: size,
    WebkitMaskSize: size,
    maskPosition: "left bottom",
    WebkitMaskPosition: "left bottom",
  };
}

const FREE_DITHER = pixelMask(4, 4, () => 0.25, 2);
const LIMIT_DITHER = pixelMask(4, 4, () => 0.25, 2);
const FREE_SWATCH = pixelMask(4, 4, () => 0.5, 1);
const EASE_OUT = [0.23, 1, 0.32, 1] as const;

const FALLBACK_COLORS = [
  "bg-zinc-400",
  "bg-violet-400",
  "bg-amber-400",
  "bg-sky-500",
];

function formatTokens(tokens: number): string {
  return tokens >= 1000
    ? `${(tokens / 1000).toFixed(tokens >= 10_000 ? 0 : 1)}k`
    : `${Math.round(tokens)}`;
}

function percent(value: number): string {
  return `${value.toFixed(1)}%`;
}

function levelColor(share: number, compactAt: number): string {
  if (share >= compactAt + (1 - compactAt) / 2) return "text-rose-500";
  if (share >= compactAt - 0.1) return "text-amber-500";
  return "text-[var(--text-primary)]";
}

function Ring({ share }: { share: number }) {
  const radius = 6;
  const circumference = 2 * Math.PI * radius;
  return (
    <svg aria-hidden="true" className="size-4 shrink-0 -rotate-90" fill="none" viewBox="0 0 16 16">
      <circle
        className="stroke-[var(--border-subtle)]"
        cx="8"
        cy="8"
        r={radius}
        strokeWidth="2"
      />
      <circle
        className="stroke-current transition-[stroke-dashoffset] duration-300"
        cx="8"
        cy="8"
        r={radius}
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - Math.min(1, Math.max(0, share)))}
        strokeLinecap="round"
        strokeWidth="2"
      />
    </svg>
  );
}

/**
 * Medidor de ventana de contexto (adaptado de Kokonut UI a Framer Motion + tokens semánticos).
 */
export function AIContextMeter({
  segments,
  limit = 128_000,
  compactAt = 0.8,
  onCompact,
  model = "Companion AI",
  defaultOpen = false,
  className = "",
}: AIContextMeterProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const [open, setOpen] = useState(defaultOpen);
  const [active, setActive] = useState<string | null>(null);

  const used = segments.reduce((sum, s) => sum + s.tokens, 0);
  const free = Math.max(0, limit - used);
  const share = limit > 0 ? used / limit : 0;

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (rootRef.current?.contains(document.activeElement)) {
          triggerRef.current?.focus();
        }
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`relative inline-flex ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        aria-controls={panelId}
        aria-expanded={open}
        aria-label={`Contexto ${Math.round(share * 100)}% usado. Ver detalle`}
        onClick={() => setOpen((v) => !v)}
        className={`ai-metal-btn inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-[11px] font-bold transition-transform hover:-translate-y-px active:scale-95 ${levelColor(
          share,
          compactAt,
        )}`}
      >
        <Ring share={share} />
        <span className="tabular-nums">{Math.max(0, share * 100).toFixed(share < 0.01 && share > 0 ? 1 : 0)}%</span>
        <span className="hidden max-w-[110px] truncate text-[10px] font-medium text-[var(--text-muted)] md:inline">
          {formatTokens(used)}
        </span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id={panelId}
            initial={{ opacity: 0, scale: 0.96, y: 4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 4, transition: { duration: 0.12, ease: EASE_OUT } }}
            transition={{ duration: 0.16, ease: EASE_OUT }}
            className="ai-metal-border absolute left-0 top-full z-50 mt-2 w-72 max-w-[calc(100vw-3rem)] origin-top-left rounded-2xl p-3 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)] backdrop-blur-2xl"
            style={{ backgroundColor: "color-mix(in srgb, var(--bg-surface) 94%, var(--bg-canvas))" }}
          >
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <p className="text-xs font-extrabold text-[var(--text-primary)]">Contexto · {model}</p>
              <p className="text-[10.5px] tabular-nums text-[var(--text-muted)]">
                {formatTokens(used)} / {formatTokens(limit)}
              </p>
            </div>

            <div className="relative" onPointerLeave={() => setActive(null)}>
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 rounded-l-full bg-[var(--text-muted)]/60"
                style={{ ...FREE_DITHER, width: `${compactAt * 100}%` }}
              />
              <span
                aria-hidden="true"
                className="absolute inset-y-0 right-0 rounded-r-full bg-rose-400/70"
                style={{ ...LIMIT_DITHER, width: `${(1 - compactAt) * 100}%` }}
              />
              <div className="relative flex h-2 overflow-hidden rounded-full">
                {segments.map((segment, index) => {
                  const pct = Math.min(100, (segment.tokens / Math.max(1, limit)) * 100);
                  const cls = segment.color ?? FALLBACK_COLORS[index % FALLBACK_COLORS.length]!;
                  return (
                    <span
                      key={segment.id}
                      onPointerEnter={() => setActive(segment.id)}
                      className={`h-full transition-[width,opacity] duration-300 ${
                        index > 0 && segment.tokens > 0 ? "ml-px" : ""
                      } ${cls} ${active && active !== segment.id ? "opacity-30" : ""}`}
                      style={{ width: `${pct}%` }}
                    />
                  );
                })}
              </div>
              <span
                aria-hidden="true"
                className="absolute -bottom-1 -top-1 w-px bg-[var(--text-muted)]"
                style={{ left: `${compactAt * 100}%` }}
              />
            </div>

            <ul className="mt-3 space-y-0.5">
              {segments.map((segment, index) =>
                segment.tokens > 0 ? (
                  <li
                    key={segment.id}
                    onPointerEnter={() => setActive(segment.id)}
                    onPointerLeave={() => setActive(null)}
                    className={`flex items-center gap-2 rounded-lg px-1.5 py-1 text-[11px] ${
                      active === segment.id ? "bg-[var(--bg-canvas)]" : ""
                    }`}
                  >
                    <span
                      className={`size-2 rounded-[3px] ${
                        segment.color ?? FALLBACK_COLORS[index % FALLBACK_COLORS.length]
                      }`}
                    />
                    <span className="text-[var(--text-secondary)]">{segment.label}</span>
                    <span className="ml-auto tabular-nums text-[var(--text-primary)]">
                      {formatTokens(segment.tokens)}
                    </span>
                    <span className="w-10 text-right tabular-nums text-[var(--text-muted)]">
                      {percent((segment.tokens / Math.max(1, limit)) * 100)}
                    </span>
                  </li>
                ) : null,
              )}
              <li className="flex items-center gap-2 px-1.5 py-1 text-[11px]">
                <span className="size-2 bg-[var(--text-muted)]" style={FREE_SWATCH} />
                <span className="text-[var(--text-muted)]">Libre</span>
                <span className="ml-auto tabular-nums text-[var(--text-muted)]">
                  {formatTokens(free)}
                </span>
                <span className="w-10 text-right tabular-nums text-[var(--text-muted)]">
                  {percent((free / Math.max(1, limit)) * 100)}
                </span>
              </li>
            </ul>

            {onCompact ? (
              <div className="mt-2.5 flex items-center justify-between border-t border-[var(--border-subtle)] pt-2.5">
                <span className="text-[10.5px] text-[var(--text-muted)]">Limpiar turnos viejos</span>
                <button
                  type="button"
                  onClick={() => {
                    onCompact();
                    setOpen(false);
                  }}
                  className="ui-action cursor-pointer rounded-full px-2.5 py-1 text-[10.5px] font-bold"
                >
                  Compactar
                </button>
              </div>
            ) : null}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default AIContextMeter;
