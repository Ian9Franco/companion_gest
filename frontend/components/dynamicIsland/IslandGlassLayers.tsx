"use client";

import { motion } from "framer-motion";
import { islandShellRadiusPx } from "@/lib/dynamicIsland/islandGlass";
import { MOTION_SPRINGS } from "@/lib/motion/presets";

export function IslandGlassLayers({
  expanded,
  pillClasses,
  transition,
}: {
  expanded: boolean;
  pillClasses: string;
  transition: typeof MOTION_SPRINGS.islandShell | { duration: number };
}) {
  return (
    <motion.span
      aria-hidden
      className={`pointer-events-none absolute inset-0 ${pillClasses}`}
      animate={{ borderRadius: islandShellRadiusPx(expanded) }}
      transition={transition}
    />
  );
}