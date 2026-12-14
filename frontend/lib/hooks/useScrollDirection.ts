"use client";

import { useEffect } from "react";

const SCROLL_DOWN_THRESHOLD = 12;
const SCROLL_UP_THRESHOLD = 10;
const TOP_EPSILON = 4;

function applyChromeAttributes(compact: boolean) {
  const root = document.documentElement;
  const value = compact ? "1" : "0";
  if (root.dataset.mobileNavCompact !== value) {
    root.dataset.mobileNavCompact = value;
  }
  if (root.dataset.mobileHeaderHidden !== value) {
    root.dataset.mobileHeaderHidden = value;
  }
}

function clearChromeAttributes() {
  const root = document.documentElement;
  delete root.dataset.mobileNavCompact;
  delete root.dataset.mobileHeaderHidden;
}

/**
 * Updates mobile nav/header chrome via html data attributes only — no React state,
 * so the scroll container subtree never re-renders during scroll.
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
      if (!main || !mobileQuery.matches) {
        clearChromeAttributes();
        return null;
      }

      let lastY = main.scrollTop;
      let compact = false;
      let frame = 0;

      const syncFromScrollTop = (y: number, force = false) => {
        const atTop = y <= TOP_EPSILON;
        const delta = y - lastY;
        lastY = y;

        let nextCompact = compact;
        if (atTop) {
          nextCompact = false;
        } else if (delta >= SCROLL_DOWN_THRESHOLD) {
          nextCompact = true;
        } else if (delta <= -SCROLL_UP_THRESHOLD) {
          nextCompact = false;
        } else if (!force) {
          return;
        }

        if (nextCompact === compact && !force) return;
        compact = nextCompact;
        applyChromeAttributes(compact);
      };

      const onScroll = () => {
        if (frame) return;
        frame = requestAnimationFrame(() => {
          frame = 0;
          syncFromScrollTop(Math.max(0, main.scrollTop));
        });
      };

      const reset = () => {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        compact = false;
        lastY = main.scrollTop;
        applyChromeAttributes(false);
      };

      reset();
      main.addEventListener("scroll", onScroll, { passive: true });

      return { main, onScroll, reset };
    };

    let binding = attach();

    const onViewportChange = () => {
      binding?.main.removeEventListener("scroll", binding.onScroll);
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
      binding?.main.removeEventListener("scroll", binding.onScroll);
      binding?.reset();
      clearChromeAttributes();
    };
  }, [enabled, mainScrollId]);
}