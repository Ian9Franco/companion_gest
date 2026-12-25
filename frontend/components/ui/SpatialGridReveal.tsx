"use client";

import React, { useEffect, useState } from "react";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import { hasPlayedReveal, markRevealPlayed } from "@/lib/motion/animationCache";

const SPATIAL_EASE = [0.22, 1, 0.36, 1] as const;

export const SPATIAL_GRID_CONTAINER_VARIANTS: Variants = {
  hidden: {
    opacity: 0.9,
  },
  visible: {
    opacity: 1,
    transition: {
      duration: 0.18,
      ease: SPATIAL_EASE,
      staggerChildren: 0.025,
      delayChildren: 0.01,
    },
  },
};

export const SPATIAL_GRID_ITEM_VARIANTS: Variants = {
  hidden: {
    opacity: 0,
    y: 10,
  },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.24,
      ease: SPATIAL_EASE,
    },
  },
};

interface SpatialGridRevealProps {
  children: React.ReactNode;
  className?: string;
  /** Cambiando esta clave se re-dispara la animación (ej. cambio de filtro, tab o ruta). */
  revealKey?: string | number;
  /** Intervalo entre hijos en segundos (default 0.025). */
  stagger?: number;
  /** Si es true (default), cachea las claves ya animadas para que volver a una vista sea instantáneo. */
  cacheOnce?: boolean;
}

/**
 * Animación reutilizable y liviana de aparición de grilla (solo GPU: opacity + transform,
 * sin `filter: blur` sobre todo el DOM). Cachea claves ya visitadas para evitar retrasos
 * al navegar entre secciones.
 */
export function SpatialGridReveal({
  children,
  className = "",
  revealKey,
  stagger = 0.025,
  cacheOnce = true,
}: SpatialGridRevealProps) {
  const reduced = useReducedMotion();
  const keyStr = revealKey !== undefined ? String(revealKey) : undefined;
  const alreadyCached = Boolean(cacheOnce && keyStr && hasPlayedReveal(keyStr));

  useEffect(() => {
    if (cacheOnce && keyStr) {
      markRevealPlayed(keyStr);
    }
  }, [cacheOnce, keyStr]);

  if (reduced || alreadyCached) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      key={revealKey}
      initial="hidden"
      animate="visible"
      variants={{
        hidden: { opacity: 0.9, y: 6 },
        visible: {
          opacity: 1,
          y: 0,
          transition: {
            duration: 0.18,
            ease: SPATIAL_EASE,
            staggerChildren: stagger,
            delayChildren: 0.01,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Elemento individual dentro de `<SpatialGridReveal>`.
 */
export function SpatialGridItem({
  children,
  className = "",
  style,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  const reduced = useReducedMotion();

  if (reduced) {
    return (
      <div className={className} style={style}>
        {children}
      </div>
    );
  }

  return (
    <motion.div
      variants={SPATIAL_GRID_ITEM_VARIANTS}
      className={className}
      style={style}
    >
      {children}
    </motion.div>
  );
}

/**
 * Barra de progreso/métrica animada (`scaleX: 0 -> 1`).
 */
export function SpatialFillBar({
  percent,
  className = "",
  style,
}: {
  percent: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  const reduced = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, percent));

  return (
    <motion.span
      initial={reduced ? false : { scaleX: 0 }}
      animate={{ scaleX: 1 }}
      transition={{ duration: 0.56, delay: 0.14, ease: SPATIAL_EASE }}
      style={{
        width: `${clamped}%`,
        transformOrigin: "left center",
        ...style,
      }}
      className={`block h-full rounded-full ${className}`}
    />
  );
}

/**
 * Contador numérico animado (`0 -> value`) con respeto a `prefers-reduced-motion`.
 */
export function SpatialCounter({
  value,
  format = (n) => Math.round(n).toLocaleString("es-AR"),
  durationMs = 680,
  className = "",
}: {
  value: number;
  format?: (n: number) => string;
  durationMs?: number;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    if (reduced || !Number.isFinite(value)) {
      const t = window.setTimeout(() => setDisplay(value), 0);
      return () => window.clearTimeout(t);
    }

    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(value * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
      else setDisplay(value);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, durationMs, reduced]);

  return <span className={`tabular-nums ${className}`}>{format(display)}</span>;
}
