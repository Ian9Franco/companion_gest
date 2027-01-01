"use client";

import type { ReactNode } from "react";
import { useRef, useEffect, useState } from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useDragControls,
  useMotionValue,
  useTransform,
  type PanInfo,
} from "framer-motion";
import { shouldCollapseIslandByDrag } from "@/lib/dynamicIsland/islandCollapseGesture";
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
import { getFluidShellTransition, MOTION_SPRINGS } from "@/lib/motion/presets";
import { IslandCollapseHandle } from "./IslandCollapseHandle";
import { IslandRippleAura, type RippleTone } from "@/components/ui/ripple-pulse-loader";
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
  spotifySplit?: boolean;
  satellite?: ReactNode;
  children: ReactNode;
};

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
  spotifySplit = false,
  satellite = null,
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
  const splitLayout = spotifySplit && !isExpanded;
  const shellWidth = resolveIslandShellWidth({
    expandedMode,
    hoverWidened: false,
    hasNotificationActivity,
    desktop: !mobile,
    hasCompactContent,
    spotifySplit: splitLayout,
  });
  const [spotifyMorph, setSpotifyMorph] = useState(false);
  useEffect(() => {
    if (expandedMode !== "spotify") return;
    const on = window.setTimeout(() => setSpotifyMorph(true), 0);
    const id = window.setTimeout(() => setSpotifyMorph(false), 520);
    return () => {
      window.clearTimeout(on);
      window.clearTimeout(id);
    };
  }, [expandedMode]);
  const dragControls = useDragControls();
  const dragY = useMotionValue(0);
  const dragScale = useTransform(dragY, [0, -120], [1, 0.972]);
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
    if (shouldCollapseIslandByDrag(info.offset.y, info.velocity.y)) {
      onBackdropClose();
    }
    if (!reducedMotion) {
      void animate(dragY, 0, MOTION_SPRINGS.islandDragSnap);
    } else {
      dragY.set(0);
    }
  };

  const expandedMorph = isExpanded;

  const shellTransitionActive =
    expandedMode === "spotify" && !reducedMotion ? MOTION_SPRINGS.islandSquish : shellTransition;

  return (
    <div
      ref={islandRef}
      data-dynamic-island-anchor
      className={`relative z-20 mx-auto w-full max-w-xl min-w-0 shrink-0 ${
        splitLayout ? "flex h-11 items-start justify-center gap-2.5" : "h-11"
      }`}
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
      {activityPulseKey > 0 && !reducedMotion ? (
        <div
          aria-hidden="true"
          className={`pointer-events-none ${
            splitLayout ? "absolute left-1/2 top-0" : "absolute left-1/2 top-0"
          } z-10 -translate-x-1/2`}
          style={{
            width: shellWidth,
            height: expandedMorph
              ? Math.max(COMPACT_HEIGHT_PX, expandedContentHeight)
              : COMPACT_HEIGHT_PX,
            borderRadius: expandedMorph ? 32 : 22,
            maxWidth: "calc(100vw - 1.25rem)",
          }}
        >
          <IslandRippleAura
            pulseKey={activityPulseKey}
            tone={
              (glowVariant === "notification"
                ? "info"
                : glowVariant === "success"
                  ? "success"
                  : glowVariant === "meta"
                    ? "warning"
                    : "accent") satisfies RippleTone
            }
            waves={3}
          />
        </div>
      ) : null}
      <motion.div
        layoutRoot
        layout={splitLayout ? "position" : false}
        initial={false}
        style={{
          x: splitLayout ? 0 : "-50%",
          y: dragY,
          scale:
            spotifyMorph && !reducedMotion
              ? 1
              : isExpanded && !reducedMotion
                ? dragScale
                : 1,
          boxShadow: pillShadow,
        }}
        drag={isExpanded && !reducedMotion ? "y" : false}
        dragControls={dragControls}
        dragListener={false}
        dragConstraints={{ top: -140, bottom: 0 }}
        dragElastic={{ top: 0.32, bottom: 0.08 }}
        onDrag={(_event, info) => {
          dragY.set(info.offset.y);
        }}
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
          ...(spotifyMorph && !reducedMotion
            ? { scale: [1, 1.034, 0.976, 1] }
            : {}),
        }}
        transition={{
          width: shellTransitionActive,
          height: shellTransitionActive,
          borderTopLeftRadius: shellTransitionActive,
          borderTopRightRadius: shellTransitionActive,
          borderBottomLeftRadius: shellTransitionActive,
          borderBottomRightRadius: shellTransitionActive,
          scale: spotifyMorph ? MOTION_SPRINGS.islandSquish : undefined,
        }}
        className={`${
          splitLayout ? "relative" : "absolute left-1/2 top-0"
        } flex w-full max-w-[calc(100vw-1.25rem)] flex-col overflow-hidden origin-top will-change-[height,width] sm:max-w-[92%] lg:max-w-full ${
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
          className={`relative z-[1] flex w-full min-h-0 shrink-0 flex-col [transform:translateZ(0)] ${textPrimary}`}
        >
          {children}
          {isExpanded ? (
            <IslandCollapseHandle
              tone={tone}
              reducedMotion={reducedMotion}
              dragControls={dragControls}
              onCollapse={onBackdropClose}
            />
          ) : null}
        </div>
      </motion.div>
      <AnimatePresence>
        {splitLayout && satellite ? (
          <motion.div
            key="spotify-satellite-wrap"
            className="origin-left"
            initial={
              reducedMotion
                ? false
                : { opacity: 0, scale: 0.42, x: -28, filter: "blur(3px)" }
            }
            animate={{ opacity: 1, scale: 1, x: 0, filter: "blur(0px)" }}
            exit={
              reducedMotion
                ? { opacity: 0, scale: 0.5, x: -22 }
                : { opacity: 0, scale: 0.38, x: -32, filter: "blur(4px)" }
            }
            transition={MOTION_SPRINGS.islandSquish}
          >
            {satellite}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}