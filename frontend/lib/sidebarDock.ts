"use client";

import { useCallback, useEffect, useState } from "react";

export type SidebarSide = "left" | "right";

const STORAGE_KEY = "companion_sidebar_side";
const EVENT_NAME = "companion:sidebar-side";

export function readSidebarSide(): SidebarSide {
  if (typeof window === "undefined") return "left";
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw === "right" ? "right" : "left";
  } catch {
    return "left";
  }
}

export function writeSidebarSide(next: SidebarSide): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Ignore storage issues
  }
  window.dispatchEvent(new CustomEvent<SidebarSide>(EVENT_NAME, { detail: next }));
}

export function useSidebarSide(): [SidebarSide, (next: SidebarSide) => void] {
  const [side, setSide] = useState<SidebarSide>("left");

  useEffect(() => {
    const init = window.setTimeout(() => setSide(readSidebarSide()), 0);
    const onSync = (e: Event) => {
      const detail = (e as CustomEvent<SidebarSide>).detail;
      if (detail === "left" || detail === "right") {
        setSide(detail);
      } else {
        setSide(readSidebarSide());
      }
    };
    window.addEventListener(EVENT_NAME, onSync);
    return () => {
      window.clearTimeout(init);
      window.removeEventListener(EVENT_NAME, onSync);
    };
  }, []);

  const update = useCallback((next: SidebarSide) => {
    setSide(next);
    writeSidebarSide(next);
  }, []);

  return [side, update];
}
