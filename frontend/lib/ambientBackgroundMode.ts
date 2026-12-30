"use client";

import { useCallback, useSyncExternalStore } from "react";

export type AmbientBackgroundMode = "ferrofluid" | "ascii-liquid";

const STORAGE_KEY = "companion-ambient-bg-mode";
const CHANGE_EVENT = "companion:ambient-bg-change";

let memoryState: AmbientBackgroundMode | null = null;

function normalizeMode(raw: string | null): AmbientBackgroundMode {
  return raw === "ascii-liquid" ? "ascii-liquid" : "ferrofluid";
}

function readStoredMode(): AmbientBackgroundMode {
  if (typeof window === "undefined") return "ferrofluid";
  if (memoryState !== null) return memoryState;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    memoryState = normalizeMode(raw);
    return memoryState;
  } catch {
    return "ferrofluid";
  }
}

export function setAmbientBackgroundMode(mode: AmbientBackgroundMode): void {
  if (typeof window === "undefined") return;
  memoryState = mode;
  try {
    window.localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    /* ignore storage failures */
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      memoryState = normalizeMode(e.newValue);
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
 * Alterna el fondo animado global del dashboard entre el Ferrofluid por defecto
 * y el escenario ASCII Liquid (estanque vivo o fondo propio cacheado del login).
 */
export function useAmbientBackgroundMode() {
  const mode = useSyncExternalStore(
    subscribe,
    readStoredMode,
    () => "ferrofluid" as AmbientBackgroundMode,
  );

  const setMode = useCallback((next: AmbientBackgroundMode) => {
    setAmbientBackgroundMode(next);
  }, []);

  const toggle = useCallback(() => {
    setAmbientBackgroundMode(
      readStoredMode() === "ascii-liquid" ? "ferrofluid" : "ascii-liquid",
    );
  }, []);

  return {
    mode,
    isAsciiLiquid: mode === "ascii-liquid",
    toggle,
    setMode,
  };
}
