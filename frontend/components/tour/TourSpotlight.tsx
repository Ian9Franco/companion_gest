"use client";

import React from "react";
import { motion } from "framer-motion";

export type TourRect = {
  top: number;
  left: number;
  width: number;
  height: number;
};

/**
 * Overlay con recorte animado (box-shadow de 9999px) que enfoca suavemente
 * el elemento objetivo sin bloquear la transición visual entre pasos.
 */
export function TourSpotlight({
  rect,
  reducedMotion,
  onBackdropClick,
}: {
  rect: TourRect | null;
  reducedMotion: boolean;
  onBackdropClick: () => void;
}) {
  const pad = 8;

  if (!rect) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onBackdropClick}
        className="fixed inset-0 z-[180] bg-black/55 backdrop-blur-[1px]"
      />
    );
  }

  return (
    <>
      <div
        onClick={onBackdropClick}
        className="fixed inset-0 z-[180] bg-transparent"
        aria-hidden="true"
      />
      <motion.div
        aria-hidden="true"
        initial={false}
        animate={{
          top: Math.max(4, rect.top - pad),
          left: Math.max(4, rect.left - pad),
          width: Math.max(24, rect.width + pad * 2),
          height: Math.max(24, rect.height + pad * 2),
        }}
        transition={
          reducedMotion
            ? { duration: 0 }
            : { type: "spring", stiffness: 260, damping: 28, mass: 0.9 }
        }
        style={{
          boxShadow: "0 0 0 9999px rgba(0, 0, 0, 0.56)",
        }}
        className="pointer-events-none fixed z-[181] rounded-2xl ring-2 ring-white/85"
      />
    </>
  );
}
