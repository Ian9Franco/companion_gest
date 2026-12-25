"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";

const STORAGE_KEY = "companion-liquid-glass-theme";
const CHANGE_EVENT = "companion:liquid-glass-change";

function readStoredGlass(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "on";
  } catch {
    return false;
  }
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
  try {
    if (enabled) {
      window.localStorage.setItem(STORAGE_KEY, "on");
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    /* ignore storage failures */
  }
  applyLiquidGlassAttribute(enabled);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) cb();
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
