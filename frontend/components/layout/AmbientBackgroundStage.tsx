"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { MOTION_EASING, useSurfaceMotion } from "@/lib/motion/presets";
import { AsciiLiquidBackdrop } from "./AsciiLiquidBackdrop";
import { ThemeFerrofluidBackground } from "./ThemeFerrofluidBackground";

interface AmbientBackgroundStageProps {
  isAsciiLiquid: boolean;
  paused?: boolean;
}

/**
 * Escenario animado que realiza un crossfade fluido entre los fondos
 * Ferrofluido y Agua ASCII sin desmontar abruptamente ni dejar frames vacíos.
 * Adapta su física al perfil activo (Sólido, Liquid Glass o reduced-motion).
 */
export function AmbientBackgroundStage({
  isAsciiLiquid,
  paused = false,
}: AmbientBackgroundStageProps) {
  const surfaceMotion = useSurfaceMotion();
  const modeKey = isAsciiLiquid ? "ascii-liquid" : "ferrofluid";
  const [transitionState, setTransitionState] = useState({ mode: modeKey, pulseSeq: 0 });
  if (transitionState.mode !== modeKey) {
    setTransitionState({ mode: modeKey, pulseSeq: transitionState.pulseSeq + 1 });
  }
  const pulseSeq = transitionState.pulseSeq;

  const isReduced = surfaceMotion.isReduced;
  const isLiquid = surfaceMotion.isLiquid;

  const duration = isReduced ? 0.12 : isLiquid ? 0.85 : 0.58;
  const enterScale = isReduced ? 1 : isLiquid ? 1.055 : 1.035;
  const exitScale = isReduced ? 1 : isLiquid ? 0.965 : 0.98;
  const enterBlur = isReduced ? "blur(0px)" : isLiquid ? "blur(16px)" : "blur(8px)";
  const exitBlur = isReduced ? "blur(0px)" : isLiquid ? "blur(14px)" : "blur(6px)";

  const transition = {
    duration,
    ease: MOTION_EASING.editorial,
  };

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      <AnimatePresence mode="sync" initial={false}>
        <motion.div
          key={modeKey}
          initial={
            isReduced
              ? { opacity: 0 }
              : { opacity: 0, scale: enterScale, filter: enterBlur }
          }
          animate={
            isReduced
              ? { opacity: 1 }
              : { opacity: 1, scale: 1, filter: "blur(0px)" }
          }
          exit={
            isReduced
              ? { opacity: 0 }
              : { opacity: 0, scale: exitScale, filter: exitBlur }
          }
          transition={transition}
          className="absolute inset-0 will-change-[opacity,transform,filter]"
        >
          {isAsciiLiquid ? (
            <AsciiLiquidBackdrop paused={paused} />
          ) : (
            <ThemeFerrofluidBackground paused={paused} />
          )}
        </motion.div>
      </AnimatePresence>

      {/* Onda expansiva radial solo al alternar (nunca en el primer render) */}
      <AnimatePresence>
        {!isReduced && pulseSeq > 0 ? (
          <motion.div
            key={`bg-pulse-${pulseSeq}`}
            initial={{ opacity: isLiquid ? 0.42 : 0.28, scale: 0.18 }}
            animate={{ opacity: 0, scale: isLiquid ? 2.45 : 2.1 }}
            exit={{ opacity: 0 }}
            transition={{
              duration: isLiquid ? 0.95 : 0.68,
              ease: MOTION_EASING.editorial,
            }}
            onAnimationComplete={() => {
              /* se desmonta solo vía AnimatePresence */
            }}
            className="pointer-events-none absolute left-1/2 top-0 h-[78vmax] w-[78vmax] -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              background: isLiquid
                ? "radial-gradient(circle, color-mix(in srgb, var(--ui-accent) 26%, transparent) 0%, color-mix(in srgb, var(--ui-accent) 8%, transparent) 46%, transparent 72%)"
                : "radial-gradient(circle, color-mix(in srgb, var(--ui-accent) 18%, transparent) 0%, transparent 66%)",
              border: isLiquid
                ? "1px solid color-mix(in srgb, var(--ui-accent) 32%, transparent)"
                : "1px solid color-mix(in srgb, var(--ui-accent) 20%, transparent)",
            }}
          />
        ) : null}
      </AnimatePresence>
    </div>
  );
}
