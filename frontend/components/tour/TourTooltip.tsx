"use client";

import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type { TourStep } from "@/lib/tour/tourSteps";
import type { TourRect } from "./TourSpotlight";

function computePosition(
  rect: TourRect | null,
  placement: TourStep["preferredPlacement"] = "bottom",
): React.CSSProperties {
  if (typeof window === "undefined") {
    return { bottom: 20, left: "50%", transform: "translateX(-50%)" };
  }
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const cardW = Math.min(360, vw - 24);
  const estH = 220;

  // En mobile siempre abajo como bottom-sheet para que nunca tape el foco.
  if (vw < 640 || !rect) {
    return {
      left: Math.max(12, (vw - cardW) / 2),
      bottom: 16,
      width: cardW,
    };
  }

  let top = rect.top + rect.height + 18;
  let left = rect.left;

  if (placement === "right" && rect.left + rect.width + cardW + 28 < vw) {
    left = rect.left + rect.width + 18;
    top = Math.min(vh - estH - 16, Math.max(16, rect.top));
  } else if (placement === "left" && rect.left - cardW - 28 > 0) {
    left = rect.left - cardW - 18;
    top = Math.min(vh - estH - 16, Math.max(16, rect.top));
  } else {
    if (top + estH > vh - 16) {
      top = Math.max(16, rect.top - estH - 18);
    }
    left = Math.min(vw - cardW - 16, Math.max(16, rect.left + rect.width / 2 - cardW / 2));
  }

  return { top, left, width: cardW };
}

/**
 * Tarjeta descriptiva animada con escritura progresiva (typewriter)
 * que respeta negritas reales (`segment.bold`) y permite completar al instante con clic.
 */
export function TourTooltip({
  step,
  stepIndex,
  totalSteps,
  rect,
  reducedMotion,
  onPrev,
  onNext,
  onClose,
}: {
  step: TourStep;
  stepIndex: number;
  totalSteps: number;
  rect: TourRect | null;
  reducedMotion: boolean;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
}) {
  const fullLength = useMemo(
    () => step.body.reduce((acc, seg) => acc + seg.text.length, 0),
    [step.body],
  );
  const [typedCount, setTypedCount] = useState(reducedMotion ? fullLength : 0);

  useEffect(() => {
    if (reducedMotion) {
      setTypedCount(fullLength);
      return;
    }
    setTypedCount(0);
    const id = window.setInterval(() => {
      setTypedCount((prev) => {
        if (prev >= fullLength) {
          window.clearInterval(id);
          return fullLength;
        }
        return Math.min(fullLength, prev + 3);
      });
    }, 18);
    return () => window.clearInterval(id);
  }, [step.id, fullLength, reducedMotion]);

  const renderedSegments = useMemo(() => {
    let remaining = typedCount;
    const out: { text: string; bold?: boolean }[] = [];
    for (const seg of step.body) {
      if (remaining <= 0) break;
      const take = Math.min(remaining, seg.text.length);
      out.push({ text: seg.text.slice(0, take), bold: seg.bold });
      remaining -= take;
    }
    return out;
  }, [step.body, typedCount]);

  const isTyping = typedCount < fullLength;
  const isLast = stepIndex === totalSteps - 1;
  const style = computePosition(rect, step.preferredPlacement);

  return (
    <motion.div
      key={step.id}
      role="dialog"
      aria-label={`Tour guiado: ${step.title}`}
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.97 }}
      transition={{ duration: 0.24, ease: "easeOut" }}
      style={style}
      onClick={() => {
        if (isTyping) setTypedCount(fullLength);
      }}
      className="fixed z-[195] rounded-[22px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 text-[var(--text-primary)] shadow-[0_24px_60px_-14px_rgba(0,0,0,0.55)]"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
            {step.section} · {stepIndex + 1}/{totalSteps}
          </p>
          <h3 className="mt-0.5 text-sm font-extrabold leading-tight text-[var(--text-primary)]">
            {step.title}
          </h3>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          aria-label="Cerrar tour"
          className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-full border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <X className="size-3.5" />
        </button>
      </div>

      <p className="mt-2.5 min-h-[60px] text-xs leading-relaxed text-[var(--text-secondary)]">
        {renderedSegments.map((seg, idx) =>
          seg.bold ? (
            <strong key={idx} className="font-bold text-[var(--text-primary)]">
              {seg.text}
            </strong>
          ) : (
            <span key={idx}>{seg.text}</span>
          ),
        )}
        {isTyping && (
          <span
            aria-hidden="true"
            className="ml-0.5 inline-block h-3 w-1 animate-pulse rounded-sm bg-[var(--text-primary)] align-middle"
          />
        )}
      </p>

      {/* Barra de progreso */}
      <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
        <div
          className="h-full rounded-full bg-[var(--text-primary)] transition-all duration-300"
          style={{ width: `${((stepIndex + 1) / totalSteps) * 100}%` }}
        />
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="cursor-pointer text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          Saltar
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={stepIndex === 0}
            onClick={(e) => {
              e.stopPropagation();
              onPrev();
            }}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--text-primary)] disabled:opacity-40"
          >
            <ChevronLeft className="size-3.5" />
            Anterior
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (isLast) onClose();
              else onNext();
            }}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[var(--text-primary)] px-3 py-1.5 text-[11px] font-bold text-[var(--bg-canvas)]"
          >
            {isLast ? "Finalizar" : "Siguiente"}
            {!isLast && <ChevronRight className="size-3.5" />}
          </button>
        </div>
      </div>
    </motion.div>
  );
}
