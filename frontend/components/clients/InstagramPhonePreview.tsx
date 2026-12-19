"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { getFluidShellTransition } from "@/lib/motion/presets";

export type PhonePreviewMedia = {
  id: string;
  kind: "story" | "post";
  media_type?: string;
  permalink?: string;
  thumbnail_url?: string;
  media_url?: string;
  caption?: string;
  timestamp?: string;
};

export type OpenPhonePreviewPayload = {
  items: PhonePreviewMedia[];
  activeIndex: number;
  username: string;
  profileUrl: string;
};

export const IG_PHONE_OPEN_EVENT = "companion:ig-phone-open";

export function openInstagramPhonePreview(payload: OpenPhonePreviewPayload): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<OpenPhonePreviewPayload>(IG_PHONE_OPEN_EVENT, { detail: payload }));
}

export function isVideoMediaUrl(item: { media_url?: string; media_type?: string }): boolean {
  const url = (item.media_url ?? "").toLowerCase();
  const type = (item.media_type ?? "").toLowerCase();
  if (url.includes(".mp4") || url.includes(".mov") || url.includes("video")) return true;
  return type === "video" || type === "reel" || type === "reels";
}

const EDGE_PAD = 14;
const PHONE_WIDTH = 312;

/**
 * Reproductor flotante global de Instagram con forma de teléfono, persistente entre secciones.
 * Arrastrable con inercia y rebote elástico + deformación "squish" en los bordes
 * (misma física que FloatingMediaPlayer de YouTube).
 */
export function GlobalInstagramPhonePreview() {
  const reducedMotion = useReducedMotion();
  const [payload, setPayload] = useState<OpenPhonePreviewPayload | null>(null);
  const [muted, setMuted] = useState(true);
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

  const stopMomentum = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const triggerSquish = useCallback(
    (axis: "x" | "y" | "both", intensity = 1) => {
      if (reducedMotion) return;
      const clamped = Math.max(0.45, Math.min(1.25, intensity));
      const sx = axis === "x" ? 1 - 0.12 * clamped : axis === "y" ? 1 + 0.09 * clamped : 0.94;
      const sy = axis === "y" ? 1 - 0.12 * clamped : axis === "x" ? 1 + 0.09 * clamped : 0.94;
      scaleX.set(sx);
      scaleY.set(sy);
      animate(scaleX, 1, { type: "spring", stiffness: 460, damping: 14, mass: 0.75 });
      animate(scaleY, 1, { type: "spring", stiffness: 460, damping: 14, mass: 0.75 });
    },
    [reducedMotion, scaleX, scaleY],
  );

  const getBounds = useCallback(() => {
    const el = playerRef.current;
    const w = el?.offsetWidth || PHONE_WIDTH;
    const h = el?.offsetHeight || 560;
    const maxX = Math.max(EDGE_PAD, window.innerWidth - w - EDGE_PAD);
    const maxY = Math.max(EDGE_PAD, window.innerHeight - h - EDGE_PAD);
    return { minX: EDGE_PAD, maxX, minY: EDGE_PAD, maxY };
  }, []);

  useEffect(() => {
    const onOpen = (e: Event) => {
      const detail = (e as CustomEvent<OpenPhonePreviewPayload>).detail;
      if (!detail?.items?.length) return;
      const wasClosed = payload === null;
      setPayload(detail);
      if (wasClosed) {
        stopMomentum();
        const initX = Math.max(EDGE_PAD, window.innerWidth - PHONE_WIDTH - 20);
        const initY = Math.max(EDGE_PAD, 80);
        x.set(initX);
        y.set(initY);
        window.setTimeout(() => triggerSquish("both", 0.7), 30);
      }
    };
    window.addEventListener(IG_PHONE_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(IG_PHONE_OPEN_EVENT, onOpen);
  }, [payload, stopMomentum, triggerSquish, x, y]);

  useEffect(() => () => stopMomentum(), [stopMomentum]);

  useEffect(() => {
    if (!payload) return;
    const onResize = () => {
      const { minX, maxX, minY, maxY } = getBounds();
      x.set(Math.min(maxX, Math.max(minX, x.get())));
      y.set(Math.min(maxY, Math.max(minY, y.get())));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [payload, getBounds, x, y]);

  const startMomentum = useCallback(() => {
    stopMomentum();
    let prevTime = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.032, (now - prevTime) / 1000);
      prevTime = now;
      const { minX, maxX, minY, maxY } = getBounds();
      let nx = x.get() + velocityRef.current.vx * dt;
      let ny = y.get() + velocityRef.current.vy * dt;
      let hitX = false;
      let hitY = false;

      if (nx < minX) {
        nx = minX;
        velocityRef.current.vx = -velocityRef.current.vx * 0.62;
        hitX = true;
      } else if (nx > maxX) {
        nx = maxX;
        velocityRef.current.vx = -velocityRef.current.vx * 0.62;
        hitX = true;
      }
      if (ny < minY) {
        ny = minY;
        velocityRef.current.vy = -velocityRef.current.vy * 0.62;
        hitY = true;
      } else if (ny > maxY) {
        ny = maxY;
        velocityRef.current.vy = -velocityRef.current.vy * 0.62;
        hitY = true;
      }

      if (hitX || hitY) {
        const speed = Math.hypot(velocityRef.current.vx, velocityRef.current.vy);
        triggerSquish(hitX && hitY ? "both" : hitX ? "x" : "y", speed / 900);
      }

      const friction = Math.pow(0.06, dt);
      velocityRef.current.vx *= friction;
      velocityRef.current.vy *= friction;
      x.set(nx);
      y.set(ny);

      if (Math.hypot(velocityRef.current.vx, velocityRef.current.vy) > 22) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        rafRef.current = null;
        animate(rotate, 0, { type: "spring", stiffness: 360, damping: 24 });
      }
    };
    rafRef.current = window.requestAnimationFrame(step);
  }, [getBounds, rotate, stopMomentum, triggerSquish, x, y]);

  const onHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button, a")) return;
    e.preventDefault();
    stopMomentum();
    setDragging(true);
    const now = performance.now();
    dragOriginRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      startX: x.get(),
      startY: y.get(),
      lastX: x.get(),
      lastY: y.get(),
      lastTime: now,
    };
    velocityRef.current = { vx: 0, vy: 0 };

    const onMove = (ev: PointerEvent) => {
      const origin = dragOriginRef.current;
      const nx = origin.startX + (ev.clientX - origin.pointerX);
      const ny = origin.startY + (ev.clientY - origin.pointerY);
      const t = performance.now();
      const dt = Math.max(0.008, (t - origin.lastTime) / 1000);
      velocityRef.current = {
        vx: (nx - origin.lastX) / dt,
        vy: (ny - origin.lastY) / dt,
      };
      origin.lastX = nx;
      origin.lastY = ny;
      origin.lastTime = t;
      x.set(nx);
      y.set(ny);
      if (!reducedMotion) {
        rotate.set(Math.max(-3.5, Math.min(3.5, velocityRef.current.vx / 480)));
      }
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      setDragging(false);
      startMomentum();
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const active = payload ? payload.items[payload.activeIndex] ?? null : null;
  const isVideo = active ? isVideoMediaUrl(active) : false;
  const hasPrev = Boolean(payload && payload.activeIndex > 0);
  const hasNext = Boolean(payload && payload.activeIndex < payload.items.length - 1);
  const transition = getFluidShellTransition(reducedMotion);

  return (
    <AnimatePresence>
      {payload && active ? (
        <motion.aside
          ref={playerRef}
          key="ig-global-phone-preview"
          style={{ x, y, scaleX, scaleY, rotate, width: PHONE_WIDTH }}
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9 }}
          animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9 }}
          transition={transition}
          role="dialog"
          aria-label={`Vista previa de @${payload.username}`}
          className={`fixed left-0 top-0 z-[115] flex h-[min(78dvh,36.5rem)] flex-col overflow-hidden rounded-[2.6rem] border-[6px] border-[#1f1f22] bg-[#0a0a0c] text-white shadow-[0_32px_70px_-16px_rgba(0,0,0,0.68),inset_0_0_0_1px_rgba(255,255,255,0.18)] will-change-transform ${
            dragging ? "select-none" : ""
          }`}
        >
          {/* Dynamic Island notch + barras de progreso para historias */}
          <div
            onPointerDown={onHeaderPointerDown}
            className={`relative z-20 shrink-0 bg-gradient-to-b from-black/90 via-black/55 to-transparent px-4 pb-3 pt-2.5 ${
              dragging ? "cursor-grabbing" : "cursor-grab"
            }`}
          >
            <div className="mx-auto mb-2.5 h-[18px] w-24 rounded-full bg-black ring-1 ring-white/15" aria-hidden />

            {payload.items.length > 1 ? (
              <div className="mb-2.5 flex gap-1">
                {payload.items.slice(0, 12).map((item, i) => (
                  <span
                    key={item.id}
                    className={`h-[2.5px] flex-1 rounded-full transition-colors ${
                      i === payload.activeIndex
                        ? "bg-white"
                        : i < payload.activeIndex
                          ? "bg-white/60"
                          : "bg-white/25"
                    }`}
                  />
                ))}
              </div>
            ) : null}

            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-extrabold tracking-tight">@{payload.username}</p>
                <p className="text-[10px] font-medium text-white/70">
                  {active.kind === "story" ? "Historia" : active.media_type || "Publicación"}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {isVideo ? (
                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    aria-label={muted ? "Activar sonido" : "Silenciar"}
                    className="grid size-7 cursor-pointer place-items-center rounded-full bg-white/15 backdrop-blur-sm hover:bg-white/25"
                  >
                    {muted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
                  </button>
                ) : null}
                <a
                  href={active.permalink || payload.profileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Abrir en Instagram"
                  title="Abrir en Instagram"
                  className="grid size-7 place-items-center rounded-full bg-white/15 backdrop-blur-sm hover:bg-white/25"
                >
                  <ExternalLink className="size-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setPayload(null)}
                  aria-label="Cerrar reproductor"
                  className="grid size-7 cursor-pointer place-items-center rounded-full bg-white/15 backdrop-blur-sm hover:bg-white/25"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Media */}
          <div className="relative -mt-12 flex min-h-0 flex-1 items-center justify-center bg-black">
            {isVideo && active.media_url ? (
              <video
                key={active.id}
                src={active.media_url}
                poster={active.thumbnail_url}
                autoPlay
                loop
                playsInline
                muted={muted}
                controls
                className="max-h-full max-w-full object-contain"
              />
            ) : active.media_url || active.thumbnail_url ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                key={active.id}
                src={active.thumbnail_url || active.media_url}
                alt={active.caption?.slice(0, 80) || "Publicación de Instagram"}
                draggable={false}
                className="max-h-full max-w-full select-none object-contain"
              />
            ) : (
              <p className="px-4 text-center text-xs text-white/70">Vista previa no disponible.</p>
            )}

            {hasPrev ? (
              <button
                type="button"
                onClick={() =>
                  setPayload((cur) => (cur ? { ...cur, activeIndex: cur.activeIndex - 1 } : null))
                }
                aria-label="Anterior"
                className="absolute left-2 top-1/2 grid size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-black/55 text-white backdrop-blur-sm hover:bg-black/80"
              >
                <ChevronLeft className="size-4" />
              </button>
            ) : null}
            {hasNext ? (
              <button
                type="button"
                onClick={() =>
                  setPayload((cur) => (cur ? { ...cur, activeIndex: cur.activeIndex + 1 } : null))
                }
                aria-label="Siguiente"
                className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-black/55 text-white backdrop-blur-sm hover:bg-black/80"
              >
                <ChevronRight className="size-4" />
              </button>
            ) : null}
          </div>

          {/* Caption + Home indicator */}
          <div className="shrink-0 bg-gradient-to-t from-black/95 via-black/75 to-transparent px-4 pb-2.5 pt-3">
            {active.caption ? (
              <p className="mb-2.5 line-clamp-3 text-[11px] leading-snug text-white/90">
                {active.caption}
              </p>
            ) : (
              <p className="mb-2 text-[10px] text-white/55">
                {payload.activeIndex + 1} / {payload.items.length}
              </p>
            )}
            <div className="mx-auto h-1 w-24 rounded-full bg-white/35" aria-hidden />
          </div>
        </motion.aside>
      ) : null}
    </AnimatePresence>
  );
}
