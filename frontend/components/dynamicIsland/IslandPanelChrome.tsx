"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { ChevronUp } from "lucide-react";
import { islandDragHandle } from "@/lib/dynamicIsland/islandGlass";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import type { IslandUi } from "./islandUiClasses";

type Props = {
  ui: IslandUi;
  title: string;
  onCollapse: () => void;
  icon?: ReactNode;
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
  icon,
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
          className="group flex w-full cursor-pointer flex-col items-center gap-2 rounded-2xl py-1 touch-manipulation"
          whileTap={reducedMotion ? undefined : { scale: 0.98 }}
          transition={MOTION_SPRINGS.islandPress}
        >
          <span
            className={`h-1 w-9 rounded-full transition-[width,opacity] duration-200 group-hover:w-11 ${handle}`}
            aria-hidden
          />
        </motion.button>
      ) : null}
      <div className="flex items-center justify-between gap-2.5 px-0.5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          {icon ? (
            <motion.button
              type="button"
              onClick={onCollapse}
              title="Contraer panel"
              aria-label="Contraer panel"
              initial={reducedMotion ? false : { opacity: 0, scale: 0.72, rotate: -10 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              exit={reducedMotion ? undefined : { opacity: 0, scale: 0.72, rotate: 8 }}
              whileHover={reducedMotion ? undefined : { scale: 1.06 }}
              whileTap={reducedMotion ? undefined : { scale: 0.92 }}
              transition={MOTION_SPRINGS.islandSquish}
              className={`group relative grid size-8 shrink-0 cursor-pointer place-items-center rounded-xl ${ui.inset} ${ui.textPrimary} ${ui.focusRing}`}
            >
              <span className="transition-all duration-200 group-hover:scale-75 group-hover:opacity-0">
                {icon}
              </span>
              <ChevronUp
                className="pointer-events-none absolute size-3.5 scale-75 opacity-0 transition-all duration-200 group-hover:scale-100 group-hover:opacity-100"
                aria-hidden
              />
            </motion.button>
          ) : null}
          <div className="min-w-0 flex-1 space-y-0.5">
            <h2 className={`text-[15px] font-extrabold leading-snug tracking-tight ${ui.textPrimary}`}>
              {title}
            </h2>
            {subtitle ? (
              <div className={`text-[11px] leading-snug ${ui.muted}`}>{subtitle}</div>
            ) : null}
          </div>
        </div>
        {trailing ? (
          <div className="flex shrink-0 items-center gap-1.5">{trailing}</div>
        ) : null}
      </div>
    </div>
  );
}