"use client";

import { motion } from "framer-motion";
import { MOTION_SPRINGS } from "@/lib/motion/presets";

/**
 * Mismo tratamiento que el historial de actividad: dim + blur suave, sin sombra en el panel.
 */
export function FrostedOverlayBackdrop({
  onClose,
  ariaLabel = "Cerrar",
}: {
  onClose: () => void;
  ariaLabel?: string;
}) {
  return (
    <motion.button
      type="button"
      aria-label={ariaLabel}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={MOTION_SPRINGS.gentle}
      className="absolute inset-0 cursor-default bg-black/26 backdrop-blur-[3px]"
      onClick={onClose}
    />
  );
}