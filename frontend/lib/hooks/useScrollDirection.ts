"use client";

import { useEffect } from "react";

const SCROLL_DOWN_THRESHOLD = 18;
const SCROLL_UP_THRESHOLD = 14;
const TOP_EPSILON = 6;
const BOTTOM_EPSILON = 6;

function applyChromeAttributes(navCompact: boolean, islandCompact: boolean) {
  const root = document.documentElement;
  const navValue = navCompact ? "1" : "0";
  const islandValue = islandCompact ? "1" : "0";
  if (root.dataset.mobileNavCompact !== navValue) {
    root.dataset.mobileNavCompact = navValue;
  }
  if (root.dataset.mobileIslandCompact !== islandValue) {
    root.dataset.mobileIslandCompact = islandValue;
  }
  // La Dynamic Island permanece visible. El atributo viejo solo la ocultaba.
  if (root.dataset.mobileHeaderHidden) {
    delete root.dataset.mobileHeaderHidden;
  }
}

function clearChromeAttributes() {
  const root = document.documentElement;
  delete root.dataset.mobileNavCompact;
  delete root.dataset.mobileIslandCompact;
  delete root.dataset.mobileHeaderHidden;
}

/**
 * Updates mobile nav/header chrome via html data attributes only — no React state,
 * so the scroll container subtree never re-renders during scroll.
 * Tracks cumulative scroll distance so slow thumb drags and fast flicks both feel smooth.
 */
export function useMobileScrollChromeSync(options?: {
  enabled?: boolean;
  mainScrollId?: string;
}) {
  const enabled = options?.enabled ?? true;
  const mainScrollId = options?.mainScrollId ?? "main-scroll-container";

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    const mobileQuery = window.matchMedia("(max-width: 1023px)");

    const attach = () => {
      const main = document.getElementById(mainScrollId);
      const captureRoot = document.getElementById("app-scroll-capture-root") ?? main;
      if (!main || !captureRoot || !mobileQuery.matches) {
        clearChromeAttributes();
        return null;
      }

      const lastYByTarget = new WeakMap<HTMLElement, number>();
      const anchorYByTarget = new WeakMap<HTMLElement, number>();
      let navCompact = false;
      let islandCompact = false;
      let pendingTarget: HTMLElement | null = null;
      let frame = 0;

      const isTrackedScroller = (el: EventTarget | null): el is HTMLElement => {
        if (!(el instanceof HTMLElement)) return false;
        return el === main || el.dataset.mobileChromeScroller === "true";
      };

      const syncFromScroller = (scroller: HTMLElement, force = false) => {
        const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
        if (maxScroll <= TOP_EPSILON && !force) return;

        const y = Math.max(0, Math.min(maxScroll, scroller.scrollTop));
        const prevY = lastYByTarget.get(scroller) ?? y;
        let anchorY = anchorYByTarget.get(scroller) ?? y;
        const step = y - prevY;
        lastYByTarget.set(scroller, y);

        // Reset direction anchor whenever scroll direction reverses
        if ((step > 0 && y < anchorY) || (step < 0 && y > anchorY)) {
          anchorY = prevY;
          anchorYByTarget.set(scroller, anchorY);
        }

        const atTop = y <= TOP_EPSILON;
        const atBottom = maxScroll > 0 && y >= maxScroll - BOTTOM_EPSILON;
        const travel = y - anchorY;

        let nextNav = navCompact;
        let nextIsland = islandCompact;
        if (atTop) {
          nextNav = false;
          nextIsland = false;
        } else if (travel >= SCROLL_DOWN_THRESHOLD) {
          // Navbar se comprime al bajar. La isla conserva su forma.
          nextNav = true;
          nextIsland = false;
        } else if (travel <= -SCROLL_UP_THRESHOLD && !atBottom) {
          // Al subir, la navbar vuelve y la isla se comprime un poco.
          nextNav = false;
          nextIsland = true;
        } else if (!force) {
          return;
        }

        anchorYByTarget.set(scroller, y);
        if (nextNav === navCompact && nextIsland === islandCompact && !force) return;
        navCompact = nextNav;
        islandCompact = nextIsland;
        applyChromeAttributes(navCompact, islandCompact);
      };

      const onScrollCapture = (event: Event) => {
        if (!isTrackedScroller(event.target)) return;
        pendingTarget = event.target;
        if (frame) return;
        frame = requestAnimationFrame(() => {
          frame = 0;
          if (pendingTarget) {
            syncFromScroller(pendingTarget);
            pendingTarget = null;
          }
        });
      };

      const reset = () => {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        pendingTarget = null;
        navCompact = false;
        islandCompact = false;
        lastYByTarget.set(main, main.scrollTop);
        anchorYByTarget.set(main, main.scrollTop);
        applyChromeAttributes(false, false);
      };

      reset();
      captureRoot.addEventListener("scroll", onScrollCapture, { passive: true, capture: true });

      return { captureRoot, onScrollCapture, reset };
    };

    let binding = attach();

    const onViewportChange = () => {
      binding?.captureRoot.removeEventListener("scroll", binding.onScrollCapture, { capture: true });
      binding?.reset();
      binding = attach();
    };

    const onRebind = () => onViewportChange();

    mobileQuery.addEventListener("change", onViewportChange);
    window.addEventListener("companion-mobile-scroll-rebind", onRebind);
    const settleTimer = window.setTimeout(onRebind, 400);

    return () => {
      window.clearTimeout(settleTimer);
      mobileQuery.removeEventListener("change", onViewportChange);
      window.removeEventListener("companion-mobile-scroll-rebind", onRebind);
      binding?.captureRoot.removeEventListener("scroll", binding.onScrollCapture, { capture: true });
      binding?.reset();
      clearChromeAttributes();
    };
  }, [enabled, mainScrollId]);
}