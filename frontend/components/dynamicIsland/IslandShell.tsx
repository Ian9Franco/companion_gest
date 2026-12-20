"use client";

import type { ReactNode } from "react";
import { useRef, useEffect, useState } from "react";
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
  islandShellCornerRadii,
  type IslandGlowVariant,
} from "@/lib/dynamicIsland/islandGlass";
import { resolveIslandShellWidth } from "@/lib/dynamicIsland/resolveIslandShellWidth";
import type { ExpandedMode } from "@/lib/dynamicIsland/islandStateMachine";
import type { IslandGlassTone } from "@/lib/dynamicIsland/islandGlass";
import { useIslandBodyScrollLock } from "@/lib/dynamicIsland/useIslandBodyScrollLock";
import { useIslandFocusTrap } from "@/lib/dynamicIsland/useIslandFocusTrap";
import { useIslandMobileViewport } from "@/lib/dynamicIsland/useIslandMobileViewport";
import { getFluidShellTransition, MOTION_EASING, MOTION_SPRINGS } from "@/lib/motion/presets";
import { IslandExpandBackdrop } from "./IslandExpandBackdrop";
import { IslandGlassLayers } from "./IslandGlassLayers";
import { IslandWeatherCanvas } from "./IslandWeatherCanvas";

type Props = {
  islandRef: React.RefObject<HTMLDivElement | null>;
  contentMeasureRef: React.RefObject<HTMLDivElement | null>;
  expandedMode: ExpandedMode | null;
  isExpanded: boolean;
  hasNotificationActivity?: boolean;
  hasCompactContent?: boolean;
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
  onLongPress?: () => void;
  onBackdropClose: () => void;
  children: ReactNode;
};

const COLLAPSE_DRAG_PX = 52;
const COLLAPSE_VELOCITY = 360;
const LONG_PRESS_MS = 480;
const LONG_PRESS_MOVE_PX = 10;

export function IslandShell({
  islandRef,
  contentMeasureRef,
  expandedMode,
  isExpanded,
  hasNotificationActivity = false,
  hasCompactContent = true,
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
  onLongPress,
  onBackdropClose,
  children,
}: Props) {
  const mobile = useIslandMobileViewport();
  const modalActive = isExpanded && showExpandBackdrop;
  useIslandBodyScrollLock(modalActive, mobile);
  useIslandFocusTrap({
    containerRef: islandRef,
    isExpanded,
    expandedMode,
    trapFocus: modalActive && mobile,
    restoreFocus: modalActive,
  });

  const shellTransition = getFluidShellTransition(reducedMotion);
  const shellWidth = resolveIslandShellWidth({
    expandedMode,
    hoverWidened: false,
    hasNotificationActivity,
    desktop: !mobile,
    hasCompactContent,
  });
  const dragY = useMotionValue(0);
  const dragScale = useTransform(dragY, [0, 120], [1, 0.972]);
  const glowClass = islandAmbientGlowClass(tone, glowVariant);
  const [pressActive, setPressActive] = useState(false);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressStartRef = useRef<{ x: number; y: number } | null>(null);
  const suppressNextClickRef = useRef(false);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressStartRef.current = null;
  };

  useEffect(() => {
    if (!isExpanded) dragY.set(0);
    if (isExpanded) clearLongPress();
  }, [isExpanded, dragY]);

  useEffect(() => clearLongPress, []);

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
          if (!expandedMorph && e.button === 0) {
            setPressActive(true);
            if (onLongPress) {
              clearLongPress();
              longPressStartRef.current = { x: e.clientX, y: e.clientY };
              longPressTimerRef.current = window.setTimeout(() => {
                longPressTimerRef.current = null;
                longPressStartRef.current = null;
                suppressNextClickRef.current = true;
                setPressActive(false);
                onLongPress();
              }, LONG_PRESS_MS);
            }
          }
        }}
        onPointerMove={(e) => {
          const start = longPressStartRef.current;
          if (!start) return;
          if (
            Math.hypot(e.clientX - start.x, e.clientY - start.y) > LONG_PRESS_MOVE_PX
          ) {
            clearLongPress();
          }
        }}
        onPointerUp={() => {
          clearLongPress();
          setPressActive(false);
        }}
        onPointerCancel={() => {
          clearLongPress();
          setPressActive(false);
        }}
        onClickCapture={(e) => {
          if (!suppressNextClickRef.current) return;
          suppressNextClickRef.current = false;
          e.preventDefault();
          e.stopPropagation();
        }}
        onPointerLeave={(e) => {
          clearLongPress();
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
          ...islandShellCornerRadii(expandedMorph),
        }}
        transition={{
          width: shellTransition,
          height: shellTransition,
          borderTopLeftRadius: shellTransition,
          borderTopRightRadius: shellTransition,
          borderBottomLeftRadius: shellTransition,
          borderBottomRightRadius: shellTransition,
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
        <IslandWeatherCanvas
          lightSurface={tone === "night"}
          reducedMotion={reducedMotion}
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