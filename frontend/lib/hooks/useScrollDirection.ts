"use client";

import { useEffect, useState } from "react";

export type VerticalScrollDirection = "up" | "down";
const initialChrome = { direction: "up" as VerticalScrollDirection, atTop: true, compactChrome: false };

function nearestScrollSurface(target: EventTarget | null, main: HTMLElement) {
  let node = target instanceof HTMLElement ? target : target instanceof Element ? target.parentElement : null;
  while (node && node !== main) {
    const overflow = getComputedStyle(node).overflowY;
    if ((overflow === "auto" || overflow === "scroll") && node.scrollHeight > node.clientHeight + 1) return node;
    node = node.parentElement;
  }
  return main;
}

/** Listen in capture phase so views mounted later participate without scanning their DOM. */
export function useScrollDirection(options?: { enabled?: boolean; mainScrollId?: string }) {
  const enabled = options?.enabled ?? true;
  const mainScrollId = options?.mainScrollId ?? "main-scroll-container";
  const [chrome, setChrome] = useState(initialChrome);

  useEffect(() => {
    const main = document.getElementById(mainScrollId);
    if (!enabled || !main) return;
    const mobile = window.matchMedia("(max-width: 1023px)");
    let surface: HTMLElement | null = null;
    let lastY = 0;
    let mainY = main.scrollTop;
    const nestedOffsets = new WeakMap<HTMLElement, number>();
    let lastIntent = -Infinity;
    let chromeChangedAt = -Infinity;
    let compact = false;
    let frame = 0;
    let touchY: number | undefined;

    const recordIntent = (event: Event) => {
      if (!mobile.matches) return;
      if (event instanceof KeyboardEvent && !["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(event.key)) return;
      if (event instanceof KeyboardEvent && event.target instanceof Element &&
        event.target.closest("input, textarea, select, [contenteditable], button")) return;
      const nextSurface = nearestScrollSurface(event.target, main);
      if (nextSurface !== surface || performance.now() - lastIntent > 800) {
        lastY = nextSurface === main ? mainY : nestedOffsets.get(nextSurface) ?? 0;
      }
      surface = nextSurface;
      lastIntent = performance.now();
      const y = typeof TouchEvent !== "undefined" && event instanceof TouchEvent
        ? event.touches[0]?.clientY : undefined;
      const movingUp = (event instanceof WheelEvent && event.deltaY < 0)
        || (event instanceof KeyboardEvent && ["ArrowUp", "PageUp", "Home"].includes(event.key))
        || (event.type === "touchmove" && y !== undefined && touchY !== undefined && y - touchY > 8);
      if (event.type === "touchstart" || event.type === "touchmove") touchY = y;
      if (compact && movingUp && nextSurface.scrollTop <= 4) {
        compact = false;
        chromeChangedAt = lastIntent;
        setChrome(initialChrome);
      }
    };

    const onScroll = (event: Event) => {
      const target = event.target;
      const now = performance.now();
      if (!mobile.matches || !(target instanceof HTMLElement)) return;
      if (target !== main) nestedOffsets.set(target, Math.max(0, target.scrollTop));
      if (target !== main && now - lastIntent > 1000) return;
      if (target !== surface) {
        // When a nested scroller reaches an edge, the remaining scroll may chain to main.
        if (target !== main) return;
        surface = target;
        lastY = mainY;
      }
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (target !== surface) return;
        const y = Math.max(0, target.scrollTop);
        if (target === main) mainY = y;
        const delta = y - lastY;
        if (Math.abs(delta) < 10 && y > 4) return;
        lastY = y;
        const atTop = y <= 4;
        const direction = delta < 0 || atTop ? "up" : "down";
        const compactChrome = direction === "down";
        // Collapsing the header can clamp scrollTop at the bottom without a new gesture.
        if (compactChrome !== compact) {
          if (now - chromeChangedAt < 350 && lastIntent <= chromeChangedAt) return;
          compact = compactChrome;
          chromeChangedAt = now;
        }
        setChrome((previous) => previous.direction === direction && previous.atTop === atTop
          ? previous : { direction, atTop, compactChrome });
      });
    };

    const reset = () => {
      window.cancelAnimationFrame(frame);
      frame = 0;
      surface = null;
      mainY = main.scrollTop;
      lastIntent = -Infinity;
      chromeChangedAt = -Infinity;
      compact = false;
      setChrome(initialChrome);
    };
    const inputs = ["wheel", "touchstart", "touchmove", "pointerdown", "keydown"];
    for (const input of inputs) main.addEventListener(input, recordIntent, { passive: true, capture: true });
    main.addEventListener("scroll", onScroll, { passive: true, capture: true });
    mobile.addEventListener("change", reset);
    window.addEventListener("companion-mobile-scroll-rebind", reset);

    return () => {
      for (const input of inputs) main.removeEventListener(input, recordIntent, true);
      main.removeEventListener("scroll", onScroll, true);
      mobile.removeEventListener("change", reset);
      window.removeEventListener("companion-mobile-scroll-rebind", reset);
      window.cancelAnimationFrame(frame);
    };
  }, [enabled, mainScrollId]);

  return chrome;
}
