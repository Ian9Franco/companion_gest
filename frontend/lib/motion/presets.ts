"use client";

import { useMemo } from "react";
import { useReducedMotion } from "framer-motion";
import { useLiquidGlassTheme } from "@/lib/liquidGlassTheme";

/**
 * Presets centralizados de física y curvas para Framer Motion.
 * Mantienen consistencia táctil y orgánica en toda la aplicación.
 */

export type MotionSurfaceMode = "squishy" | "liquid" | "reduced";

export interface SurfaceMotionProfile {
  mode: MotionSurfaceMode;
  isReduced: boolean;
  isLiquid: boolean;
  spring: { type: "spring"; stiffness: number; damping: number; mass: number } | { duration: number };
  layout: { type: "spring"; stiffness: number; damping: number; mass: number } | { duration: number };
  collapse: { type: "spring"; stiffness: number; damping: number; mass: number } | { duration: number };
  panel: { type: "spring"; stiffness: number; damping: number; mass: number } | { duration: number };
  press: { type: "spring"; stiffness: number; damping: number; mass: number } | { duration: number };
  chevron: { type: "spring"; stiffness: number; damping: number; mass: number } | { duration: number };
  /** Hover y press del perfil (sin escalas cuando `reducedMotion` está activo). */
  whileHover: { scale?: number };
  whileTap: { scale?: number; scaleX?: number; scaleY?: number };
  /** Blur del backdrop animado (solo en superficies principales en modo `liquid`). */
  liquidBlurKeyframes: readonly [number, number, number] | null;
  /** Stagger de labels en sidebar (segundos). */
  labelStagger: number;
}

export const SQUISHY_SPRING = {
  type: "spring" as const,
  stiffness: 520,
  damping: 32,
  mass: 0.9,
};

export const LIQUID_SPRING = {
  type: "spring" as const,
  stiffness: 260,
  damping: 26,
  mass: 1.1,
};

export const REDUCED_FADE = {
  duration: 0.12,
};

export const MOTION_PROFILES = {
  squishy: {
    mode: "squishy" as const,
    isReduced: false,
    isLiquid: false,
    spring: SQUISHY_SPRING,
    layout: SQUISHY_SPRING,
    collapse: SQUISHY_SPRING,
    panel: { type: "spring" as const, stiffness: 460, damping: 32, mass: 0.92 },
    press: { type: "spring" as const, stiffness: 580, damping: 30, mass: 0.8 },
    chevron: SQUISHY_SPRING,
    whileHover: { scale: 1.018 },
    whileTap: { scaleX: 1.024, scaleY: 0.97 },
    liquidBlurKeyframes: null,
    labelStagger: 0.024,
  } satisfies SurfaceMotionProfile,
  liquid: {
    mode: "liquid" as const,
    isReduced: false,
    isLiquid: true,
    spring: LIQUID_SPRING,
    layout: LIQUID_SPRING,
    collapse: LIQUID_SPRING,
    panel: { type: "spring" as const, stiffness: 230, damping: 25, mass: 1.15 },
    press: { type: "spring" as const, stiffness: 320, damping: 26, mass: 1.0 },
    chevron: LIQUID_SPRING,
    whileHover: { scale: 1.012 },
    whileTap: { scale: 0.975 },
    liquidBlurKeyframes: [18, 24, 18] as const,
    labelStagger: 0.028,
  } satisfies SurfaceMotionProfile,
  reduced: {
    mode: "reduced" as const,
    isReduced: true,
    isLiquid: false,
    spring: REDUCED_FADE,
    layout: REDUCED_FADE,
    collapse: REDUCED_FADE,
    panel: REDUCED_FADE,
    press: REDUCED_FADE,
    chevron: REDUCED_FADE,
    whileHover: {},
    whileTap: {},
    liquidBlurKeyframes: null,
    labelStagger: 0,
  } satisfies SurfaceMotionProfile,
} as const;

export function resolveSurfaceMotionProfile(params: {
  liquidGlass: boolean;
  reducedMotion?: boolean | null;
}): SurfaceMotionProfile {
  if (params.reducedMotion) return MOTION_PROFILES.reduced;
  return params.liquidGlass ? MOTION_PROFILES.liquid : MOTION_PROFILES.squishy;
}

/**
 * Hook reactivo que elige el perfil de movimiento según el tema actual:
 * - `prefers-reduced-motion` → fade de 120 ms sin escalas ni resortes.
 * - Liquid Glass activado → perfil `liquid` más blando.
 * - Superficie sólida → perfil `squishy` con ligero overshoot y squash & stretch sutil.
 */
export function useSurfaceMotion(): SurfaceMotionProfile {
  const { enabled: liquidGlass } = useLiquidGlassTheme();
  const reducedMotion = useReducedMotion();
  return useMemo(
    () => resolveSurfaceMotionProfile({ liquidGlass, reducedMotion }),
    [liquidGlass, reducedMotion],
  );
}

/**
 * Spring maestro compartido para superficies flotantes principales:
 * Dynamic Island, Sidebar, drawers laterales (Nueva tarea, Historial, Notificaciones, Drive).
 * Casi crítico y orgánico, sin rebote rígido.
 */
export const FLUID_SHELL_SPRING = {
  type: "spring" as const,
  stiffness: 210,
  damping: 31,
  mass: 1.08,
};

/** Helper consistente para respetar `prefers-reduced-motion` en cualquier superficie fluida. */
export function getFluidShellTransition(reducedMotion: boolean | null | undefined) {
  return reducedMotion ? { duration: 0 } : FLUID_SHELL_SPRING;
}

export const MOTION_SPRINGS = {
  /** Tacto ágil para pills, tabs, checkboxes y badges */
  snappy: { type: "spring" as const, stiffness: 420, damping: 32, mass: 0.8 },
  /** Suave y orgánico para tarjetas Bento, paneles y transiciones de layout */
  gentle: { type: "spring" as const, stiffness: 290, damping: 33, mass: 1 },
  /** Alias compartido del spring fluido principal (Dynamic Island, Sidebar, FluidDrawer). */
  fluidShell: FLUID_SHELL_SPRING,
  /** Dynamic Island: morph portfolio (SmoothUI-like), mismo spring maestro. */
  islandShell: FLUID_SHELL_SPRING,
  /** Pulso breve al aparecer actividad (sync, notificación) */
  islandPulse: { type: "spring" as const, stiffness: 320, damping: 28, mass: 0.85 },
  /** Press de la píldora completa */
  islandPress: { type: "spring" as const, stiffness: 520, damping: 38, mass: 0.75 },
  /** Snap al soltar drag vertical */
  islandDragSnap: { type: "spring" as const, stiffness: 400, damping: 34, mass: 0.9 },
  /** Fusión split → expandido (ligero squish al unir satélite Spotify). */
  islandSquish: { type: "spring" as const, stiffness: 480, damping: 26, mass: 0.82 },
  /** Rebote sutil para feedback positivo (completar tarea, soltar cápsula) */
  tactile: { type: "spring" as const, stiffness: 360, damping: 22, mass: 0.9 },
};

export const MOTION_EASING = {
  /** Curva editorial sedosa para entradas de contenido */
  editorial: [0.22, 1, 0.36, 1] as const,
};

/** Transición global para cada cambio de ruta dentro del AppShell */
export const PAGE_TRANSITION_VARIANTS = {
  hidden: { opacity: 0, y: 6 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.14,
      ease: MOTION_EASING.editorial,
    },
  },
};

export const BENTO_CONTAINER_VARIANTS = {
  hidden: { opacity: 0.6 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.045,
      delayChildren: 0.03,
    },
  },
};

export const BENTO_ITEM_VARIANTS = {
  hidden: { opacity: 0, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.48,
      ease: MOTION_EASING.editorial,
    },
  },
};

/** Página: las secciones directas entran una detrás de otra. */
export const PAGE_STACK_VARIANTS = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.018,
      delayChildren: 0,
    },
  },
};

/** Entrada escalonada rápida para listas y columnas (ideal para 10–50+ ítems) */
export const LIST_CONTAINER_VARIANTS = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.012,
      delayChildren: 0,
    },
  },
};

export const LIST_ITEM_VARIANTS = {
  hidden: { opacity: 0.72, y: 3 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.23,
      ease: MOTION_EASING.editorial,
    },
  },
};

/** Popovers, selectores de emoji/GIF y menús flotantes */
export const POPOVER_VARIANTS = {
  hidden: { opacity: 0, y: 4, scale: 0.985 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: MOTION_SPRINGS.snappy,
  },
  exit: {
    opacity: 0,
    y: 4,
    scale: 0.985,
    transition: { duration: 0.14, ease: MOTION_EASING.editorial },
  },
};

/** Paneles desplegables tipo acordeón o banners de estado */
export const EXPAND_PANEL_VARIANTS = {
  hidden: { opacity: 0, y: -8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: MOTION_SPRINGS.gentle,
  },
  exit: {
    opacity: 0,
    y: -6,
    transition: { duration: 0.16, ease: MOTION_EASING.editorial },
  },
};

/** Drawers laterales que entran desde la derecha con la misma física que la isla/sidebar */
export const DRAWER_PANEL_VARIANTS = {
  hidden: { x: "106%", opacity: 0.85 },
  visible: {
    x: 0,
    opacity: 1,
    transition: FLUID_SHELL_SPRING,
  },
  exit: {
    x: "106%",
    opacity: 0.7,
    transition: FLUID_SHELL_SPRING,
  },
};
