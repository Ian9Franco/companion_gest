"use client";

import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useTransform,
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
import { useIslandBodyScrollLock } from "@/lib/dynamicIsland/useIslandBodyScrollLock";
import { useIslandMobileViewport } from "@/lib/dynamicIsland/useIslandMobileViewport";
import { MOTION_EASING, MOTION_SPRINGS } from "@/lib/motion/presets";
import { IslandExpandBackdrop } from "./IslandExpandBackdrop";
import { IslandGlassLayers } from "./IslandGlassLayers";

type Props = {
  islandRef: React.RefObject<HTMLDivElement | null>;
  contentMeasureRef: React.RefObject<HTMLDivElement | null>;
  expandedMode: ExpandedMode | null;
  isExpanded: boolean;
  hasNotificationActivity?: boolean;
  showExpandBackdrop: boolean;
  expandedContentHeight: number;
  reducedMotion: boolean;
  pillClasses: string;
  pillShadow: string;
  textPrimary: string;
  tone: IslandGlassTone;
  glowVariant: IslandGlowVariant;
  activityPulseKey: number;
  onShellPointerEnter: (pointerType: string, target?: EventTarget | null) => void;
  onShellPointerLeave: (pointerType: string) => void;
  onBackdropClose: () => void;
  children: ReactNode;
};

const COLLAPSE_DRAG_PX = 52;
const COLLAPSE_VELOCITY = 360;

export function IslandShell({
  islandRef,
  contentMeasureRef,
  expandedMode,
  isExpanded,
  hasNotificationActivity = false,
  showExpandBackdrop,
  expandedContentHeight,
  reducedMotion,
  pillClasses,
  pillShadow,
  textPrimary,
  tone,
  glowVariant,
  activityPulseKey,
  onShellPointerEnter,
  onShellPointerLeave,
  onBackdropClose,
  children,
}: Props) {
  const mobile = useIslandMobileViewport();
  useIslandBodyScrollLock(isExpanded && showExpandBackdrop, mobile);

  const shellTransition = reducedMotion ? { duration: 0 } : MOTION_SPRINGS.islandShell;
  const shellWidth = resolveIslandShellWidth({
    expandedMode,
    hoverWidened: false,
    hasNotificationActivity,
  });
  const dragY = useMotionValue(0);
  const dragScale = useTransform(dragY, [0, 120], [1, 0.972]);
  const glowClass = islandAmbientGlowClass(tone, glowVariant);
  const [pressActive, setPressActive] = useState(false);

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

  const expandedMorph = isExpanded;

  return (
    <div
      ref={islandRef}
      data-dynamic-island-anchor
      className="relative z-20 mx-auto h-11 w-full max-w-xl min-w-0 shrink-0"
    >
      <AnimatePresence>
        {isExpanded && showExpandBackdrop ? (
          <IslandExpandBackdrop
            mobile={mobile}
            reducedMotion={reducedMotion}
            onClose={onBackdropClose}
          />
        ) : null}
      </AnimatePresence>
      <motion.div
        layoutRoot
        initial={false}
        style={{
          x: "-50%",
          y: dragY,
          scale: isExpanded && !reducedMotion ? dragScale : 1,
          boxShadow: pillShadow,
        }}
        drag={isExpanded && !reducedMotion ? "y" : false}
        dragConstraints={{ top: 0, bottom: 140 }}
        dragElastic={{ top: 0.08, bottom: 0.32 }}
        onDragEnd={onDragEnd}
        onPointerDown={(e) => {
          if (!expandedMorph && e.button === 0) setPressActive(true);
        }}
        onPointerUp={() => setPressActive(false)}
        onPointerCancel={() => setPressActive(false)}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") {
            onShellPointerLeave(e.pointerType);
            setPressActive(false);
          }
        }}
        whileTap={
          !expandedMorph && !reducedMotion ? { scale: 0.97 } : undefined
        }
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") onShellPointerEnter(e.pointerType, e.target);
        }}
        animate={{
          width: shellWidth,
          height: expandedMorph
            ? Math.max(COMPACT_HEIGHT_PX, expandedContentHeight)
            : COMPACT_HEIGHT_PX,
          borderRadius: islandShellRadiusPx(expandedMorph),
        }}
        transition={{
          width: shellTransition,
          height: shellTransition,
          borderRadius: shellTransition,
        }}
        className={`absolute left-1/2 top-0 flex w-full max-w-[calc(100vw-1.25rem)] flex-col overflow-hidden origin-top will-change-[height,width] sm:max-w-[92%] lg:max-w-full ${
          isExpanded ? "z-[95]" : "z-20"
        }`}
      >
        <motion.span
          aria-hidden
          className={`pointer-events-none absolute inset-0 origin-center ${glowClass}`}
          animate={{
            opacity: reducedMotion ? 0.85 : glowVariant === "default" ? 0.7 : 1,
          }}
          transition={reducedMotion ? { duration: 0 } : MOTION_SPRINGS.gentle}
        />
        {activityPulseKey > 0 && !reducedMotion ? (
          <motion.span
            key={activityPulseKey}
            aria-hidden
            className="pointer-events-none absolute inset-0 origin-center rounded-[inherit] ring-2 ring-amber-300/35"
            initial={{ opacity: 0.55, scale: 1 }}
            animate={{ opacity: 0, scale: 1.045 }}
            transition={{ duration: 0.72, ease: MOTION_EASING.editorial }}
          />
        ) : null}
        <IslandGlassLayers
          expanded={expandedMorph}
          pillClasses={pillClasses}
          transition={shellTransition}
          tone={tone}
          reducedMotion={reducedMotion}
          pressActive={pressActive}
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