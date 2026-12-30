"use client";

import { useCallback, useEffect, useState, type RefObject } from "react";

const VIEWPORT_PAD = 12;
const GAP_BELOW_ANCHOR = 10;
const MAX_POPOVER_W = 384;

export type IslandPopoverLayout = {
  top: number;
  left: number;
  width: number;
};

export function useIslandPopoverLayout(
  anchorRef: RefObject<HTMLElement | null>,
  active: boolean,
): IslandPopoverLayout | null {
  const [layout, setLayout] = useState<IslandPopoverLayout | null>(null);

  const measure = useCallback(() => {
    const el = anchorRef.current;
    if (!el || typeof window === "undefined") return;
    const rect = el.getBoundingClientRect();
    const width = Math.min(MAX_POPOVER_W, window.innerWidth - VIEWPORT_PAD * 2);
    let left = rect.left + rect.width / 2 - width / 2;
    left = Math.max(VIEWPORT_PAD, Math.min(left, window.innerWidth - VIEWPORT_PAD - width));
    setLayout({
      top: rect.bottom + GAP_BELOW_ANCHOR,
      left,
      width,
    });
  }, [anchorRef]);

  useEffect(() => {
    if (!active) {
      const t = window.setTimeout(() => setLayout(null), 0);
      return () => window.clearTimeout(t);
    }
    const init = window.setTimeout(() => measure(), 0);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.clearTimeout(init);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [active, measure]);

  return active ? layout : null;
}