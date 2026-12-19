"use client";

import { useEffect, useRef } from "react";

const FOCUSABLE_SELECTOR = [
  'a[href]:not([tabindex="-1"])',
  'button:not([disabled]):not([tabindex="-1"])',
  'input:not([disabled]):not([tabindex="-1"])',
  'select:not([disabled]):not([tabindex="-1"])',
  'textarea:not([disabled]):not([tabindex="-1"])',
  '[tabindex]:not([tabindex="-1"])',
].join(",");

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.offsetParent !== null || el === document.activeElement,
  );
}

/**
 * Gestiona foco inicial, focus trap (cuando `trapFocus` es true) y devolución
 * del foco al trigger previo al cerrar un panel expandido de la Dynamic Island.
 */
export function useIslandFocusTrap(params: {
  containerRef: React.RefObject<HTMLElement | null>;
  isExpanded: boolean;
  expandedMode: string | null;
  trapFocus: boolean;
  restoreFocus: boolean;
}) {
  const { containerRef, isExpanded, expandedMode, trapFocus, restoreFocus } = params;
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const wasExpandedRef = useRef(false);

  useEffect(() => {
    const container = containerRef.current;

    if (isExpanded && !wasExpandedRef.current) {
      wasExpandedRef.current = true;
      if (restoreFocus && document.activeElement instanceof HTMLElement) {
        previousFocusRef.current = document.activeElement;
      } else {
        previousFocusRef.current = null;
      }
    } else if (!isExpanded && wasExpandedRef.current) {
      wasExpandedRef.current = false;
      const toRestore = previousFocusRef.current;
      previousFocusRef.current = null;
      if (toRestore && toRestore.isConnected) {
        window.requestAnimationFrame(() => {
          toRestore.focus({ preventScroll: true });
        });
      }
    }

    if (!isExpanded || !container || !trapFocus) return;

    const focusTimer = window.setTimeout(() => {
      const panel = container.querySelector<HTMLElement>("[data-dynamic-island-panel]");
      if (!panel) return;
      if (panel.contains(document.activeElement)) return;
      const focusables = getFocusableElements(panel);
      focusables[0]?.focus({ preventScroll: true });
    }, 30);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const panel = container.querySelector<HTMLElement>("[data-dynamic-island-panel]");
      if (!panel) return;
      const focusables = getFocusableElements(panel);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;

      if (e.shiftKey) {
        if (!panel.contains(active) || active === first) {
          e.preventDefault();
          last?.focus();
        }
      } else if (!panel.contains(active) || active === last) {
        e.preventDefault();
        first?.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [containerRef, isExpanded, expandedMode, trapFocus, restoreFocus]);
}
