"use client";

import { useEffect, useRef, useState } from "react";

export type VerticalScrollDirection = "up" | "down";

const SCROLL_DOWN_THRESHOLD = 12;
const SCROLL_UP_THRESHOLD = 10;
const TOP_EPSILON = 4;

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
 * rAF-throttled passive listeners; compact chrome uses hysteresis to avoid flicker.
 */
export function useScrollDirection(options?: {
  enabled?: boolean;
  mainScrollId?: string;
}) {
  const enabled = options?.enabled ?? true;
  const mainScrollId = options?.mainScrollId ?? "main-scroll-container";

  const [direction, setDirection] = useState<VerticalScrollDirection>("up");
  const [atTop, setAtTop] = useState(true);
  const [compactChrome, setCompactChrome] = useState(false);

  const metricsRef = useRef({
    lastY: 0,
    ticking: false,
    direction: "up" as VerticalScrollDirection,
    atTop: true,
    compact: false,
  });

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    const metrics = metricsRef.current;

    const publish = (
      nextDir: VerticalScrollDirection,
      nextAtTop: boolean,
      nextCompact: boolean
    ) => {
      const dirChanged = metrics.direction !== nextDir || metrics.atTop !== nextAtTop;
      const compactChanged = metrics.compact !== nextCompact;

      metrics.direction = nextDir;
      metrics.atTop = nextAtTop;
      metrics.compact = nextCompact;

      if (dirChanged) {
        setDirection(nextDir);
        setAtTop(nextAtTop);
      }
      if (compactChanged) {
        const reduced = prefersReducedMotion();
        setCompactChrome(reduced ? false : nextCompact);
      }
    };

    const readScrollTop = (el: HTMLElement) => Math.max(0, el.scrollTop);

    const onScroll = (event: Event) => {
      const scroller = event.currentTarget as HTMLElement;
      if (!scroller) return;

      if (metrics.ticking) return;
      metrics.ticking = true;

      requestAnimationFrame(() => {
        metrics.ticking = false;
        const y = readScrollTop(scroller);
        const nextAtTop = y <= TOP_EPSILON;
        const delta = y - metrics.lastY;
        let nextDir = metrics.direction;

        if (!nextAtTop) {
          if (delta >= SCROLL_DOWN_THRESHOLD) nextDir = "down";
          else if (delta <= -SCROLL_UP_THRESHOLD) nextDir = "up";
        } else {
          nextDir = "up";
        }

        let nextCompact = metrics.compact;
        if (prefersReducedMotion()) {
          nextCompact = false;
        } else if (nextAtTop) {
          nextCompact = false;
        } else if (delta >= SCROLL_DOWN_THRESHOLD) {
          nextCompact = true;
        } else if (delta <= -SCROLL_UP_THRESHOLD) {
          nextCompact = false;
        }

        metrics.lastY = y;
        publish(nextDir, nextAtTop, nextCompact);
      });
    };

    const bindTargets = () => {
      const targets = collectScrollTargets(mainScrollId);
      const primary = targets[0] ?? document.getElementById(mainScrollId);
      if (primary instanceof HTMLElement) {
        metrics.lastY = readScrollTop(primary);
        const top = metrics.lastY <= TOP_EPSILON;
        publish("up", top, false);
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
  }, [enabled, mainScrollId]);

  return { direction, atTop, compactChrome };
}