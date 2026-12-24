"use client";

import { useEffect, useRef } from "react";

export function isEditableElementFocused(): boolean {
  if (typeof document === "undefined") return false;
  const el = document.activeElement;
  if (!el || !(el instanceof HTMLElement)) return false;
  const tag = el.tagName.toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") return true;
  if (el.isContentEditable) return true;
  return Boolean(el.closest('[contenteditable="true"]'));
}

export function isAnyModalOpen(): boolean {
  if (typeof document === "undefined") return false;
  const dialogs = document.querySelectorAll('[role="dialog"], [aria-modal="true"]');
  for (const d of dialogs) {
    if (d instanceof HTMLElement && d.getAttribute("aria-hidden") !== "true") {
      return true;
    }
  }
  return false;
}

export interface UseIdleOptions {
  /** Tiempo de inactividad en milisegundos antes de disparar `onIdle`. */
  timeoutMs: number;
  /** Cuando es `true`, no corre el timer (ej. showcase abierto, dirty, reduced motion). */
  disabled?: boolean;
  /** Callback opcional que además valida en el instante de disparo si se puede activar. */
  canTrigger?: () => boolean;
  onIdle: () => void;
}

/**
 * Hook liviano de inactividad con limpieza estricta de timers y listeners.
 * Pausa si la pestaña no está visible.
 */
export function useIdle({ timeoutMs, disabled = false, canTrigger, onIdle }: UseIdleOptions) {
  const onIdleRef = useRef(onIdle);
  const canTriggerRef = useRef(canTrigger);

  useEffect(() => {
    onIdleRef.current = onIdle;
    canTriggerRef.current = canTrigger;
  }, [onIdle, canTrigger]);

  useEffect(() => {
    if (disabled || !Number.isFinite(timeoutMs) || timeoutMs <= 0) return;

    let timer: number | null = null;
    let lastMoveReset = 0;

    const clear = () => {
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
    };

    const schedule = () => {
      clear();
      if (document.hidden) return;
      timer = window.setTimeout(() => {
        timer = null;
        if (document.hidden) return;
        if (isEditableElementFocused() || isAnyModalOpen()) {
          schedule();
          return;
        }
        if (canTriggerRef.current && !canTriggerRef.current()) {
          schedule();
          return;
        }
        onIdleRef.current();
      }, timeoutMs);
    };

    const onActivity = () => schedule();
    const onPointerMove = () => {
      const now = Date.now();
      if (now - lastMoveReset < 400) return;
      lastMoveReset = now;
      schedule();
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        clear();
      } else {
        schedule();
      }
    };

    const events: Array<keyof WindowEventMap> = [
      "pointerdown",
      "keydown",
      "wheel",
      "touchstart",
      "scroll",
    ];

    events.forEach((ev) => window.addEventListener(ev, onActivity, { passive: true }));
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);

    schedule();

    return () => {
      clear();
      events.forEach((ev) => window.removeEventListener(ev, onActivity));
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [timeoutMs, disabled]);
}
