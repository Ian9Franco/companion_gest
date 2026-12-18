"use client";

import type { ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { COMPACT_HEIGHT_PX } from "@/lib/dynamicIsland/islandConstants";
import { islandShellRadiusPx } from "@/lib/dynamicIsland/islandGlass";
import { resolveIslandShellWidth } from "@/lib/dynamicIsland/resolveIslandShellWidth";
import type { ExpandedMode } from "@/lib/dynamicIsland/islandStateMachine";
import { MOTION_EASING, MOTION_SPRINGS } from "@/lib/motion/presets";
import { IslandGlassLayers } from "./IslandGlassLayers";

type Props = {
  islandRef: React.RefObject<HTMLDivElement | null>;
  contentMeasureRef: React.RefObject<HTMLDivElement | null>;
  expandedMode: ExpandedMode | null;
  hoverWidened: boolean;
  hoverPeek: boolean;
  isExpanded: boolean;
  expandedContentHeight: number;
  reducedMotion: boolean;
  pillClasses: string;
  pillShadow: string;
  textPrimary: string;
  onHoverChange: (widened: boolean) => void;
  onBackdropClose: () => void;
  children: ReactNode;
};

export function IslandShell({
  islandRef,
  contentMeasureRef,
  expandedMode,
  hoverWidened,
  hoverPeek,
  isExpanded,
  expandedContentHeight,
  reducedMotion,
  pillClasses,
  pillShadow,
  textPrimary,
  onHoverChange,
  onBackdropClose,
  children,
}: Props) {
  const shellTransition = reducedMotion ? { duration: 0 } : MOTION_SPRINGS.islandShell;
  const shellWidth = resolveIslandShellWidth({ expandedMode, hoverWidened });

  return (
    <div
      ref={islandRef}
      className="relative z-20 mx-auto h-11 w-full max-w-xl min-w-0 shrink-0"
    >
      <AnimatePresence>
        {isExpanded ? (
          <motion.div
            key="island-frosted-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.35, ease: MOTION_EASING.editorial }}
            className="fixed inset-0 z-0"
            role="presentation"
          >
            <button
              type="button"
              aria-label="Cerrar panel"
              onClick={onBackdropClose}
              className="absolute inset-0 cursor-default"
            />
          </motion.div>
        ) : null}
      </AnimatePresence>
      <motion.div
        initial={false}
        style={{ x: "-50%", boxShadow: pillShadow }}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") onHoverChange(true);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") onHoverChange(false);
        }}
        animate={{
          width: shellWidth,
          height:
            isExpanded || hoverPeek
              ? Math.max(COMPACT_HEIGHT_PX, expandedContentHeight)
              : COMPACT_HEIGHT_PX,
          borderRadius: islandShellRadiusPx(isExpanded || hoverPeek),
        }}
        transition={{
          width: shellTransition,
          height: shellTransition,
          borderRadius: shellTransition,
        }}
        className="absolute left-1/2 top-0 z-20 flex w-full max-w-[88%] flex-col overflow-hidden origin-top will-change-[height,width] lg:max-w-full"
      >
        <IslandGlassLayers
          expanded={isExpanded || hoverPeek}
          pillClasses={pillClasses}
          transition={shellTransition}
        />
        <div
          ref={contentMeasureRef}
          className={`relative z-[1] flex w-full shrink-0 flex-col ${textPrimary}`}
        >
          {children}
        </div>
      </motion.div>
    </div>
  );
}