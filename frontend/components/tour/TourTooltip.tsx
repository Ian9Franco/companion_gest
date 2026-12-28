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
  onMove: (delta: number) => void;
  onClose: () => void;
};

export function TourTooltip({
  step, index, total, rect, unavailable, reducedMotion, onMove, onClose,
}: Props) {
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
      style={{
        visibility: size ? "visible" : "hidden",
        background: "linear-gradient(145deg, #ffffff26, transparent 55%), color-mix(in srgb, var(--bg-surface) 87%, transparent)",
        boxShadow: "inset 0 1px 0 #ffffff85, inset 0 0 0 1px #ffffff36, 0 16px 52px -12px #0007",
      }}
      className="absolute top-0 left-0 w-[min(360px,calc(100vw-24px))] overflow-y-auto overscroll-contain rounded-[26px] text-[var(--text-primary)] backdrop-blur-2xl backdrop-saturate-150"
    >
      <div ref={content} className="p-4">
        <div className="flex items-center gap-2 text-[11px] font-bold tracking-wide">
          <Compass aria-hidden className="size-4 text-[var(--ui-accent-ink)]" />
          <span className="uppercase">{step.section}</span>
          <span className="ml-auto tabular-nums text-[var(--text-secondary)]">{index + 1} / {total}</span>
          <button type="button" onClick={onClose} aria-label="Cerrar tour"
            className="grid size-8 cursor-pointer place-items-center rounded-full bg-[var(--ui-hover)] hover:bg-[var(--border-subtle)]">
            <X className="size-4" />
          </button>
        </div>
        <div className="my-3 h-1 overflow-hidden rounded-full bg-[var(--border-subtle)]">
          <motion.div initial={false} animate={{ scaleX: (index + 1) / total }}
            transition={{ duration }} className="h-full origin-left rounded-full bg-[var(--ui-accent-ink)]" />
        </div>
        <div aria-live="polite" aria-atomic="true">
          <motion.div key={step.id + String(unavailable)}
            initial={{ opacity: reducedMotion ? 1 : 0, y: reducedMotion ? 0 : 5 }}
            animate={{ opacity: 1, y: 0 }} transition={{ duration }}>
            <h2 className="font-editorial text-lg leading-tight font-bold">{step.title}</h2>
            <p className="mt-2 min-h-16 text-[13px] leading-5 text-[var(--text-secondary)]">
              {unavailable && step.id === "dossier"
                ? "No hay una ficha visible en esta lista. Cuando tengas un cliente a la vista, abrí su ficha para consultar el protocolo y las redes."
                : unavailable ? "Este control no está disponible en la vista actual. Podés continuar con el recorrido o volver al paso anterior."
                : viewport.width < 1024 && step.mobileBody ? step.mobileBody : step.body}
            </p>
          </motion.div>
        </div>
        <div className="mt-4 flex items-center gap-2 text-xs font-bold">
          <button type="button" onClick={onClose} className="mr-auto cursor-pointer text-[var(--text-secondary)] hover:underline">
            Salir
          </button>
          <button type="button" aria-label="Anterior" disabled={!index} onClick={() => onMove(-1)}
            className="flex h-10 cursor-pointer items-center gap-1 rounded-full border border-[var(--border-strong)] px-3 hover:bg-[var(--ui-hover)] disabled:opacity-35">
            <ChevronLeft className="size-4" /><span className="hidden min-[360px]:inline">Anterior</span>
          </button>
          <button type="button" disabled={pending} onClick={() => last ? onClose() : onMove(1)}
            className="flex h-10 cursor-pointer items-center gap-1 rounded-full bg-[var(--ui-action-bg)] px-4 text-[var(--ui-action-text)] transition-opacity hover:opacity-85 disabled:opacity-60">
            {pending ? "Cargando…" : last ? "Finalizar" : "Siguiente"}
            {!last && <ChevronRight className="size-4" />}
          </button>
        </div>
      </div>
    </motion.div>
  );
}
