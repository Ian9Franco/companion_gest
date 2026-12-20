"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { ShareInstagramMediaButton } from "@/components/clients/ShareInstagramMediaButton";

export type PhonePreviewMedia = {
  id: string;
  kind: "story" | "post";
  media_type?: string;
  permalink?: string;
  thumbnail_url?: string;
  media_url?: string;
  /** URLs ordenadas si la publicación es un carrusel (auto-avance cada 2s). */
  media_urls?: string[];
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
  window.dispatchEvent(
    new CustomEvent<OpenPhonePreviewPayload>(IG_PHONE_OPEN_EVENT, { detail: payload }),
  );
}

export function isVideoMediaUrl(item: { media_url?: string; media_type?: string }): boolean {
  const url = (item.media_url ?? "").toLowerCase();
  const type = (item.media_type ?? "").toLowerCase();
  if (url.includes(".mp4") || url.includes(".mov") || url.includes("video")) return true;
  return type === "video" || type === "reel" || type === "reels";
}

const BADGE_WIDTH = 312;
const EYELET_OFFSET_Y = 22;
const REST_CORD_LENGTH = 72;
const ANCHOR_SPREAD_X = 24;
const RIGHT_MARGIN = 40;

function formatBadgeDate(iso?: string): string {
  if (!iso) return "HOY";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "IG";
  return d
    .toLocaleDateString("es-AR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })
    .toUpperCase();
}

function formatBadgeTime(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("es-AR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function shortMediaLabel(item: PhonePreviewMedia): string {
  if (item.kind === "story") return "HISTORIA";
  const t = (item.media_type ?? "POST").toUpperCase();
  if (t.includes("REEL")) return "REEL";
  if (t.includes("VIDEO")) return "VIDEO";
  if (t.includes("CAROUSEL") || t.includes("SIDECAR")) return "CARRUSEL";
  return "POST";
}

/** Mini código de barras decorativo (estilo ticket/pase de evento). */
function TicketBarcode({ seed }: { seed: string }) {
  const bars = Array.from({ length: 24 }, (_, i) => {
    const code = seed.charCodeAt(i % Math.max(1, seed.length)) || 42;
    const width = ((code + i * 7) % 3) === 0 ? 3 : ((code + i) % 2) === 0 ? 2 : 1;
    const gap = ((code + i * 3) % 4) === 0 ? 3 : 2;
    return { width, gap };
  });

  return (
    <div className="flex h-6 items-stretch" aria-hidden>
      {bars.map((bar, i) => (
        <span
          key={i}
          className="bg-[var(--text-primary)]"
          style={{ width: bar.width, marginRight: bar.gap }}
        />
      ))}
    </div>
  );
}

/**
 * Vista previa colgante global (estilo ticket/lanyard anclado al header).
 * - Cae desde arriba con rebote elástico al abrir una historia, post o reel.
 * - Dos cordones SVG dinámicos la mantienen unida al borde superior.
 * - Arrastrable hacia cualquier lado; al soltar oscila con gravedad y resorte hasta volver al centro.
 */
export function GlobalInstagramPhonePreview() {
  const reducedMotion = useReducedMotion();
  const [payload, setPayload] = useState<OpenPhonePreviewPayload | null>(null);
  const [muted, setMuted] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [anchorX, setAnchorX] = useState(1100);
  const [slideIndex, setSlideIndex] = useState(0);
  const [manualCarousel, setManualCarousel] = useState(false);

  const rafRef = useRef<number | null>(null);
  const isDraggingRef = useRef(false);
  const posRef = useRef({ x: 0, y: REST_CORD_LENGTH });
  const velRef = useRef({ vx: 0, vy: 0 });
  const angleRef = useRef(0);
  const angleVelRef = useRef(0);
  const dragOriginRef = useRef({
    pointerX: 0,
    pointerY: 0,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
  });

  // Posición del ojal relativa al punto de anclaje (anchorX, 0)
  const eyeletOffsetX = useMotionValue(0);
  const eyeletOffsetY = useMotionValue(REST_CORD_LENGTH);
  const rotate = useMotionValue(0);
  const anchorXMotion = useMotionValue(1100);

  // Coordenadas del contenedor del ticket en pantalla
  const badgeX = useTransform(
    [eyeletOffsetX, anchorXMotion],
    ([ox, ax]) => (ax as number) + (ox as number) - BADGE_WIDTH / 2,
  );
  const badgeY = useTransform(eyeletOffsetY, (oy) => oy - EYELET_OFFSET_Y);

  // Coordenadas absolutas de los cordones SVG
  const leftAnchorX = useTransform(anchorXMotion, (ax) => ax - ANCHOR_SPREAD_X);
  const rightAnchorX = useTransform(anchorXMotion, (ax) => ax + ANCHOR_SPREAD_X);
  const eyeletAbsX = useTransform(
    [eyeletOffsetX, anchorXMotion],
    ([ox, ax]) => (ax as number) + (ox as number),
  );
  const eyeletAbsY = useTransform(eyeletOffsetY, (oy) => oy - 4);
  const cordLeftPath = useTransform(
    [leftAnchorX, eyeletAbsX, eyeletAbsY],
    ([ax, ex, ey]) => {
      const a = ax as number;
      const x = ex as number;
      const y = ey as number;
      const cx = (a + x) / 2 - (x - a) * 0.08;
      const cy = Math.max(0, y * 0.45);
      return `M ${a} -4 Q ${cx} ${cy} ${x - 2} ${y}`;
    },
  );
  const cordRightPath = useTransform(
    [rightAnchorX, eyeletAbsX, eyeletAbsY],
    ([ax, ex, ey]) => {
      const a = ax as number;
      const x = ex as number;
      const y = ey as number;
      const cx = (a + x) / 2 + (a - x) * 0.08;
      const cy = Math.max(0, y * 0.45);
      return `M ${a} -4 Q ${cx} ${cy} ${x + 2} ${y}`;
    },
  );

  const computeAnchorX = useCallback(() => {
    if (typeof window === "undefined") return 1100;
    const minAnchor = BADGE_WIDTH / 2 + 16;
    const preferred = window.innerWidth - BADGE_WIDTH / 2 - RIGHT_MARGIN;
    return Math.max(minAnchor, preferred);
  }, []);

  const stopPhysics = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const runSpringSimulation = useCallback(() => {
    stopPhysics();
    if (reducedMotion) {
      posRef.current = { x: 0, y: REST_CORD_LENGTH };
      velRef.current = { vx: 0, vy: 0 };
      angleRef.current = 0;
      angleVelRef.current = 0;
      eyeletOffsetX.set(0);
      eyeletOffsetY.set(REST_CORD_LENGTH);
      rotate.set(0);
      return;
    }

    let lastTime = performance.now();
    const step = (now: number) => {
      if (isDraggingRef.current) {
        rafRef.current = null;
        return;
      }

      const dt = Math.min(0.032, (now - lastTime) / 1000);
      lastTime = now;

      // Resorte + gravedad hacia (0, REST_CORD_LENGTH)
      const stiffnessX = 24;
      const stiffnessY = 44;
      const dampingX = 4.0;
      const dampingY = 5.4;

      const forceX = -stiffnessX * posRef.current.x - dampingX * velRef.current.vx;
      const forceY =
        -stiffnessY * (posRef.current.y - REST_CORD_LENGTH) -
        dampingY * velRef.current.vy;

      velRef.current.vx += forceX * dt;
      velRef.current.vy += forceY * dt;
      posRef.current.x += velRef.current.vx * dt;
      posRef.current.y += velRef.current.vy * dt;

      // Impedir que se meta demasiado arriba fuera de pantalla tras un rebote fuerte
      if (posRef.current.y < 14 && velRef.current.vy < 0) {
        velRef.current.vy *= -0.35;
      }

      // Ángulo de péndulo realista alrededor del ojal
      const targetAngle = Math.max(
        -34,
        Math.min(
          34,
          -Math.atan2(posRef.current.x, Math.max(55, posRef.current.y)) *
            (180 / Math.PI) *
            0.72 +
            velRef.current.vx * 0.018,
        ),
      );
      const angleAccel = 75 * (targetAngle - angleRef.current) - 7.5 * angleVelRef.current;
      angleVelRef.current += angleAccel * dt;
      angleRef.current += angleVelRef.current * dt;

      eyeletOffsetX.set(posRef.current.x);
      eyeletOffsetY.set(posRef.current.y);
      rotate.set(angleRef.current);

      const settled =
        Math.abs(posRef.current.x) < 0.35 &&
        Math.abs(posRef.current.y - REST_CORD_LENGTH) < 0.35 &&
        Math.hypot(velRef.current.vx, velRef.current.vy) < 2 &&
        Math.abs(angleRef.current) < 0.25 &&
        Math.abs(angleVelRef.current) < 1;

      if (settled) {
        posRef.current = { x: 0, y: REST_CORD_LENGTH };
        velRef.current = { vx: 0, vy: 0 };
        angleRef.current = 0;
        angleVelRef.current = 0;
        eyeletOffsetX.set(0);
        eyeletOffsetY.set(REST_CORD_LENGTH);
        rotate.set(0);
        rafRef.current = null;
        return;
      }

      rafRef.current = window.requestAnimationFrame(step);
    };

    rafRef.current = window.requestAnimationFrame(step);
  }, [eyeletOffsetX, eyeletOffsetY, reducedMotion, rotate, stopPhysics]);

  const triggerDropBounce = useCallback(
    (bigDrop: boolean) => {
      if (reducedMotion) {
        posRef.current = { x: 0, y: REST_CORD_LENGTH };
        eyeletOffsetX.set(0);
        eyeletOffsetY.set(REST_CORD_LENGTH);
        rotate.set(0);
        return;
      }
      if (bigDrop) {
        posRef.current = { x: 26, y: -320 };
        velRef.current = { vx: -120, vy: 620 };
        angleRef.current = -10;
        angleVelRef.current = 24;
      } else {
        // Mini tirón cuando se cambia de publicación mientras ya está colgado
        velRef.current = {
          vx: velRef.current.vx + 95,
          vy: velRef.current.vy + 210,
        };
      }
      eyeletOffsetX.set(posRef.current.x);
      eyeletOffsetY.set(posRef.current.y);
      rotate.set(angleRef.current);
      runSpringSimulation();
    },
    [eyeletOffsetX, eyeletOffsetY, reducedMotion, rotate, runSpringSimulation],
  );

  useEffect(() => {
    const updateAnchor = () => {
      const next = computeAnchorX();
      setAnchorX(next);
      anchorXMotion.set(next);
    };
    updateAnchor();
    window.addEventListener("resize", updateAnchor);
    return () => window.removeEventListener("resize", updateAnchor);
  }, [anchorXMotion, computeAnchorX]);

  useEffect(() => {
    const onOpen = (e: Event) => {
      const detail = (e as CustomEvent<OpenPhonePreviewPayload>).detail;
      if (!detail?.items?.length) return;
      const nextAnchor = computeAnchorX();
      setAnchorX(nextAnchor);
      anchorXMotion.set(nextAnchor);
      const wasClosed = payload === null;
      setPayload(detail);
      triggerDropBounce(wasClosed);
    };
    window.addEventListener(IG_PHONE_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(IG_PHONE_OPEN_EVENT, onOpen);
  }, [anchorXMotion, computeAnchorX, payload, triggerDropBounce]);

  useEffect(() => () => stopPhysics(), [stopPhysics]);

  const onCordPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    stopPhysics();
    isDraggingRef.current = true;
    setDragging(true);

    const startPointerX = e.clientX;
    const startAnchorX = anchorXMotion.get();
    let lastX = startAnchorX;
    let lastT = performance.now();
    let vx = 0;

    const onMove = (ev: PointerEvent) => {
      const minA = BADGE_WIDTH / 2 + 12;
      const maxA = window.innerWidth - BADGE_WIDTH / 2 - 12;
      const nextA = Math.max(minA, Math.min(maxA, startAnchorX + (ev.clientX - startPointerX)));
      const now = performance.now();
      const dt = Math.max(0.008, (now - lastT) / 1000);
      vx = (nextA - lastX) / dt;
      lastX = nextA;
      lastT = now;

      setAnchorX(nextA);
      anchorXMotion.set(nextA);

      if (!reducedMotion) {
        const sway = Math.max(-18, Math.min(18, -vx * 0.015));
        angleRef.current = sway;
        rotate.set(sway);
      }
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      isDraggingRef.current = false;
      setDragging(false);
      // Queda agarrada en la nueva posición del header, solo con un balanceo sutil.
      velRef.current = { vx: Math.max(-600, Math.min(600, vx * 0.2)), vy: 0 };
      angleVelRef.current = Math.max(-120, Math.min(120, -vx * 0.12));
      runSpringSimulation();
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const onBadgePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest("button, a, video, [data-lanyard-anchor='true']")) return;
    e.preventDefault();
    stopPhysics();
    isDraggingRef.current = true;
    setDragging(true);

    const now = performance.now();
    dragOriginRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      startX: posRef.current.x,
      startY: posRef.current.y,
      lastX: posRef.current.x,
      lastY: posRef.current.y,
      lastTime: now,
    };
    velRef.current = { vx: 0, vy: 0 };

    const onMove = (ev: PointerEvent) => {
      const origin = dragOriginRef.current;
      const rawX = origin.startX + (ev.clientX - origin.pointerX);
      const rawY = origin.startY + (ev.clientY - origin.pointerY);

      // Permitir arrastrar libremente pero siempre sujeto desde arriba
      const maxPullLeft = -(anchorX - 48);
      const maxPullRight = window.innerWidth - anchorX - 48;
      const clampedX = Math.max(maxPullLeft, Math.min(maxPullRight, rawX));
      const clampedY = Math.max(24, Math.min(window.innerHeight - 140, rawY));

      const t = performance.now();
      const dt = Math.max(0.008, (t - origin.lastTime) / 1000);
      const vx = (clampedX - origin.lastX) / dt;
      const vy = (clampedY - origin.lastY) / dt;
      velRef.current = { vx, vy };
      origin.lastX = clampedX;
      origin.lastY = clampedY;
      origin.lastTime = t;

      posRef.current = { x: clampedX, y: clampedY };
      eyeletOffsetX.set(clampedX);
      eyeletOffsetY.set(clampedY);

      if (!reducedMotion) {
        const pullAngle = Math.max(
          -34,
          Math.min(
            34,
            -Math.atan2(clampedX, Math.max(55, clampedY)) * (180 / Math.PI) * 0.72 +
              Math.max(-8, Math.min(8, vx * 0.01)),
          ),
        );
        angleRef.current = pullAngle;
        rotate.set(pullAngle);
      }
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      isDraggingRef.current = false;
      setDragging(false);
      // Limitar velocidad máxima al soltar para que el péndulo se sienta físico y elegante
      velRef.current = {
        vx: Math.max(-1400, Math.min(1400, velRef.current.vx * 0.65)),
        vy: Math.max(-1000, Math.min(1000, velRef.current.vy * 0.65)),
      };
      runSpringSimulation();
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const active = payload ? payload.items[payload.activeIndex] ?? null : null;
  const carouselSlides =
    active?.media_urls && active.media_urls.length > 1 ? active.media_urls : [];
  const hasCarousel = carouselSlides.length > 1;
  const rawCarouselSlideUrl = hasCarousel
    ? carouselSlides[slideIndex % carouselSlides.length]
    : undefined;
  const isVideo = active
    ? isVideoMediaUrl({
        media_url: hasCarousel ? rawCarouselSlideUrl : active.media_url,
        media_type: hasCarousel ? undefined : active.media_type,
      })
    : false;
  const currentSlideUrl = hasCarousel
    ? rawCarouselSlideUrl
    : isVideo
      ? active?.media_url || active?.thumbnail_url
      : active?.thumbnail_url || active?.media_url;
  const hasPrev = Boolean(payload && payload.activeIndex > 0);
  const hasNext = Boolean(payload && payload.activeIndex < payload.items.length - 1);

  // Al cambiar de publicación, reiniciamos al slide 0 y reactivamos el auto-avance de 2s.
  useEffect(() => {
    setSlideIndex(0);
    setManualCarousel(false);
  }, [active?.id]);

  // Auto-avance del carrusel cada 2 segundos mientras el usuario no haya clickeado.
  useEffect(() => {
    if (!hasCarousel || manualCarousel || reducedMotion) return;
    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % carouselSlides.length);
    }, 2000);
    return () => window.clearInterval(timer);
  }, [hasCarousel, manualCarousel, carouselSlides.length, reducedMotion]);

  const goCarouselSlide = (nextIdx: number) => {
    if (!hasCarousel) return;
    setManualCarousel(true);
    setSlideIndex((nextIdx + carouselSlides.length) % carouselSlides.length);
  };

  return (
    <AnimatePresence>
      {payload && active ? (
        <div
          key="ig-global-lanyard-layer"
          className="pointer-events-none fixed inset-0 z-[115] overflow-hidden"
        >
          {/* Cordones SVG siempre agarrados al header */}
          <svg
            className="pointer-events-none fixed inset-0 h-full w-full"
            aria-hidden
          >
            {/* Sombra suave de los cordones */}
            <motion.path
              d={cordLeftPath}
              fill="none"
              stroke="rgba(0,0,0,0.22)"
              strokeWidth={4.5}
              strokeLinecap="round"
              style={{ translateY: 2 }}
            />
            <motion.path
              d={cordRightPath}
              fill="none"
              stroke="rgba(0,0,0,0.22)"
              strokeWidth={4.5}
              strokeLinecap="round"
              style={{ translateY: 2 }}
            />
            {/* Cordón izquierdo */}
            <motion.path
              d={cordLeftPath}
              fill="none"
              stroke="var(--text-primary, #1a1917)"
              strokeWidth={3.2}
              strokeLinecap="round"
            />
            {/* Cordón derecho */}
            <motion.path
              d={cordRightPath}
              fill="none"
              stroke="var(--text-primary, #1a1917)"
              strokeWidth={3.2}
              strokeLinecap="round"
            />
          </svg>

          {/* Ticket / Credencial colgante */}
          <motion.aside
            onPointerDown={onBadgePointerDown}
            style={{
              x: badgeX,
              y: badgeY,
              rotate,
              width: BADGE_WIDTH,
              transformOrigin: `50% ${EYELET_OFFSET_Y}px`,
            }}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: -420, transition: { duration: 0.24, ease: "easeIn" } }
            }
            role="dialog"
            aria-label={`Vista previa de @${payload.username}`}
            className={`pointer-events-auto fixed left-0 top-0 flex max-h-[calc(100dvh-100px)] flex-col rounded-[22px] bg-[var(--bg-surface,#F4F1EA)] text-[var(--text-primary,#171614)] shadow-[0_28px_60px_-14px_rgba(0,0,0,0.52),0_4px_12px_rgba(0,0,0,0.16)] ring-1 ring-[var(--border-subtle)] will-change-transform ${
              dragging ? "cursor-grabbing select-none" : "cursor-grab"
            }`}
          >
            {/* Ojal / argolla superior — arrastralo para mover el anclaje por todo el header */}
            <div
              data-lanyard-anchor="true"
              onPointerDown={onCordPointerDown}
              title="Arrastrá el cordón para moverla a lo largo del header"
              className="relative flex h-10 shrink-0 cursor-ew-resize items-center justify-center pt-1.5 select-none"
            >
              <div className="relative flex size-[20px] items-center justify-center rounded-full border-[3px] border-[var(--text-primary)] bg-[var(--bg-canvas)] shadow-[inset_0_2px_3px_rgba(0,0,0,0.4)] transition-transform hover:scale-110">
                <span className="size-1.5 rounded-full bg-black/55" aria-hidden />
              </div>
              {/* Nudo del cordón sobre el ojal */}
              <span
                className="pointer-events-none absolute -top-1 left-1/2 h-3.5 w-2.5 -translate-x-1/2 rounded-full bg-[var(--text-primary)] shadow-sm"
                aria-hidden
              />
            </div>

            {/* Cabecera del pase */}
            <div className="px-4 pb-3 pt-1">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <p className="truncate text-[17px] font-black leading-tight tracking-tight text-[var(--text-primary)]">
                    @{payload.username}
                  </p>
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center rounded-full border border-[var(--border-strong)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-primary)]">
                      {shortMediaLabel(active)}
                    </span>
                    <span className="font-mono text-[10px] font-semibold text-[var(--text-muted)]">
                      {payload.activeIndex + 1}/{payload.items.length}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {isVideo ? (
                    <button
                      type="button"
                      onClick={() => setMuted((m) => !m)}
                      aria-label={muted ? "Activar sonido" : "Silenciar"}
                      className="grid size-7 cursor-pointer place-items-center rounded-full bg-[var(--bg-muted)] text-[var(--text-primary)] hover:bg-[var(--border-subtle)]"
                    >
                      {muted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
                    </button>
                  ) : null}
                  <ShareInstagramMediaButton
                    username={payload.username}
                    profileUrl={payload.profileUrl}
                    item={active}
                    activeMediaUrl={currentSlideUrl}
                  />
                  <a
                    href={active.permalink || payload.profileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Abrir en Instagram"
                    title="Abrir en Instagram"
                    className="grid size-7 place-items-center rounded-full bg-[var(--bg-muted)] text-[var(--text-primary)] hover:bg-[var(--border-subtle)]"
                  >
                    <ExternalLink className="size-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => setPayload(null)}
                    aria-label="Cerrar vista previa"
                    className="grid size-7 cursor-pointer place-items-center rounded-full bg-[var(--bg-muted)] text-[var(--text-primary)] hover:bg-[var(--border-subtle)]"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Línea punteada */}
            <div className="relative h-px w-full border-t border-dashed border-[var(--border-strong)]" />

            {/* Meta fila estilo credencial */}
            <div className="grid grid-cols-2 divide-x divide-dashed divide-[var(--border-subtle)] px-4 py-2 text-[9.5px] font-mono uppercase leading-snug text-[var(--text-secondary)]">
              <div className="pr-3">
                <p className="font-bold text-[var(--text-muted)]">FEED</p>
                <p className="font-semibold text-[var(--text-primary)]">
                  {active.kind === "story" ? "24H STORY" : "PUBLICACIÓN"}
                </p>
              </div>
              <div className="pl-3">
                <p className="font-bold text-[var(--text-muted)]">FECHA</p>
                <p className="font-semibold text-[var(--text-primary)]">
                  {formatBadgeDate(active.timestamp)}
                  {formatBadgeTime(active.timestamp) ? ` · ${formatBadgeTime(active.timestamp)}` : ""}
                </p>
              </div>
            </div>

            {/* Barra de progreso si hay varios items */}
            {payload.items.length > 1 ? (
              <div className="flex gap-1 px-4 pb-2">
                {payload.items.slice(0, 12).map((item, i) => (
                  <span
                    key={item.id}
                    className={`h-[2.5px] flex-1 rounded-full transition-colors ${
                      i === payload.activeIndex
                        ? "bg-[var(--text-primary)]"
                        : i < payload.activeIndex
                          ? "bg-[var(--text-muted)]"
                          : "bg-[var(--border-subtle)]"
                    }`}
                  />
                ))}
              </div>
            ) : null}

            {/* Media encuadrada dentro del ticket */}
            <div className="px-3.5 pb-3">
              <div
                onClick={() => {
                  if (hasCarousel) setManualCarousel(true);
                }}
                className="relative flex aspect-[4/5] max-h-[340px] w-full items-center justify-center overflow-hidden rounded-xl bg-[#11100f] shadow-inner"
              >
                {isVideo && currentSlideUrl ? (
                  <video
                    key={`${active.id}-${slideIndex}`}
                    src={currentSlideUrl}
                    poster={active.thumbnail_url}
                    autoPlay
                    loop
                    playsInline
                    muted={muted}
                    controls
                    className="max-h-full max-w-full object-contain"
                  />
                ) : currentSlideUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    key={`${active.id}-${slideIndex}`}
                    src={currentSlideUrl}
                    alt={active.caption?.slice(0, 80) || "Publicación de Instagram"}
                    draggable={false}
                    className="max-h-full max-w-full select-none object-contain transition-opacity duration-200"
                  />
                ) : (
                  <p className="px-4 text-center text-xs text-white/70">
                    Vista previa no disponible.
                  </p>
                )}

                {hasCarousel && (
                  <>
                    <span className="pointer-events-none absolute right-2 top-2 rounded-full bg-black/65 px-2 py-0.5 font-mono text-[9.5px] font-bold text-white backdrop-blur-sm">
                      {slideIndex + 1}/{carouselSlides.length}
                      {!manualCarousel ? " · auto" : ""}
                    </span>
                    <div className="absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/45 px-2 py-1 backdrop-blur-sm">
                      {carouselSlides.map((_, idx) => (
                        <button
                          key={idx}
                          type="button"
                          aria-label={`Diapositiva ${idx + 1}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            goCarouselSlide(idx);
                          }}
                          className={`h-1.5 rounded-full cursor-pointer transition-all ${
                            idx === slideIndex ? "w-4 bg-white" : "w-1.5 bg-white/45 hover:bg-white/75"
                          }`}
                        />
                      ))}
                    </div>
                  </>
                )}

                {(hasCarousel ? slideIndex > 0 || hasPrev : hasPrev) ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (hasCarousel && slideIndex > 0) {
                        goCarouselSlide(slideIndex - 1);
                      } else if (hasPrev) {
                        setPayload((cur) =>
                          cur ? { ...cur, activeIndex: cur.activeIndex - 1 } : null,
                        );
                      }
                    }}
                    aria-label="Anterior"
                    className="absolute left-2 top-1/2 grid size-7 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-black/55 text-white backdrop-blur-sm hover:bg-black/80"
                  >
                    <ChevronLeft className="size-4" />
                  </button>
                ) : null}
                {(hasCarousel ? slideIndex < carouselSlides.length - 1 || hasNext : hasNext) ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (hasCarousel && slideIndex < carouselSlides.length - 1) {
                        goCarouselSlide(slideIndex + 1);
                      } else if (hasNext) {
                        setPayload((cur) =>
                          cur ? { ...cur, activeIndex: cur.activeIndex + 1 } : null,
                        );
                      }
                    }}
                    aria-label="Siguiente"
                    className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-black/55 text-white backdrop-blur-sm hover:bg-black/80"
                  >
                    <ChevronRight className="size-4" />
                  </button>
                ) : null}
              </div>

              {active.caption ? (
                <p className="mt-2.5 line-clamp-2 text-[11px] leading-snug text-[var(--text-secondary)]">
                  {active.caption}
                </p>
              ) : null}
            </div>

            {/* Línea punteada inferior + barcode */}
            <div className="mt-auto border-t border-dashed border-[var(--border-strong)] px-4 pb-3.5 pt-2.5">
              <div className="flex items-end justify-between gap-3">
                <div className="space-y-1">
                  <TicketBarcode seed={`${payload.username}-${active.id}`} />
                  <p className="font-mono text-[9px] tracking-[0.14em] text-[var(--text-muted)]">
                    {active.id.slice(-12).toUpperCase()}
                  </p>
                </div>
                <span className="text-right font-mono text-[8.5px] font-bold uppercase leading-tight tracking-wider text-[var(--text-muted)]">
                  COMPANION
                  <br />
                  PREVIEW
                </span>
              </div>
            </div>
          </motion.aside>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
