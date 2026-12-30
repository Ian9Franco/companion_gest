"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useReducedMotion } from "framer-motion";
import { useAppStore } from "@/lib/store";
import { COMPANION_TOUR_STEPS, TOUR_START_EVENT, type TourStep } from "@/lib/tour/tourSteps";
import {
  WHATS_NEW_START_EVENT,
  getLatestWhatsNewRelease,
  getUnseenWhatsNewRelease,
  markWhatsNewSeen,
} from "@/lib/tour/whatsNewUpdates";
import { intersect, type TourRect } from "@/lib/tour/geometry";
import { TourSpotlight } from "./TourSpotlight";
import { TourTooltip } from "./TourTooltip";

function findTarget(id: string) {
  const candidates = document.querySelectorAll<HTMLElement>(`[data-tour="${id}"]`);
  return Array.from(candidates).find(el =>
    el.offsetWidth > 0 && el.offsetHeight > 0 && getComputedStyle(el).visibility === "visible"
  );
}

function visibleRect(el: HTMLElement): TourRect | null {
  const viewport = { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
  let rect = intersect(el.getBoundingClientRect(), viewport);
  for (let parent = el.parentElement; parent && rect; parent = parent.parentElement) {
    const style = getComputedStyle(parent);
    if (style.overflowX === "visible" && style.overflowY === "visible") continue;
    const bounds = parent.getBoundingClientRect();
    rect = intersect(rect, {
      left: style.overflowX === "visible" ? 0 : bounds.left,
      width: style.overflowX === "visible" ? viewport.width : bounds.width,
      top: style.overflowY === "visible" ? 0 : bounds.top,
      height: style.overflowY === "visible" ? viewport.height : bounds.height,
    });
  }
  return rect;
}

function useTarget(step: TourStep, reduced: boolean) {
  const router = useRouter();
  const pathname = usePathname();
  const [focus, setFocus] = useState<{ step: TourStep; rect: TourRect | null } | null>(null);

  useLayoutEffect(() => {
    let frame = 0;
    let target: HTMLElement | undefined;
    let targetId = step.id;
    let zoom: Animation | undefined;
    let last: TourRect | null = null;
    let missingSince = performance.now();
    let unavailable = false;
    let nextSearch = 0;
    let previousBounds: DOMRect | undefined;
    let dirty = true;
    const invalidate = () => { dirty = true; };
    window.addEventListener("resize", invalidate);
    window.addEventListener("scroll", invalidate, true);
    const ready = pathname === step.route;
    if (!ready) router.replace(step.route, { scroll: false });

    function measure() {
      const id = window.innerWidth < 1024 && step.mobileTarget ? step.mobileTarget : step.id;
      if (id !== targetId || !target?.isConnected || !target.offsetWidth || !target.offsetHeight) {
        if (!last && performance.now() < nextSearch) {
          frame = requestAnimationFrame(measure);
          return;
        }
        nextSearch = performance.now() + 100;
        zoom?.cancel();
        targetId = id;
        target = ready ? findTarget(id) : undefined;
        if (target) {
          dirty = true;
          const bounds = target.getBoundingClientRect();
          const mobileContent = window.innerWidth < 1024 && target.closest("main");
          const behindChrome = mobileContent && (bounds.top < 72 || bounds.bottom > window.innerHeight - 110);
          target.scrollIntoView({
            block: behindChrome ? "center" : "nearest",
            inline: "nearest",
            behavior: reduced ? "instant" : "smooth",
          });
          // El zoom se aplica al control real. No altera el layout ni las transformaciones de Motion.
          if (!reduced && id !== "navigation" && id !== "island") {
            const scale = 1 + Math.min(0.08, 10 / target.offsetWidth);
            zoom = target.animate([{ scale: 1 }, { scale }], {
              duration: 300, easing: "cubic-bezier(.22,1,.36,1)", fill: "forwards",
            });
          }
        }
      }
      // También siguen al objetivo los cambios de posición sin scroll (sidebar, rutas y zoom).
      if (target && last) {
        const bounds = target.getBoundingClientRect();
        if (!dirty && previousBounds && bounds.x === previousBounds.x && bounds.y === previousBounds.y &&
            bounds.width === previousBounds.width && bounds.height === previousBounds.height) {
          frame = requestAnimationFrame(measure);
          return;
        }
        previousBounds = bounds;
        dirty = false;
      }
      const rect = target && visibleRect(target);
      if (rect) {
        missingSince = performance.now();
        unavailable = false;
        if (!last || rect.left !== last.left || rect.top !== last.top ||
            rect.width !== last.width || rect.height !== last.height) {
          last = rect;
          setFocus({ step, rect });
        }
      } else if (last) {
        missingSince = performance.now();
        last = null;
        setFocus(null);
      } else if (!unavailable && performance.now() - missingSince > (ready ? 2400 : 8000)) {
        unavailable = true;
        setFocus({ step, rect: null });
      }
      frame = requestAnimationFrame(measure);
    }
    measure();
    return () => {
      window.removeEventListener("resize", invalidate);
      window.removeEventListener("scroll", invalidate, true);
      cancelAnimationFrame(frame);
      if (zoom && target?.isConnected && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const leaving = zoom;
        leaving.onfinish = () => leaving.cancel();
        leaving.playbackRate = -1.6;
        leaving.play();
      } else zoom?.cancel();
    };
  }, [step, pathname, router, reduced]);

  return focus?.step === step && (pathname === step.route || !focus.rect) ? focus : null;
}

function Tour({
  steps: customSteps,
  ariaLabel = "Tour guiado",
  variant = "default",
  onClose,
}: {
  steps?: TourStep[];
  ariaLabel?: string;
  variant?: "default" | "tva";
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const reduced = Boolean(useReducedMotion());
  const { activeFlavor } = useAppStore();
  const [steps] = useState(() =>
    customSteps ??
    COMPANION_TOUR_STEPS.filter(
      (step) => step.id !== "fees" || activeFlavor.features.commissions,
    ),
  );
  const [index, setIndex] = useState(0);
  const step = steps[index];
  const focus = useTarget(step, reduced);

  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);

  function move(delta: number) {
    if (!focus && delta > 0) return;
    setIndex(Math.max(0, Math.min(steps.length - 1, index + delta)));
  }

  return (
    <dialog ref={dialog} aria-label={ariaLabel} onCancel={onClose}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.repeat) return;
        if (event.key === "ArrowLeft") move(-1);
        if (event.key === "ArrowRight") move(1);
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none touch-pan-y overflow-hidden overscroll-none border-0 bg-transparent p-0 backdrop:bg-transparent">
      <TourSpotlight rect={focus?.rect ?? null} reducedMotion={reduced} stepId={step.id} />
      <TourTooltip step={step} index={index} total={steps.length}
        rect={focus?.rect ?? null} unavailable={focus?.rect === null}
        reducedMotion={reduced} variant={variant} onMove={move} onClose={onClose} />
    </dialog>
  );
}

export function CompanionTourProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { currentUserId } = useAppStore();
  const [mode, setMode] = useState<"full" | "whats-new" | null>(null);
  const [activeReleaseId, setActiveReleaseId] = useState<string | null>(null);

  useEffect(() => {
    const startFull = () => setMode("full");
    const startWhatsNew = () => {
      const latest = getLatestWhatsNewRelease();
      if (!latest) return;
      setActiveReleaseId(latest.id);
      setMode("whats-new");
    };
    window.addEventListener(TOUR_START_EVENT, startFull);
    window.addEventListener(WHATS_NEW_START_EVENT, startWhatsNew);
    return () => {
      window.removeEventListener(TOUR_START_EVENT, startFull);
      window.removeEventListener(WHATS_NEW_START_EVENT, startWhatsNew);
    };
  }, []);

  // Auto-dispara el recorrido visual de novedades UNA sola vez por usuario cuando hay update visual nueva
  useEffect(() => {
    if (mode !== null || pathname !== "/") return;
    const unseen = getUnseenWhatsNewRelease(currentUserId);
    if (!unseen) return;

    const timer = window.setTimeout(() => {
      if (document.hidden) return;
      if (document.querySelector("dialog[open]")) return;
      setActiveReleaseId(unseen.id);
      setMode("whats-new");
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [currentUserId, mode, pathname]);

  const whatsNewRelease = getLatestWhatsNewRelease();
  const closeTour = () => {
    if (mode === "whats-new" && activeReleaseId) {
      markWhatsNewSeen(activeReleaseId, currentUserId);
    }
    setMode(null);
  };

  return (
    <>
      {children}
      {mode === "full" && <Tour onClose={closeTour} />}
      {mode === "whats-new" && whatsNewRelease && (
        <Tour
          steps={whatsNewRelease.steps}
          ariaLabel={`Novedades: ${whatsNewRelease.label}`}
          variant="tva"
          onClose={closeTour}
        />
      )}
    </>
  );
}
