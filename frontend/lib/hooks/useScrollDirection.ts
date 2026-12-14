"use client";

import { useEffect, useRef, useState } from "react";

export type VerticalScrollDirection = "up" | "down";

const DEFAULT_THRESHOLD = 10;

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function isScrollable(el: HTMLElement): boolean {
  const oy = window.getComputedStyle(el).overflowY;
  if (oy !== "auto" && oy !== "scroll" && oy !== "overlay") return false;
  return el.scrollHeight > el.clientHeight + 1;
}

function collectScrollTargets(mainScrollId: string): HTMLElement[] {
  const main = document.getElementById(mainScrollId);
  if (!main) return [];

  const targets: HTMLElement[] = [];
  if (isScrollable(main) || main.scrollHeight > main.clientHeight + 1) {
    targets.push(main);
  }

  main.querySelectorAll<HTMLElement>("*").forEach((el) => {
    if (isScrollable(el)) targets.push(el);
  });

  return [...new Set(targets)];
}

/**
 * Tracks vertical scroll direction on real scroll surfaces inside the app shell.
 * rAF-throttled passive listeners; state updates only on direction / at-top changes.
 */
export function useScrollDirection(options?: {
  enabled?: boolean;
  threshold?: number;
  mainScrollId?: string;
}) {
  const enabled = options?.enabled ?? true;
  const threshold = options?.threshold ?? DEFAULT_THRESHOLD;
  const mainScrollId = options?.mainScrollId ?? "main-scroll-container";

  const [direction, setDirection] = useState<VerticalScrollDirection>("up");
  const [atTop, setAtTop] = useState(true);
  const [compactChrome, setCompactChrome] = useState(false);

  const metricsRef = useRef({
    lastY: 0,
    activeScroller: null as HTMLElement | null,
    ticking: false,
    direction: "up" as VerticalScrollDirection,
    atTop: true,
  });

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    const metrics = metricsRef.current;

    const applyState = (nextDir: VerticalScrollDirection, nextAtTop: boolean) => {
      if (metrics.direction === nextDir && metrics.atTop === nextAtTop) return;
      metrics.direction = nextDir;
      metrics.atTop = nextAtTop;
      setDirection(nextDir);
      setAtTop(nextAtTop);
      if (prefersReducedMotion()) {
        setCompactChrome(false);
        return;
      }
      setCompactChrome(!nextAtTop && nextDir === "down");
    };

    const readScrollTop = (el: HTMLElement) => Math.max(0, el.scrollTop);

    const onScroll = (event: Event) => {
      const scroller = event.currentTarget as HTMLElement;
      if (!scroller) return;
      metrics.activeScroller = scroller;

      if (metrics.ticking) return;
      metrics.ticking = true;

      requestAnimationFrame(() => {
        metrics.ticking = false;
        const y = readScrollTop(scroller);
        const nextAtTop = y <= 2;
        let nextDir = metrics.direction;

        const delta = y - metrics.lastY;
        if (!nextAtTop && Math.abs(delta) >= threshold) {
          nextDir = delta > 0 ? "down" : "up";
        } else if (nextAtTop) {
          nextDir = "up";
        }

        metrics.lastY = y;
        applyState(nextDir, nextAtTop);
      });
    };

    const bindTargets = () => {
      const targets = collectScrollTargets(mainScrollId);
      const primary = targets[0] ?? document.getElementById(mainScrollId);
      if (primary instanceof HTMLElement) {
        metrics.lastY = readScrollTop(primary);
        metrics.activeScroller = primary;
        applyState("up", metrics.lastY <= 2);
      }
      return targets;
    };

    let targets: HTMLElement[] = [];
    const refreshBindings = () => {
      targets.forEach((t) => t.removeEventListener("scroll", onScroll));
      targets = bindTargets();
      targets.forEach((t) => t.addEventListener("scroll", onScroll, { passive: true }));
    };

    const bootstrapTimer = window.setTimeout(refreshBindings, 0);
    const settleTimer = window.setTimeout(refreshBindings, 350);

    const onResize = () => refreshBindings();
    const onRebind = () => refreshBindings();
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("companion-mobile-scroll-rebind", onRebind);

    return () => {
      window.clearTimeout(bootstrapTimer);
      window.clearTimeout(settleTimer);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("companion-mobile-scroll-rebind", onRebind);
      targets.forEach((t) => t.removeEventListener("scroll", onScroll));
    };
  }, [enabled, threshold, mainScrollId]);

  return { direction, atTop, compactChrome };
}