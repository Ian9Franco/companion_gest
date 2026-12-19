"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { MOTION_EASING } from "@/lib/motion/presets";

export function IslandAnimatedNumber({
  value,
  suffix = "",
  className = "",
}: {
  value: number;
  suffix?: string;
  className?: string;
}) {
  const reduced = useReducedMotion();

  return (
    <span className={`inline-flex tabular-nums ${className}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={value}
          initial={reduced ? false : { opacity: 0, y: 5, filter: "blur(3px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={reduced ? undefined : { opacity: 0, y: -4, filter: "blur(3px)" }}
          transition={
            reduced ? { duration: 0 } : { duration: 0.22, ease: MOTION_EASING.editorial }
          }
        >
          {value}
          {suffix}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}