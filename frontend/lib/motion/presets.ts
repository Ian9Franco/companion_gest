/**
 * Presets centralizados de física y curvas para Framer Motion.
 * Mantienen consistencia táctil y orgánica en toda la aplicación.
 */

export const MOTION_SPRINGS = {
  /** Tacto ágil para pills, tabs, checkboxes y badges */
  snappy: { type: "spring" as const, stiffness: 420, damping: 32, mass: 0.8 },
  /** Suave y orgánico para tarjetas Bento, paneles y transiciones de layout */
  gentle: { type: "spring" as const, stiffness: 260, damping: 26, mass: 1 },
  /** Rebote sutil para feedback positivo (completar tarea, soltar cápsula) */
  tactile: { type: "spring" as const, stiffness: 360, damping: 22, mass: 0.9 },
};

export const MOTION_EASING = {
  /** Curva editorial sedosa para entradas de contenido */
  editorial: [0.22, 1, 0.36, 1] as const,
};

/** Transición global para cada cambio de ruta dentro del AppShell */
export const PAGE_TRANSITION_VARIANTS = {
  hidden: { opacity: 0, y: 10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.24,
      ease: MOTION_EASING.editorial,
    },
  },
};

export const BENTO_CONTAINER_VARIANTS = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.045,
    },
  },
};

export const BENTO_ITEM_VARIANTS = {
  hidden: { opacity: 0, y: 12, scale: 0.98 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.32,
      ease: MOTION_EASING.editorial,
    },
  },
};

/** Página: las secciones directas entran una detrás de otra. */
export const PAGE_STACK_VARIANTS = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.07,
      delayChildren: 0.02,
    },
  },
};

/** Entrada escalonada rápida para listas y columnas (ideal para 10–50+ ítems) */
export const LIST_CONTAINER_VARIANTS = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.025,
      delayChildren: 0.02,
    },
  },
};

export const LIST_ITEM_VARIANTS = {
  hidden: { opacity: 0, y: 8, scale: 0.985 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.22,
      ease: MOTION_EASING.editorial,
    },
  },
};

/** Popovers, selectores de emoji/GIF y menús flotantes */
export const POPOVER_VARIANTS = {
  hidden: { opacity: 0, y: 6, scale: 0.96 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: MOTION_SPRINGS.snappy,
  },
  exit: {
    opacity: 0,
    y: 4,
    scale: 0.96,
    transition: { duration: 0.14, ease: MOTION_EASING.editorial },
  },
};

/** Paneles desplegables tipo acordeón o banners de estado */
export const EXPAND_PANEL_VARIANTS = {
  hidden: { opacity: 0, y: -8, scale: 0.99 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: MOTION_SPRINGS.gentle,
  },
  exit: {
    opacity: 0,
    y: -6,
    scale: 0.99,
    transition: { duration: 0.16, ease: MOTION_EASING.editorial },
  },
};

/** Drawers laterales que entran desde la derecha */
export const DRAWER_PANEL_VARIANTS = {
  hidden: { x: "100%", opacity: 0.6 },
  visible: {
    x: 0,
    opacity: 1,
    transition: MOTION_SPRINGS.gentle,
  },
  exit: {
    x: "100%",
    opacity: 0.4,
    transition: { duration: 0.2, ease: MOTION_EASING.editorial },
  },
};
