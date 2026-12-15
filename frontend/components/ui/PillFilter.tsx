"use client";

import React from "react";
import { motion } from "framer-motion";
import { MOTION_SPRINGS } from "@/lib/motion/presets";

interface PillFilterProps {
  label: string;
  active: boolean;
  iconBg: string;
  icon: React.ReactNode;
  onClick: () => void;
}

/**
 * Pill de filtro con caja de icono pastel (referencia EdTech/Sophia).
 */
export function PillFilter({
  label,
  active,
  iconBg,
  icon,
  onClick,
}: PillFilterProps) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileTap={{ scale: 0.97 }}
      transition={MOTION_SPRINGS.snappy}
      className={`inline-flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-[13px] font-semibold border transition-colors cursor-pointer shrink-0 ${
        active
          ? "ui-action border-transparent shadow-sm"
          : "bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[color-mix(in_srgb,var(--accent-brand-alt)_48%,var(--border-subtle))] hover:bg-[var(--accent-soft)]"
      }`}
    >
      <motion.span
        animate={{
          scale: active ? 1.08 : 1,
          rotate: active ? -4 : 0,
        }}
        transition={MOTION_SPRINGS.tactile}
        className="w-6 h-6 rounded-lg flex items-center justify-center text-[#141413] shrink-0"
        style={{ backgroundColor: iconBg }}
      >
        {icon}
      </motion.span>
      <span>{label}</span>
    </motion.button>
  );
}
