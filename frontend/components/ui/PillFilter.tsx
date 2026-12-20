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
  className?: string;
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
  className = "",
}: PillFilterProps) {
  return (
    <motion.button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      whileTap={{ scale: 0.97 }}
      transition={MOTION_SPRINGS.snappy}
      className={`inline-flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-[13px] font-semibold border transition-colors cursor-pointer shrink-0 ${
        active
          ? "ui-accent border-[var(--ui-accent)] shadow-xs"
          : "bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--ui-accent-border)]"
      } ${className}`}
    >
      <motion.span
        animate={{
          scale: active ? 1.08 : 1,
          rotate: active ? -4 : 0,
        }}
        transition={MOTION_SPRINGS.tactile}
        className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
        style={{ backgroundColor: iconBg, color: iconBg.startsWith("#") ? "#141413" : "var(--ui-accent-ink)" }}
      >
        {icon}
      </motion.span>
      <span>{label}</span>
    </motion.button>
  );
}
