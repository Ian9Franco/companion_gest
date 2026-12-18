"use client";

import { motion } from "framer-motion";
import { CalendarDays, Check } from "lucide-react";
import { ISLAND_LAYOUT } from "@/lib/dynamicIsland/islandLayoutIds";
import { MOTION_SPRINGS } from "@/lib/motion/presets";

export function IslandTaskCountBadge({
  doneCount,
  total,
  badgeClass,
  variant = "pending",
}: {
  doneCount: number;
  total: number;
  badgeClass: string;
  variant?: "pending" | "done";
}) {
  const Icon = variant === "done" ? Check : CalendarDays;

  return (
    <motion.span
      layoutId={ISLAND_LAYOUT.taskCountBadge}
      layout
      transition={MOTION_SPRINGS.islandShell}
      className={`inline-flex items-center gap-1 rounded-xl px-1.5 py-1 text-[10px] font-extrabold tabular-nums shrink-0 ${badgeClass}`}
    >
      <Icon className="w-3 h-3" aria-hidden />
      {doneCount}/{total}
    </motion.span>
  );
}