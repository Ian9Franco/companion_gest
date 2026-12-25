"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";

const STORAGE_KEY = "companion-liquid-glass-theme";
const CHANGE_EVENT = "companion:liquid-glass-change";

let memoryState: boolean | null = null;

function readStoredGlass(): boolean {
  if (typeof window === "undefined") return false;
  if (memoryState !== null) return memoryState;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === "on") {
      memoryState = true;
      return true;
    }
    if (raw === "off") {
      memoryState = false;
      return false;
    }
  } catch {
    /* ignore storage failures */
  }
  const fromDom =
    typeof document !== "undefined" &&
    document.documentElement.getAttribute("data-glass-theme") === "on";
  memoryState = fromDom;
  return fromDom;
}

export function applyLiquidGlassAttribute(enabled: boolean): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (enabled) {
    root.setAttribute("data-glass-theme", "on");
  } else {
    root.removeAttribute("data-glass-theme");
  }
}

export function setLiquidGlassTheme(enabled: boolean): void {
  if (typeof window === "undefined") return;
  memoryState = enabled;
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? "on" : "off");
  } catch {
    /* ignore storage failures */
  }
  applyLiquidGlassAttribute(enabled);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      memoryState = e.newValue === "on";
      cb();
    }
  };
  window.addEventListener(CHANGE_EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * Hook reactivo para el theme alternativo "Liquid Glass" (transparente / translúcido).
 * Funciona tanto en modo claro (Mañana / Tarde) como en modo oscuro (Noche).
 */
export function useLiquidGlassTheme() {
  const enabled = useSyncExternalStore(subscribe, readStoredGlass, () => false);

  useEffect(() => {
    applyLiquidGlassAttribute(enabled);
  }, [enabled]);

  const toggle = useCallback(() => {
    setLiquidGlassTheme(!readStoredGlass());
  }, []);

  const setEnabled = useCallback((next: boolean) => {
    setLiquidGlassTheme(next);
  }, []);

  return { enabled, toggle, setEnabled };
}
