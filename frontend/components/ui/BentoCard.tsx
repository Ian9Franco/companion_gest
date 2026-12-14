"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CLIENT_PALETTES, PaletteKey } from "@/lib/types";
import { BENTO_ITEM_VARIANTS, MOTION_EASING, MOTION_SPRINGS } from "@/lib/motion/presets";

export type MotifType = "cross" | "heart" | "triangle" | "star";

interface BentoCardProps {
  palette: PaletteKey;
  motif: MotifType;
  title: string;
  value: string | number;
  subtitle?: string;
  badge?: string;
  children?: React.ReactNode;
}

/**
 * Tarjeta Bento pastel con motivo geométrico animado,
 * elevación táctil al hover y contraste garantizado en todos los temas.
 */
export function BentoCard({
  palette,
  motif,
  title,
  value,
  subtitle,
  badge,
  children,
}: BentoCardProps) {
  const colors = CLIENT_PALETTES[palette];

  return (
    <motion.div
      variants={BENTO_ITEM_VARIANTS}
      whileHover={{
        boxShadow: "0 16px 30px -18px rgba(20,20,19,0.4)",
        transition: { duration: 0.22, ease: MOTION_EASING.editorial },
      }}
      whileTap={{ scale: 0.985 }}
      className="pastel-surface relative overflow-hidden rounded-[22px] p-4 border border-black/5 flex flex-col justify-between min-h-[148px] cursor-default"
      style={{
        backgroundColor: colors.bg,
        color: colors.textOnPastel,
        boxShadow: "var(--shadow-card)",
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.92, rotate: -6 }}
        animate={{ opacity: 1, scale: 1, rotate: 0 }}
        transition={{ duration: 0.7, ease: MOTION_EASING.editorial }}
        className="pointer-events-none absolute -right-4 -bottom-4"
        style={{ color: colors.motif }}
      >
        <motion.div
          animate={{ rotate: [0, 2.4, 0, -2.4, 0], scale: [1, 1.035, 1, 1.02, 1] }}
          transition={{
            duration: 11,
            repeat: Infinity,
            ease: "easeInOut",
            delay: 0.7,
          }}
          className="opacity-55"
        >
          <MotifShape type={motif} />
        </motion.div>
      </motion.div>

      <div className="relative z-10 flex items-start justify-between gap-2">
        <span className="text-[13px] font-bold tracking-tight opacity-85">
          {title}
        </span>
        {badge && (
          <span className="keep-light rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-bold text-[#141413] tabular-nums shadow-xs">
            {badge}
          </span>
        )}
      </div>

      <div className="relative z-10 mt-2">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={String(value)}
            initial={{ opacity: 0, y: 7, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -7, scale: 0.96 }}
            transition={MOTION_SPRINGS.snappy}
            className="text-3xl font-extrabold tracking-tight tabular-nums leading-none"
          >
            {value}
          </motion.div>
        </AnimatePresence>
        {subtitle && (
          <p className="mt-1 text-xs font-semibold opacity-75">{subtitle}</p>
        )}
      </div>

      {children && <div className="relative z-10 mt-3">{children}</div>}
    </motion.div>
  );
}

function MotifShape({ type }: { type: MotifType }) {
  switch (type) {
    case "cross":
      return (
        <svg width="96" height="96" viewBox="0 0 100 100" fill="currentColor">
          <rect x="36" y="10" width="28" height="80" rx="14" />
          <rect x="10" y="36" width="80" height="28" rx="14" />
        </svg>
      );
    case "heart":
      return (
        <svg width="98" height="98" viewBox="0 0 100 100" fill="currentColor">
          <path d="M50 86C50 86 14 63 14 35C14 21 25 12 37 12C44 12 48 16 50 20C52 16 56 12 63 12C75 12 86 21 86 35C86 63 50 86 50 86Z" />
        </svg>
      );
    case "triangle":
      return (
        <svg width="96" height="96" viewBox="0 0 100 100" fill="currentColor">
          <path d="M50 14L88 82H12L50 14Z" stroke="currentColor" strokeWidth="10" strokeLinejoin="round" />
        </svg>
      );
    case "star":
      return (
        <svg width="102" height="102" viewBox="0 0 100 100" fill="currentColor">
          <path d="M50 6L61 36L94 38L68 58L77 90L50 72L23 90L32 58L6 38L39 36L50 6Z" />
        </svg>
      );
  }
}
