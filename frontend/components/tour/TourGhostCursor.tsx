"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import type { TourCursorAction } from "@/lib/tour/tourSteps";
import type { TourRect } from "./TourSpotlight";

/**
 * Cursor secundario animado que viaja con spring hacia el elemento enfocado
 * y dispara un micro-ripple visual cuando la acción es `click` o `hover`.
 */
export function TourGhostCursor({
  rect,
  action,
  stepKey,
  reducedMotion,
}: {
  rect: TourRect | null;
  action: TourCursorAction;
  stepKey: string;
  reducedMotion: boolean;
}) {
  const [pulse, setPulse] = useState(0);

  useEffect(() => {
    if (reducedMotion || !rect) return;
    const t = window.setTimeout(() => setPulse((p) => p + 1), 520);
    return () => window.clearTimeout(t);
  }, [stepKey, rect, reducedMotion]);

  if (!rect || reducedMotion) return null;

  const targetX = Math.min(
    window.innerWidth - 36,
    Math.max(16, rect.left + Math.min(rect.width * 0.52, 160)),
  );
  const targetY = Math.min(
    window.innerHeight - 36,
    Math.max(16, rect.top + Math.min(rect.height * 0.48, 84)),
  );

  return (
    <motion.div
      aria-hidden="true"
      initial={{ x: targetX + 36, y: targetY + 28, opacity: 0 }}
      animate={{
        x: targetX,
        y: targetY,
        opacity: 1,
        scale: action === "click" ? [1, 1, 0.88, 1] : 1,
      }}
      exit={{ opacity: 0, scale: 0.7 }}
      transition={{
        x: { type: "spring", stiffness: 190, damping: 24 },
        y: { type: "spring", stiffness: 190, damping: 24 },
        opacity: { duration: 0.2 },
        scale: { duration: 0.55, times: [0, 0.65, 0.82, 1] },
      }}
      className="pointer-events-none fixed left-0 top-0 z-[192]"
    >
      {action === "click" && pulse > 0 && (
        <motion.span
          key={pulse}
          initial={{ scale: 0.4, opacity: 0.85 }}
          animate={{ scale: 2.3, opacity: 0 }}
          transition={{ duration: 0.65, ease: "easeOut" }}
          className="absolute -left-3 -top-3 size-6 rounded-full border-2 border-white bg-white/25"
        />
      )}
      <svg
        width="26"
        height="26"
        viewBox="0 0 24 24"
        fill="none"
        className="drop-shadow-[0_4px_10px_rgba(0,0,0,0.45)]"
      >
        <path
          d="M5 3L19 12L12.2 13.4L9.2 20L5 3Z"
          fill="#FFFFFF"
          stroke="#141413"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    </motion.div>
  );
}
