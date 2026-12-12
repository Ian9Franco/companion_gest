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
