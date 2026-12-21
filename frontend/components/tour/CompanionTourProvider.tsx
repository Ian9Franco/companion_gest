"use client";

import React, { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, useReducedMotion } from "framer-motion";
import { COMPANION_TOUR_STEPS, TOUR_START_EVENT } from "@/lib/tour/tourSteps";
import { TourGhostCursor } from "./TourGhostCursor";
import { TourSpotlight, type TourRect } from "./TourSpotlight";
import { TourTooltip } from "./TourTooltip";

function findVisibleTarget(selector: string): HTMLElement | null {
  const parts = selector
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  for (const part of parts) {
    const candidates = Array.from(document.querySelectorAll<HTMLElement>(part));
    for (const el of candidates) {
      const r = el.getBoundingClientRect();
      if (r.width >= 16 && r.height >= 16) return el;
    }
  }
  return null;
}

function measureRect(el: HTMLElement | null): TourRect | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 12 || r.height < 12) return null;
  // Acotar elementos gigantes (`main`) para que el foco siga viéndose limpio.
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const top = Math.max(8, r.top);
  const left = Math.max(8, r.left);
  const maxW = Math.min(r.width, vw - left - 12);
  const maxH = Math.min(r.height, vh - top - 12, 420);
  return { top, left, width: Math.max(24, maxW), height: Math.max(24, maxH) };
}

/**
 * Proveedor global del tour guiado interactivo.
 * Vive en `DashboardChrome` para sobrevivir a los cambios de ruta y escucha
 * `companion:start-tour` desde cualquier botón (sidebar, Dynamic Island, etc.).
 */
export function CompanionTourProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const reducedMotion = Boolean(useReducedMotion());

  const [active, setActive] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<TourRect | null>(null);

  const step = active ? COMPANION_TOUR_STEPS[stepIndex] ?? null : null;

  const closeTour = useCallback(() => {
    setActive(false);
    setRect(null);
  }, []);

  useEffect(() => {
    const onStart = () => {
      setStepIndex(0);
      setActive(true);
    };
    window.addEventListener(TOUR_START_EVENT, onStart);
    return () => window.removeEventListener(TOUR_START_EVENT, onStart);
  }, []);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeTour();
      if (e.key === "ArrowRight") {
        setStepIndex((i) => Math.min(COMPANION_TOUR_STEPS.length - 1, i + 1));
      }
      if (e.key === "ArrowLeft") {
        setStepIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, closeTour]);

  // Navega si la ruta del paso actual es distinta y localiza el objetivo con retry corto.
  useEffect(() => {
    if (!step) return;
    if (pathname !== step.route) {
      setRect(null);
      router.push(step.route);
      return;
    }

    let cancelled = false;
    let tries = 0;

    const locate = () => {
      if (cancelled) return;
      const el = findVisibleTarget(step.selector);
      if (el) {
        if (!reducedMotion) {
          el.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
        }
        setRect(measureRect(el));
        return;
      }
      tries += 1;
      if (tries < 10) {
        window.setTimeout(locate, 140);
      } else {
        setRect(null);
      }
    };

    const initial = window.setTimeout(locate, 120);
    const onViewportChange = () => {
      const el = findVisibleTarget(step.selector);
      setRect(measureRect(el));
    };
    window.addEventListener("resize", onViewportChange);
    window.addEventListener("scroll", onViewportChange, true);

    return () => {
      cancelled = true;
      window.clearTimeout(initial);
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("scroll", onViewportChange, true);
    };
  }, [step, pathname, router, reducedMotion]);

  return (
    <>
      {children}
      <AnimatePresence>
        {active && step && (
          <React.Fragment key="companion-tour-overlay">
            <TourSpotlight
              rect={rect}
              reducedMotion={reducedMotion}
              onBackdropClick={closeTour}
            />
            <TourGhostCursor
              rect={rect}
              action={step.cursorAction}
              stepKey={step.id}
              reducedMotion={reducedMotion}
            />
            <TourTooltip
              step={step}
              stepIndex={stepIndex}
              totalSteps={COMPANION_TOUR_STEPS.length}
              rect={rect}
              reducedMotion={reducedMotion}
              onPrev={() => setStepIndex((i) => Math.max(0, i - 1))}
              onNext={() =>
                setStepIndex((i) => Math.min(COMPANION_TOUR_STEPS.length - 1, i + 1))
              }
              onClose={closeTour}
            />
          </React.Fragment>
        )}
      </AnimatePresence>
    </>
  );
}
