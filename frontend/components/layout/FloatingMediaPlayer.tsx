"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
} from "framer-motion";
import {
  ExternalLink,
  GripHorizontal,
  Maximize2,
  Minimize2,
  Play,
  Shrink,
  X,
} from "lucide-react";
import { useAppStore } from "@/lib/store";
import { getYouTubeEmbedUrl } from "@/lib/youtube";
import { MOTION_SPRINGS } from "@/lib/motion/presets";

const EDGE_PAD = 14;
const COMPACT_WIDTH = 344;
const EXPANDED_WIDTH = 468;
const PILL_WIDTH = 264;

/**
 * Mini reproductor flotante de YouTube persistente entre secciones.
 * Se puede arrastrar libremente por toda la pantalla y al chocar contra
 * los bordes rebota con física elástica y deformación "squish" (squash & stretch).
 */
export function FloatingMediaPlayer() {
  const { floatingVideo, closeFloatingVideo } = useAppStore();
  const [minimized, setMinimized] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [dragging, setDragging] = useState(false);

  const playerRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const velocityRef = useRef({ vx: 0, vy: 0 });
  const dragOriginRef = useRef({
    pointerX: 0,
    pointerY: 0,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
  });

  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const scaleX = useMotionValue(1);
  const scaleY = useMotionValue(1);
  const rotate = useMotionValue(0);

  const currentWidth = minimized
    ? PILL_WIDTH
    : expanded
    ? EXPANDED_WIDTH
    : COMPACT_WIDTH;

  const stopMomentum = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  /** Dispara la deformación elástica tipo gelatina (squish) al chocar con un borde */
  const triggerSquish = useCallback(
    (axis: "x" | "y" | "both", intensity = 1) => {
      const clamped = Math.max(0.45, Math.min(1.25, intensity));
      const sx = axis === "x" ? 1 - 0.16 * clamped : axis === "y" ? 1 + 0.13 * clamped : 0.9;
      const sy = axis === "y" ? 1 - 0.16 * clamped : axis === "x" ? 1 + 0.13 * clamped : 0.9;

      scaleX.set(sx);
      scaleY.set(sy);
      animate(scaleX, 1, { type: "spring", stiffness: 480, damping: 13, mass: 0.75 });
      animate(scaleY, 1, { type: "spring", stiffness: 480, damping: 13, mass: 0.75 });
    },
    [scaleX, scaleY]
  );

  /** Devuelve los límites seguros del viewport usando dimensiones sin transformar (offsetWidth/Height) */
  const getBounds = useCallback(() => {
    const el = playerRef.current;
    const w = el?.offsetWidth || currentWidth;
    const h = el?.offsetHeight || (minimized ? 48 : Math.round((currentWidth * 9) / 16) + 42);
    const maxX = Math.max(EDGE_PAD, window.innerWidth - w - EDGE_PAD);
    const maxY = Math.max(EDGE_PAD, window.innerHeight - h - EDGE_PAD);
    return { minX: EDGE_PAD, maxX, minY: EDGE_PAD, maxY };
  }, [currentWidth, minimized]);

  // Posiciona el reproductor en la esquina inferior derecha al abrir un nuevo video
  useEffect(() => {
    if (!floatingVideo) return;
    stopMomentum();
    const w = COMPACT_WIDTH;
    const h = Math.round((w * 9) / 16) + 44;
    const initX = Math.max(EDGE_PAD, window.innerWidth - w - 20);
    const initY = Math.max(EDGE_PAD, window.innerHeight - h - 24);
    x.set(initX);
    y.set(initY);
    const t = window.setTimeout(() => {
      setMinimized(false);
      triggerSquish("both", 0.75);
    }, 30);
    return () => window.clearTimeout(t);
  }, [floatingVideo, stopMomentum, triggerSquish, x, y]);

  // Mantiene el reproductor dentro del viewport si cambia el tamaño de ventana o modo
  useEffect(() => {
    if (!floatingVideo) return;
    const clampToViewport = () => {
      const { minX, maxX, minY, maxY } = getBounds();
      const curX = x.get();
      const curY = y.get();
      const clampedX = Math.min(maxX, Math.max(minX, curX));
      const clampedY = Math.min(maxY, Math.max(minY, curY));
      if (clampedX !== curX) animate(x, clampedX, MOTION_SPRINGS.tactile);
      if (clampedY !== curY) animate(y, clampedY, MOTION_SPRINGS.tactile);
    };
    const timer = window.setTimeout(clampToViewport, 60);
    window.addEventListener("resize", clampToViewport);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", clampToViewport);
    };
  }, [floatingVideo, minimized, expanded, getBounds, x, y]);

  useEffect(() => stopMomentum, [stopMomentum]);

  /** Física de inercia + rebote contra bordes con squish elástico */
  const startMomentumBounce = useCallback(() => {
    stopMomentum();
    let vx = velocityRef.current.vx;
    let vy = velocityRef.current.vy;
    let bounceCount = 0;

    const step = () => {
      const { minX, maxX, minY, maxY } = getBounds();
      let nx = x.get() + vx;
      let ny = y.get() + vy;
      let hitX = false;
      let hitY = false;

      if (nx <= minX) {
        nx = minX;
        vx = Math.abs(vx) * 0.56;
        hitX = true;
      } else if (nx >= maxX) {
        nx = maxX;
        vx = -Math.abs(vx) * 0.56;
        hitX = true;
      }

      if (ny <= minY) {
        ny = minY;
        vy = Math.abs(vy) * 0.56;
        hitY = true;
      } else if (ny >= maxY) {
        ny = maxY;
        vy = -Math.abs(vy) * 0.56;
        hitY = true;
      }

      if (hitX || hitY) {
        bounceCount += 1;
        const impact = Math.min(1.2, (Math.hypot(vx, vy) + 4) / 14);
        if (hitX && hitY) triggerSquish("both", impact);
        else if (hitX) triggerSquish("x", impact);
        else triggerSquish("y", impact);
      }

      x.set(nx);
      y.set(ny);
      rotate.set(Math.max(-5, Math.min(5, vx * 0.25)));

      vx *= 0.91;
      vy *= 0.91;

      if (Math.hypot(vx, vy) > 0.45 && bounceCount < 5) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        rafRef.current = null;
        animate(rotate, 0, { type: "spring", stiffness: 420, damping: 20 });
      }
    };

    if (Math.hypot(vx, vy) > 1.2) {
      rafRef.current = window.requestAnimationFrame(step);
    } else {
      // Incluso al soltar suave cerca de un borde, encuadra con un mini squish táctil
      const { minX, maxX, minY, maxY } = getBounds();
      const cx = x.get();
      const cy = y.get();
      const clampedX = Math.min(maxX, Math.max(minX, cx));
      const clampedY = Math.min(maxY, Math.max(minY, cy));
      if (clampedX !== cx || clampedY !== cy) {
        animate(x, clampedX, MOTION_SPRINGS.tactile);
        animate(y, clampedY, MOTION_SPRINGS.tactile);
        triggerSquish(clampedX !== cx ? "x" : "y", 0.6);
      }
      animate(rotate, 0, { type: "spring", stiffness: 420, damping: 20 });
    }
  }, [getBounds, rotate, stopMomentum, triggerSquish, x, y]);

  const handleDragPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button, a")) return;
    e.preventDefault();
    stopMomentum();
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);

    const now = performance.now();
    dragOriginRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      startX: x.get(),
      startY: y.get(),
      lastX: e.clientX,
      lastY: e.clientY,
      lastTime: now,
    };
    velocityRef.current = { vx: 0, vy: 0 };
  };

  const handleDragPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const now = performance.now();
    const dt = Math.max(8, now - dragOriginRef.current.lastTime);
    const dx = e.clientX - dragOriginRef.current.lastX;
    const dy = e.clientY - dragOriginRef.current.lastY;

    // Velocidad suavizada y acotada en px/frame (~16ms) para evitar picos extremos
    const rawVx = Math.max(-36, Math.min(36, (dx / dt) * 16));
    const rawVy = Math.max(-36, Math.min(36, (dy / dt) * 16));
    velocityRef.current = {
      vx: Math.max(-36, Math.min(36, velocityRef.current.vx * 0.45 + rawVx * 0.55)),
      vy: Math.max(-36, Math.min(36, velocityRef.current.vy * 0.45 + rawVy * 0.55)),
    };
    dragOriginRef.current.lastX = e.clientX;
    dragOriginRef.current.lastY = e.clientY;
    dragOriginRef.current.lastTime = now;

    const targetX = dragOriginRef.current.startX + (e.clientX - dragOriginRef.current.pointerX);
    const targetY = dragOriginRef.current.startY + (e.clientY - dragOriginRef.current.pointerY);
    const { minX, maxX, minY, maxY } = getBounds();

    // Efecto elástico ("rubber band") si empujás contra el borde mientras arrastrás
    let boundedX = targetX;
    let boundedY = targetY;
    let pushX = 0;
    let pushY = 0;

    if (targetX < minX) {
      pushX = minX - targetX;
      boundedX = minX - Math.min(20, pushX * 0.25);
    } else if (targetX > maxX) {
      pushX = targetX - maxX;
      boundedX = maxX + Math.min(20, pushX * 0.25);
    }

    if (targetY < minY) {
      pushY = minY - targetY;
      boundedY = minY - Math.min(20, pushY * 0.25);
    } else if (targetY > maxY) {
      pushY = targetY - maxY;
      boundedY = maxY + Math.min(20, pushY * 0.25);
    }

    x.set(boundedX);
    y.set(boundedY);
    rotate.set(Math.max(-6, Math.min(6, velocityRef.current.vx * 0.35)));

    if (pushX > 2) {
      const ratio = Math.min(0.14, pushX / 220);
      scaleX.set(1 - ratio);
      scaleY.set(1 + ratio * 0.8);
    } else if (pushY > 2) {
      const ratio = Math.min(0.14, pushY / 220);
      scaleY.set(1 - ratio);
      scaleX.set(1 + ratio * 0.8);
    } else {
      scaleX.set(1);
      scaleY.set(1);
    }
  };

  const handleDragPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    setDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    startMomentumBounce();
  };

  return (
    <AnimatePresence>
      {floatingVideo && (
        <motion.div
          ref={playerRef}
          key={floatingVideo.videoId}
          initial={{ opacity: 0, scale: 0.72 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.75 }}
          transition={MOTION_SPRINGS.tactile}
          style={{
            x,
            y,
            scaleX,
            scaleY,
            rotate,
            width: currentWidth,
            transformOrigin: "center center",
          }}
          className="fixed top-0 left-0 z-[85] max-w-[calc(100vw-28px)] rounded-[20px] overflow-hidden bg-[#141413] text-[#FAF8F3] border border-white/15 shadow-[0_22px_50px_-14px_rgba(0,0,0,0.62)] select-none print:hidden"
        >
          {/* Barra superior arrastrable (`touch-none` evita pull-to-refresh o gestos del navegador al lanzar) */}
          <div
            onPointerDown={handleDragPointerDown}
            onPointerMove={handleDragPointerMove}
            onPointerUp={handleDragPointerUp}
            onPointerCancel={handleDragPointerUp}
            title="Arrastrá para mover (soltá con impulso para rebotar)"
            className={`touch-none flex items-center justify-between gap-2 px-3 py-2 bg-[#1B1B1E] border-b border-white/10 ${
              dragging ? "cursor-grabbing" : "cursor-grab"
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-5 h-5 rounded-md bg-[#EF4444] text-white flex items-center justify-center shrink-0">
                <Play className="w-2.5 h-2.5 fill-current" />
              </span>
              <GripHorizontal className="w-3.5 h-3.5 text-white/45 shrink-0" />
              <span className="text-[11px] font-bold truncate text-white/95">
                {floatingVideo.title}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <a
                href={floatingVideo.url}
                target="_blank"
                rel="noreferrer"
                title="Abrir en YouTube"
                className="w-6 h-6 rounded-lg hover:bg-white/15 flex items-center justify-center text-white/75 hover:text-white transition-colors"
              >
                <ExternalLink className="w-3 h-3" />
              </a>
              {!minimized && (
                <button
                  type="button"
                  onClick={() => {
                    setExpanded((v) => !v);
                    triggerSquish("both", 0.55);
                  }}
                  title={expanded ? "Tamaño compacto" : "Agrandar reproductor"}
                  className="w-6 h-6 rounded-lg hover:bg-white/15 flex items-center justify-center text-white/75 hover:text-white transition-colors cursor-pointer"
                >
                  {expanded ? (
                    <Shrink className="w-3 h-3" />
                  ) : (
                    <Maximize2 className="w-3 h-3" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMinimized((v) => !v);
                  triggerSquish("y", 0.65);
                }}
                title={minimized ? "Mostrar video" : "Minimizar (sigue sonando)"}
                className="w-6 h-6 rounded-lg hover:bg-white/15 flex items-center justify-center text-white/75 hover:text-white transition-colors cursor-pointer"
              >
                {minimized ? (
                  <Maximize2 className="w-3 h-3" />
                ) : (
                  <Minimize2 className="w-3 h-3" />
                )}
              </button>
              <button
                type="button"
                onClick={closeFloatingVideo}
                title="Cerrar reproductor"
                className="w-6 h-6 rounded-lg hover:bg-[#EF4444]/85 flex items-center justify-center text-white/75 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Iframe de YouTube (se mantiene montado al minimizar para que el audio no se corte) */}
          <div
            className={`relative w-full bg-black transition-all duration-200 ${
              minimized ? "h-0 overflow-hidden" : "aspect-video"
            }`}
          >
            <iframe
              src={getYouTubeEmbedUrl(floatingVideo.videoId, true)}
              title={floatingVideo.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              className={`w-full h-full border-0 ${dragging ? "pointer-events-none" : ""}`}
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
