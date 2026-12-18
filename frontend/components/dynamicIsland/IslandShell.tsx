"use client";

import type { ReactNode } from "react";
import { useEffect } from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  type PanInfo,
} from "framer-motion";
import { COMPACT_HEIGHT_PX } from "@/lib/dynamicIsland/islandConstants";
import {
  islandAmbientGlowClass,
  islandShellRadiusPx,
  type IslandGlowVariant,
} from "@/lib/dynamicIsland/islandGlass";
import { resolveIslandShellWidth } from "@/lib/dynamicIsland/resolveIslandShellWidth";
import type { ExpandedMode } from "@/lib/dynamicIsland/islandStateMachine";
import type { IslandGlassTone } from "@/lib/dynamicIsland/islandGlass";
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
  tone: IslandGlassTone;
  glowVariant: IslandGlowVariant;
  onHoverChange: (widened: boolean) => void;
  onBackdropClose: () => void;
  children: ReactNode;
};

const COLLAPSE_DRAG_PX = 52;
const COLLAPSE_VELOCITY = 360;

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
  tone,
  glowVariant,
  onHoverChange,
  onBackdropClose,
  children,
}: Props) {
  const shellTransition = reducedMotion ? { duration: 0 } : MOTION_SPRINGS.islandShell;
  const shellWidth = resolveIslandShellWidth({ expandedMode, hoverWidened });
  const dragY = useMotionValue(0);
  const glowClass = islandAmbientGlowClass(tone, glowVariant);

  useEffect(() => {
    if (!isExpanded) dragY.set(0);
  }, [isExpanded, dragY]);

  const onDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.y > COLLAPSE_DRAG_PX || info.velocity.y > COLLAPSE_VELOCITY) {
      onBackdropClose();
    }
    if (!reducedMotion) {
      void animate(dragY, 0, MOTION_SPRINGS.islandDragSnap);
    } else {
      dragY.set(0);
    }
  };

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
              tabIndex={-1}
              aria-hidden
              onClick={onBackdropClose}
              className="absolute inset-0 cursor-default"
            />
          </motion.div>
        ) : null}
      </AnimatePresence>
      <motion.div
        initial={false}
        style={{ x: "-50%", y: dragY, boxShadow: pillShadow }}
        drag={isExpanded && !reducedMotion ? "y" : false}
        dragConstraints={{ top: 0, bottom: 140 }}
        dragElastic={{ top: 0.08, bottom: 0.32 }}
        onDragEnd={onDragEnd}
        whileTap={
          !isExpanded && !hoverPeek && !reducedMotion ? { scale: 0.97 } : undefined
        }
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
        <motion.span
          aria-hidden
          className={`pointer-events-none absolute inset-0 opacity-90 ${glowClass}`}
          animate={
            reducedMotion
              ? { opacity: 0.85 }
              : { opacity: glowVariant === "default" ? 0.75 : 1 }
          }
          transition={MOTION_SPRINGS.gentle}
        />
        <IslandGlassLayers
          expanded={isExpanded || hoverPeek}
          pillClasses={pillClasses}
          transition={shellTransition}
        />
        <div
          ref={contentMeasureRef}
          className={`relative z-[1] flex w-full shrink-0 flex-col [transform:translateZ(0)] ${textPrimary}`}
        >
          {children}
        </div>
      </motion.div>
    </div>
  );
}