/**
 * Presets centralizados de física y curvas para Framer Motion.
 * Mantienen consistencia táctil y orgánica en toda la aplicación.
 */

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
