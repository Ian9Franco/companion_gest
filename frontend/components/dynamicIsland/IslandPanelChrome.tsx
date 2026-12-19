"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { islandDragHandle } from "@/lib/dynamicIsland/islandGlass";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import type { IslandUi } from "./islandUiClasses";

type Props = {
  ui: IslandUi;
  title: string;
  onCollapse: () => void;
  subtitle?: ReactNode;
  trailing?: ReactNode;
  reducedMotion: boolean;
  /** Si false, solo el mango (hover agenda se cierra al salir con el cursor). */
  showDragHandle?: boolean;
  className?: string;
};

export function IslandPanelChrome({
  ui,
  title,
  onCollapse,
  subtitle,
  trailing,
  reducedMotion,
  showDragHandle = true,
  className = "",
}: Props) {
  const handle = islandDragHandle(ui.tone);

  return (
    <div className={`shrink-0 px-3.5 pb-2.5 pt-2 ${className}`}>
      {showDragHandle ? (
        <motion.button
          type="button"
          onClick={onCollapse}
          aria-label="Contraer isla"
          title="Deslizá hacia abajo o tocá para contraer"
          className="flex w-full cursor-pointer flex-col items-center gap-2 rounded-2xl py-1 touch-manipulation"
          whileTap={reducedMotion ? undefined : { scale: 0.98 }}
          transition={MOTION_SPRINGS.islandPress}
        >
          <span className={`h-1 w-9 rounded-full ${handle}`} aria-hidden />
        </motion.button>
      ) : null}
      <div className="flex items-start justify-between gap-3 px-0.5">
        <div className="min-w-0 flex-1 space-y-0.5">
          <h2 className={`text-[15px] font-extrabold leading-snug tracking-tight ${ui.textPrimary}`}>
            {title}
          </h2>
          {subtitle ? (
            <div className={`text-[11px] leading-snug ${ui.muted}`}>{subtitle}</div>
          ) : null}
        </div>
        {trailing ? (
          <div className="flex shrink-0 items-center gap-1.5">{trailing}</div>
        ) : null}
      </div>
    </div>
  );
}