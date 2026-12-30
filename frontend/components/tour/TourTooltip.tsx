"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { motion, useAnimationControls } from "framer-motion";
import { ChevronLeft, ChevronRight, Compass, X } from "lucide-react";
import { placeCard, type Size, type TourRect } from "@/lib/tour/geometry";
import type { TourStep } from "@/lib/tour/tourSteps";

type Props = {
  step: TourStep;
  index: number;
  total: number;
  rect: TourRect | null;
  unavailable: boolean;
  reducedMotion: boolean;
  variant?: "default" | "tva";
  onMove: (delta: number) => void;
  onClose: () => void;
};

export function TourTooltip({
  step, index, total, rect, unavailable, reducedMotion, variant = "default", onMove, onClose,
}: Props) {
  const isTva = variant === "tva";
  const content = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [viewport, setViewport] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
  const last = index === total - 1;
  const pending = !rect && !unavailable;
  const duration = reducedMotion ? 0 : 0.28;

  useLayoutEffect(() => {
    const el = content.current!;
    const measure = () => setSize({ width: el.offsetWidth, height: el.offsetHeight });
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    const resize = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener("resize", resize);
    el.parentElement!.scrollTop = 0;
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, [step.id, unavailable]);

  const controls = useAnimationControls();
  const placed = useRef(false);
  useLayoutEffect(() => {
    if (!size || (pending && placed.current)) return;
    const position = rect ? placeCard(rect, viewport, size) : {
      x: (viewport.width - size.width) / 2,
      y: Math.max(12, (viewport.height - size.height) / 2),
      maxHeight: viewport.height - 24,
    };
    // Al cambiar de ruta, mantenemos la última posición hasta encontrar el nuevo control.
    if (!placed.current || reducedMotion) controls.set(position);
    else void controls.start({ ...position, transition: { duration, ease: [0.22, 1, 0.36, 1] } });
    placed.current = true;
  }, [controls, duration, pending, rect, reducedMotion, size, viewport]);

  return (
    <motion.div
      initial={false}
      animate={controls}
      style={
        isTva
          ? {
              visibility: size ? "visible" : "hidden",
              background:
                "repeating-linear-gradient(0deg, rgba(255,157,59,0.03) 0px, rgba(255,157,59,0.03) 1px, transparent 1px, transparent 3px), linear-gradient(155deg, rgba(42,22,9,0.96) 0%, rgba(19,11,6,0.98) 100%)",
              border: "1px solid rgba(255,157,59,0.55)",
              boxShadow:
                "inset 0 1px 0 rgba(255,205,133,0.35), 0 0 0 1px rgba(255,157,59,0.18), 0 22px 58px -12px rgba(0,0,0,0.75), 0 0 32px -12px rgba(255,140,40,0.45)",
            }
          : {
              visibility: size ? "visible" : "hidden",
              background:
                "linear-gradient(145deg, #ffffff26, transparent 55%), color-mix(in srgb, var(--bg-surface) 87%, transparent)",
              boxShadow:
                "inset 0 1px 0 #ffffff85, inset 0 0 0 1px #ffffff36, 0 16px 52px -12px #0007",
            }
      }
      className={`absolute top-0 left-0 w-[min(380px,calc(100vw-24px))] overflow-y-auto overscroll-contain rounded-[24px] backdrop-blur-2xl backdrop-saturate-150 ${
        isTva ? "text-[#fdf1dc]" : "text-[var(--text-primary)]"
      }`}
    >
      <div ref={content} className="p-4">
        <div className="flex items-center gap-2 text-[11px] font-bold tracking-wide">
          {isTva ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src="/miss_minutes/miss_minutes_logo.png"
              alt="Miss Minutes"
              className="size-6 shrink-0 rounded-full object-cover ring-1 ring-[#ff9d3b]/70"
            />
          ) : (
            <Compass aria-hidden className="size-4 text-[var(--ui-accent-ink)]" />
          )}
          <span
            className={`uppercase ${
              isTva ? "font-mono text-[10px] tracking-[0.14em] text-[#ffb35c]" : ""
            }`}
          >
            {isTva ? `TVA · ${step.section}` : step.section}
          </span>
          <span
            className={`ml-auto tabular-nums ${
              isTva ? "font-mono text-[10px] text-[#e8c391]/80" : "text-[var(--text-secondary)]"
            }`}
          >
            {index + 1} / {total}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar tour"
            className={`grid size-8 cursor-pointer place-items-center rounded-full transition-colors ${
              isTva
                ? "bg-[#ff9d3b]/15 text-[#ffd59e] hover:bg-[#ff9d3b]/25"
                : "bg-[var(--ui-hover)] hover:bg-[var(--border-subtle)]"
            }`}
          >
            <X className="size-4" />
          </button>
        </div>

        <div
          className={`my-3 h-1 overflow-hidden rounded-full ${
            isTva ? "bg-[#ff9d3b]/20" : "bg-[var(--border-subtle)]"
          }`}
        >
          <motion.div
            initial={false}
            animate={{ scaleX: (index + 1) / total }}
            transition={{ duration }}
            className={`h-full origin-left rounded-full ${
              isTva ? "bg-[#ff9d3b] shadow-[0_0_8px_#ff9d3b]" : "bg-[var(--ui-accent-ink)]"
            }`}
          />
        </div>

        <div aria-live="polite" aria-atomic="true" className={isTva ? "flex items-start gap-3" : ""}>
          <motion.div
            key={step.id + String(unavailable)}
            initial={{ opacity: reducedMotion ? 1 : 0, y: reducedMotion ? 0 : 5 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration }}
            className="min-w-0 flex-1"
          >
            <h2
              className={`leading-tight font-bold ${
                isTva ? "font-mono text-[15px] tracking-tight text-[#fff2d9]" : "font-editorial text-lg"
              }`}
            >
              {step.title}
            </h2>
            <p
              className={`mt-2 min-h-14 text-[12.5px] leading-5 ${
                isTva ? "text-[#f2d6b3]/90" : "text-[var(--text-secondary)]"
              }`}
            >
              {unavailable && step.id === "dossier"
                ? "No hay una ficha visible en esta lista. Cuando tengas un cliente a la vista, abrí su ficha para consultar el protocolo y las redes."
                : unavailable
                  ? "Este control no está disponible en la vista actual. Podés continuar con el recorrido o volver al paso anterior."
                  : viewport.width < 1024 && step.mobileBody
                    ? step.mobileBody
                    : step.body}
            </p>
          </motion.div>

          {isTva ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src="/miss_minutes/miss_minutes_accessapprove.webp"
              alt="Miss Minutes"
              className="pointer-events-none mt-1 h-20 w-20 shrink-0 object-contain drop-shadow-[0_6px_16px_rgba(255,140,40,0.4)]"
            />
          ) : null}
        </div>

        <div className="mt-4 flex items-center gap-2 text-xs font-bold">
          <button
            type="button"
            onClick={onClose}
            className={`mr-auto cursor-pointer hover:underline ${
              isTva ? "font-mono text-[11px] uppercase tracking-wider text-[#e8c391]/80" : "text-[var(--text-secondary)]"
            }`}
          >
            Salir
          </button>
          <button
            type="button"
            aria-label="Anterior"
            disabled={!index}
            onClick={() => onMove(-1)}
            className={`flex h-9 cursor-pointer items-center gap-1 rounded-full border px-3 disabled:opacity-35 ${
              isTva
                ? "border-[#ff9d3b]/45 text-[#ffd59e] hover:bg-[#ff9d3b]/15"
                : "border-[var(--border-strong)] hover:bg-[var(--ui-hover)]"
            }`}
          >
            <ChevronLeft className="size-4" />
            <span className="hidden min-[360px]:inline">Anterior</span>
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => (last ? onClose() : onMove(1))}
            className={`flex h-9 cursor-pointer items-center gap-1 rounded-full px-4 transition-opacity hover:opacity-90 disabled:opacity-60 ${
              isTva
                ? "bg-[#ff9d3b] font-mono text-[11.5px] uppercase tracking-wide text-[#1f1005] shadow-[0_0_16px_-4px_rgba(255,157,59,0.7)]"
                : "bg-[var(--ui-action-bg)] text-[var(--ui-action-text)]"
            }`}
          >
            {pending ? "Cargando…" : last ? (isTva ? "Entendido" : "Finalizar") : "Siguiente"}
            {!last && <ChevronRight className="size-4" />}
          </button>
        </div>
      </div>
    </motion.div>
  );
}
