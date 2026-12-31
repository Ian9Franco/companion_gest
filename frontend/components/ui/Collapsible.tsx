"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { useSurfaceMotion } from "@/lib/motion/presets";

export interface CollapsibleProps {
  open: boolean;
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
  /** Permite sobrescribir `overflow-visible` al terminar la apertura (ej. dropdowns). */
  allowOverflowWhenOpen?: boolean;
}

/**
 * Contenedor expandible reutilizable gobernado por `useSurfaceMotion()`:
 * - `squishy` (sólido): spring ágil con leve overshoot.
 * - `liquid` (glass): spring más blando con fade y blur sutil de entrada.
 * - `reduced`: fade limpio de 120 ms sin desplazamiento ni escala.
 */
export function Collapsible({
  open,
  children,
  className = "",
  innerClassName = "",
  allowOverflowWhenOpen = false,
}: CollapsibleProps) {
  const motionProfile = useSurfaceMotion();

  const initial = motionProfile.isReduced
    ? { opacity: 0 }
    : motionProfile.isLiquid
      ? { height: 0, opacity: 0, y: -4, filter: "blur(4px)" }
      : { height: 0, opacity: 0, y: -6 };

  const animate = motionProfile.isReduced
    ? { opacity: 1 }
    : motionProfile.isLiquid
      ? { height: "auto", opacity: 1, y: 0, filter: "blur(0px)" }
      : { height: "auto", opacity: 1, y: 0 };

  const exit = motionProfile.isReduced
    ? { opacity: 0 }
    : motionProfile.isLiquid
      ? { height: 0, opacity: 0, y: -4, filter: "blur(3px)" }
      : { height: 0, opacity: 0, y: -4 };

  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          key="collapsible-content"
          initial={initial}
          animate={animate}
          exit={exit}
          transition={motionProfile.collapse}
          className={`min-w-0 ${allowOverflowWhenOpen ? "overflow-visible" : "overflow-hidden"} ${className}`}
        >
          <div className={`min-w-0 max-w-full ${innerClassName}`}>{children}</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Chevron animado sincronizado con el perfil activo de `useSurfaceMotion()`. */
export function CollapsibleChevron({
  open,
  className = "w-4 h-4",
  closedRotation = -90,
}: {
  open: boolean;
  className?: string;
  closedRotation?: number;
}) {
  const motionProfile = useSurfaceMotion();
  return (
    <motion.span
      initial={false}
      animate={{ rotate: open ? 0 : closedRotation }}
      transition={motionProfile.chevron}
      className="inline-flex shrink-0"
      aria-hidden
    >
      <ChevronDown className={className} />
    </motion.span>
  );
}
