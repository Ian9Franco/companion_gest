"use client";

import { motion } from "framer-motion";
import {
  islandPressShaderClass,
  islandShellRadiusPx,
  islandSpecularRingClass,
  type IslandGlassTone,
} from "@/lib/dynamicIsland/islandGlass";
import { MOTION_SPRINGS } from "@/lib/motion/presets";

export function IslandGlassLayers({
  expanded,
  pillClasses,
  transition,
  tone,
  reducedMotion,
  pressActive,
}: {
  expanded: boolean;
  pillClasses: string;
  transition: typeof MOTION_SPRINGS.islandShell | { duration: number };
  tone: IslandGlassTone;
  reducedMotion: boolean;
  pressActive: boolean;
}) {
  const shader = islandPressShaderClass(tone);
  const ring = islandSpecularRingClass(tone);
  const radius = islandShellRadiusPx(expanded);

  return (
    <>
      <motion.span
        aria-hidden
        className={`pointer-events-none absolute inset-0 ${pillClasses} ${ring}`}
        animate={{ borderRadius: radius }}
        transition={transition}
      />
      <motion.span
        aria-hidden
        className={`pointer-events-none absolute inset-0 ${shader}`}
        animate={{
          borderRadius: radius,
          opacity:
            pressActive && !expanded && !reducedMotion
              ? 1
              : expanded
                ? 0.55
                : 0.75,
        }}
        transition={reducedMotion ? { duration: 0 } : MOTION_SPRINGS.islandPress}
      />
    </>
  );
}