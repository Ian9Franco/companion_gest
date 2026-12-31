"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

const activeDrawers = new Map<string, number>();
const listeners = new Set<() => void>();
let cachedMax = 0;

function emit() {
  let max = 0;
  for (const w of activeDrawers.values()) {
    if (w > max) max = w;
  }
  if (max === cachedMax) return;
  cachedMax = max;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): number {
  return cachedMax;
}

function getServerSnapshot(): number {
  return 0;
}

const TAILWIND_MAX_W_PX: Record<string, number> = {
  sm: 384,
  md: 448,
  lg: 512,
  xl: 576,
  "2xl": 672,
};

/**
 * Estima el ancho real en píxeles de un `FluidDrawer` a partir de su
 * `maxWidthClassName` (ej. `sm:max-w-md`, `sm:max-w-[42rem]`, `sm:max-w-[44rem]`).
 */
export function parseDrawerWidthPx(maxWidthClassName?: string): number {
  if (!maxWidthClassName) return 480;
  const remMatch = maxWidthClassName.match(/max-w-\[(\d+(?:\.\d+)?)rem\]/);
  if (remMatch?.[1]) return Math.round(parseFloat(remMatch[1]) * 16);
  const pxMatch = maxWidthClassName.match(/max-w-\[(\d+(?:\.\d+)?)px\]/);
  if (pxMatch?.[1]) return Math.round(parseFloat(pxMatch[1]));
  const tokenMatch = maxWidthClassName.match(/max-w-(sm|md|lg|xl|2xl)\b/);
  if (tokenMatch?.[1]) return TAILWIND_MAX_W_PX[tokenMatch[1]] ?? 480;
  return 480;
}

export function registerPushDrawer(id: string, widthPx: number) {
  if (widthPx <= 0) {
    activeDrawers.delete(id);
  } else {
    activeDrawers.set(id, widthPx);
  }
  emit();
}

export function unregisterPushDrawer(id: string) {
  if (!activeDrawers.has(id)) return;
  activeDrawers.delete(id);
  emit();
}

/**
 * Hook para que el shell principal empuje y colapse su contenido al abrir
 * drawers laterales (Drive, Centro IA, Historial, Notificaciones) en desktop.
 * Mantiene siempre al menos ~420px legibles para el contenido detrás.
 */
export function useDrawerPushOffset(): number {
  const rawMax = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [viewportWidth, setViewportWidth] = useState(0);

  useEffect(() => {
    const sync = () => setViewportWidth(window.innerWidth);
    sync();
    window.addEventListener("resize", sync, { passive: true });
    return () => window.removeEventListener("resize", sync);
  }, []);

  if (rawMax <= 0 || viewportWidth < 1024) return 0;
  // Respeta un mínimo legible detrás del drawer; el resto se superpone suavemente.
  const minContentWidth = 420;
  const gap = 12;
  const desired = rawMax + gap;
  return Math.max(0, Math.min(desired, viewportWidth - minContentWidth));
}
