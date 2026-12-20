"use client";

import { useEffect, type RefObject } from "react";

export interface SmoothWheelScrollOptions {
  /** Desactiva el comportamiento inercial (ej. en móvil o scroll natural). */
  disabled?: boolean;
  /** Factor de interpolación por frame (60 fps): más bajo = más suave y con más inercia. */
  ease?: number;
  /** Multiplicador base de desplazamiento por rueda. */
  speed?: number;
  /** Cuánto acelera extra cuando el usuario gira la ruedita rápido (0..2). */
  acceleration?: number;
  /** Multiplicador máximo alcanzable en ráfagas rápidas. */
  maxMultiplier?: number;
}

function normalizeWheelDelta(event: WheelEvent, viewportHeight: number): number {
  if (event.deltaMode === 1) return event.deltaY * 16;
  if (event.deltaMode === 2) return event.deltaY * viewportHeight;
  return event.deltaY;
}

/**
 * Comprueba si el elemento debajo del cursor tiene su propio scroll vertical
 * activo para no robarle la rueda a un área anidada (ej. hilo de comentarios).
 */
function hasScrollableAncestor(
  target: EventTarget | null,
  boundary: HTMLElement,
  deltaY: number,
): boolean {
  let node = target instanceof HTMLElement ? target : null;
  while (node && node !== boundary) {
    const style = window.getComputedStyle(node);
    const canScrollY =
      (style.overflowY === "auto" || style.overflowY === "scroll") &&
      node.scrollHeight > node.clientHeight + 1;
    if (canScrollY) {
      const atTop = node.scrollTop <= 0 && deltaY < 0;
      const atBottom = node.scrollTop + node.clientHeight >= node.scrollHeight - 1 && deltaY > 0;
      if (!atTop && !atBottom) return true;
    }
    node = node.parentElement;
  }
  return false;
}

/**
 * Hook reutilizable de scroll vertical suave con inercia y aceleración según la
 * velocidad de la ruedita del mouse. Respeta `prefers-reduced-motion` y no
 * interfiere con touch, teclado ni arrastre manual de la barra de scroll.
 */
export function useSmoothWheelScroll(
  containerRef: RefObject<HTMLElement | null>,
  options: SmoothWheelScrollOptions = {},
  listenRef?: RefObject<HTMLElement | null>,
) {
  const {
    disabled = false,
    ease = 0.24,
    speed = 1.45,
    acceleration = 1.35,
    maxMultiplier = 3.6,
  } = options;

  useEffect(() => {
    const scroller = containerRef.current;
    const listener = listenRef?.current ?? scroller;
    if (!scroller || !listener || disabled) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduceMotion.matches) return;

    let rafId: number | null = null;
    let targetTop = scroller.scrollTop;
    let currentTop = scroller.scrollTop;
    let lastWheelAt = 0;
    let lastDirection = 0;
    let streak = 0;
    let lastFrameAt = 0;
    let applyingProgrammaticScroll = false;

    const clampTarget = (value: number) => {
      const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
      return Math.min(max, Math.max(0, value));
    };

    const stop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - lastFrameAt) / 1000));
      lastFrameAt = now;

      // Suavizado independiente del refresh rate (60Hz / 120Hz / 144Hz).
      const factor = 1 - Math.pow(1 - ease, dt * 60);
      const diff = targetTop - currentTop;

      if (Math.abs(diff) < 0.45) {
        currentTop = targetTop;
        applyingProgrammaticScroll = true;
        scroller.scrollTop = targetTop;
        applyingProgrammaticScroll = false;
        rafId = null;
        return;
      }

      currentTop += diff * factor;
      applyingProgrammaticScroll = true;
      scroller.scrollTop = currentTop;
      applyingProgrammaticScroll = false;
      rafId = window.requestAnimationFrame(tick);
    };

    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey || event.deltaY === 0) return;

      const max = scroller.scrollHeight - scroller.clientHeight;
      if (max <= 0) return;

      const rawDelta = normalizeWheelDelta(event, scroller.clientHeight);
      if (hasScrollableAncestor(event.target, scroller, rawDelta)) return;

      // Si el trackpad envía muchos micro-deltas suaves con deltaX, dejar nativo si es horizontal.
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;

      event.preventDefault();

      const now = performance.now();
      const direction = rawDelta > 0 ? 1 : -1;
      const gapMs = now - lastWheelAt;

      // Si el usuario gira la ruedita rápido en la misma dirección, aceleramos suavemente.
      if (direction === lastDirection && gapMs < 240) {
        streak = Math.min(6, streak + 1);
      } else {
        streak = 0;
      }
      lastWheelAt = now;
      lastDirection = direction;

      const velocityBonus = Math.min(maxMultiplier - 1, (streak / 5) * acceleration + Math.abs(rawDelta) / 280);
      const multiplier = Math.min(maxMultiplier, speed * (1 + velocityBonus));

      // Si no estaba animando, sincronizar con la posición real actual antes de sumar.
      if (rafId === null) {
        currentTop = scroller.scrollTop;
        targetTop = scroller.scrollTop;
      }

      targetTop = clampTarget(targetTop + rawDelta * multiplier);

      if (rafId === null) {
        lastFrameAt = now;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onScroll = () => {
      // Si el usuario arrastró la scrollbar o usó teclado, resincronizar el target.
      if (applyingProgrammaticScroll) return;
      currentTop = scroller.scrollTop;
      targetTop = scroller.scrollTop;
      stop();
    };

    listener.addEventListener("wheel", onWheel, { passive: false });
    scroller.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      stop();
      listener.removeEventListener("wheel", onWheel);
      scroller.removeEventListener("scroll", onScroll);
    };
  }, [acceleration, containerRef, disabled, ease, listenRef, maxMultiplier, speed]);
}
