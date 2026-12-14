"use client";

import React from "react";
import { motion } from "framer-motion";
import { MOTION_EASING } from "@/lib/motion/presets";

interface ProgressRingProps {
  percent: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  showLabel?: boolean;
  /** Sin animación de entrada. Las tarjetas virtualizadas se montan al scrollear. */
  instant?: boolean;
}

/**
 * Anillo de progreso SVG animado para tareas y tarjetas de cliente.
 */
export function ProgressRing({
  percent,
  size = 34,
  strokeWidth = 3.5,
  color = "#22C55E",
  trackColor = "#E6E2D8",
  showLabel = false,
  instant = false,
}: ProgressRingProps) {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        {instant ? (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
          />
        ) : (
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: offset }}
            transition={{ duration: 0.65, ease: MOTION_EASING.editorial }}
          />
        )}
      </svg>
      {showLabel && (
        <span className="absolute text-[10px] font-bold text-[#141413] tabular-nums">
          {Math.round(clamped)}%
        </span>
      )}
    </div>
  );
}
