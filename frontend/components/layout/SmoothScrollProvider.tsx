"use client";

import React, { useEffect } from "react";
import { ReactLenis } from "lenis/react";
import "lenis/dist/lenis.css";
import { attachNestedSmoothScroll } from "@/lib/smoothNestedScroll";

const LENIS_OPTIONS = {
  lerp: 0.11,
  smoothWheel: true,
  allowNestedScroll: true,
  autoRaf: true,
} as const;

/**
 * Proveedor global de Smooth Scroll (Lenis):
 * - Suaviza el scroll de `window` con `<ReactLenis root>`.
 * - Suaviza automáticamente cualquier contenedor interno con scroll
 *   (`#main-scroll-container`, drawers, modales, columnas Kanban, listas, etc.).
 */
export function SmoothScrollProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => attachNestedSmoothScroll(), []);

  return (
    <ReactLenis root options={LENIS_OPTIONS}>
      {children}
    </ReactLenis>
  );
}
