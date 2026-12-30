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
  Eye,
  Heart,
  Image as ImageIcon,
  Loader2,
  MessageCircle,
  Play,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { ShareInstagramMediaButton } from "@/components/clients/ShareInstagramMediaButton";
import { isMetaVideoFormatHint } from "@/lib/meta/adPreviewMedia";
import { useMetaAdPreviewMedia } from "@/lib/meta/useMetaAdPreviewMedia";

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
  like_count?: number;
  comments_count?: number;
  views_count?: number;
  /** Si el item proviene de Meta Ads, habilita carga on-demand de 1080px + video/embed. */
  metaAdId?: string;
  metaCreativeId?: string;
  metaAdFormat?: string;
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

/** Envuelve URLs de Instagram/Meta CDN por el proxy interno para evitar ERR_NAME_NOT_RESOLVED/CORP. */
export function instagramMediaProxyUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return raw;
    const host = parsed.hostname.toLowerCase();
    const isMetaCdn =
      host.endsWith(".cdninstagram.com") ||
      host.endsWith(".fbcdn.net") ||
      host === "cdninstagram.com" ||
      host === "fbcdn.net";
    if (!isMetaCdn) return raw;
    return `/api/instagram-organic/media?url=${encodeURIComponent(raw)}`;
  } catch {
    return raw;
  }
}

const BADGE_WIDTH = 328;
const EYELET_OFFSET_Y = 22;
const REST_CORD_LENGTH = 72;
const ANCHOR_SPREAD_X = 24;
const SIDE_MARGIN = 40;
const MAX_BADGES = 2;

/** Curva del cordón: se tensa al estirar y cuelga cuando hay holgura. */
function cordCurve(anchorX: number, eyeletX: number, eyeletY: number, tip: number): string {
  const dx = eyeletX - anchorX;
  const dist = Math.hypot(dx, Math.max(8, eyeletY));
  const slack = Math.max(0, REST_CORD_LENGTH + 18 - dist);
  const sag = 8 + slack * 0.42 + Math.min(22, dist * 0.06);
  const c1x = anchorX + dx * 0.28;
  const c1y = Math.max(2, sag);
  const c2x = anchorX + dx * 0.72;
  const c2y = eyeletY * 0.62 + sag * 0.15;
  return `M ${anchorX} -4 C ${c1x} ${c1y} ${c2x} ${c2y} ${eyeletX + tip} ${eyeletY}`;
}

function formatBadgeDate(iso?: string): string {
  if (!iso) return "HOY";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "IG";
  const day = String(d.getDate()).padStart(2, "0");
  const month = d
    .toLocaleDateString("es-AR", { month: "short" })
    .replace(".", "")
    .toUpperCase();
  return `${day} ${month} ${d.getFullYear()}`;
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

/** ID legible en el talón del ticket (ID de media/publicación de Instagram). */
function publicationTicketNumber(id: string): string {
  const trimmed = id.trim();
  const digits = trimmed.replace(/\D/g, "");
  return digits.length > 0 ? digits : trimmed.toUpperCase();
}

/** Perforación con recorte real en los bordes (la silueta de la tarjeta queda mordida). */
function TicketPerforation() {
  return (
    <div className="ig-ticket-perforation relative mx-0 w-full shrink-0" aria-hidden>
      <span className="ig-ticket-perforation__line" />
    </div>
  );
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
    <div className="flex h-6 max-w-full items-stretch overflow-hidden" aria-hidden>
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

type BadgeSlot = "right" | "left";

type ActiveBadge = {
  id: string;
  slot: BadgeSlot;
  payload: OpenPhonePreviewPayload;
};

function getBadgeWidth(): number {
  if (typeof window === "undefined") return BADGE_WIDTH;
  return Math.min(BADGE_WIDTH, Math.max(240, window.innerWidth - 24));
}

function defaultAnchorForSlot(slot: BadgeSlot): number {
  if (typeof window === "undefined") return slot === "left" ? 200 : 1100;
  // En mobile (< 640px) siempre centrada para aprovechar todo el ancho.
  if (window.innerWidth < 640) {
    return window.innerWidth / 2;
  }
  const bw = getBadgeWidth();
  const minAnchor = bw / 2 + 16;
  const maxAnchor = window.innerWidth - bw / 2 - 16;
  if (slot === "left") {
    return Math.min(maxAnchor, Math.max(minAnchor, bw / 2 + SIDE_MARGIN));
  }
  return Math.max(minAnchor, Math.min(maxAnchor, window.innerWidth - bw / 2 - SIDE_MARGIN));
}

function HangingBadgeCard({
  badge,
  zIndex,
  onFocus,
  onClose,
  onChangeIndex,
}: {
  badge: ActiveBadge;
  zIndex: number;
  onFocus: () => void;
  onClose: () => void;
  onChangeIndex: (nextIndex: number) => void;
}) {
  const reducedMotion = useReducedMotion();
  const [muted, setMuted] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [slideIndex, setSlideIndex] = useState(0);
  const [manualCarousel, setManualCarousel] = useState(false);
  const [mediaZoom, setMediaZoom] = useState(1);
  const [mediaPan, setMediaPan] = useState({ x: 0, y: 0 });
  const [showMetaEmbed, setShowMetaEmbed] = useState(false);
  const panDragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  const resetZoom = useCallback(() => {
    setMediaZoom(1);
    setMediaPan({ x: 0, y: 0 });
  }, []);

  const stepZoom = useCallback((delta: number) => {
    setMediaZoom((prev) => {
      const next = Math.min(3, Math.max(1, Number((prev + delta).toFixed(2))));
      if (next <= 1) setMediaPan({ x: 0, y: 0 });
      return next;
    });
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => resetZoom(), 0);
    return () => window.clearTimeout(t);
  }, [badge.payload.activeIndex, slideIndex, resetZoom]);

  const initialAnchor = defaultAnchorForSlot(badge.slot);
  const [anchorX, setAnchorX] = useState(initialAnchor);
  const [badgeWidth, setBadgeWidth] = useState(() => getBadgeWidth());
  const badgeWidthMotion = useMotionValue(badgeWidth);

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

  const eyeletOffsetX = useMotionValue(0);
  const eyeletOffsetY = useMotionValue(REST_CORD_LENGTH);
  const rotate = useMotionValue(0);
  const anchorXMotion = useMotionValue(initialAnchor);

  const badgeX = useTransform(
    [eyeletOffsetX, anchorXMotion, badgeWidthMotion],
    ([ox, ax, width]) => (ax as number) + (ox as number) - (width as number) / 2,
  );
  const badgeY = useTransform(eyeletOffsetY, (oy) => oy - EYELET_OFFSET_Y);

  const leftAnchorX = useTransform(anchorXMotion, (ax) => ax - ANCHOR_SPREAD_X);
  const rightAnchorX = useTransform(anchorXMotion, (ax) => ax + ANCHOR_SPREAD_X);
  const eyeletAbsX = useTransform(
    [eyeletOffsetX, anchorXMotion],
    ([ox, ax]) => (ax as number) + (ox as number),
  );
  const eyeletAbsY = useTransform(eyeletOffsetY, (oy) => oy - 4);
  const cordLeftPath = useTransform(
    [leftAnchorX, eyeletAbsX, eyeletAbsY],
    ([ax, ex, ey]) => cordCurve(ax as number, ex as number, ey as number, -2),
  );
  const cordRightPath = useTransform(
    [rightAnchorX, eyeletAbsX, eyeletAbsY],
    ([ax, ex, ey]) => cordCurve(ax as number, ex as number, ey as number, 2),
  );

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

      const dt = Math.min(0.024, (now - lastTime) / 1000);
      lastTime = now;

      const stiffnessX = 46;
      const stiffnessY = 78;
      const dampingX = 7.4;
      const dampingY = 10.5;

      const forceX = -stiffnessX * posRef.current.x - dampingX * velRef.current.vx;
      const forceY =
        -stiffnessY * (posRef.current.y - REST_CORD_LENGTH) -
        dampingY * velRef.current.vy;

      velRef.current.vx += forceX * dt;
      velRef.current.vy += forceY * dt;
      posRef.current.x += velRef.current.vx * dt;
      posRef.current.y += velRef.current.vy * dt;

      if (posRef.current.y < 16 && velRef.current.vy < 0) {
        velRef.current.vy *= -0.28;
      }

      const hang = Math.atan2(posRef.current.x, Math.max(48, posRef.current.y));
      const targetAngle = Math.max(
        -28,
        Math.min(28, -hang * (180 / Math.PI) * 0.92 + velRef.current.vx * 0.012),
      );
      const angleAccel =
        118 * (targetAngle - angleRef.current) - 11.5 * angleVelRef.current;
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

  // Caída inicial al montarse (más suave en mobile)
  useEffect(() => {
    if (reducedMotion) return;
    const isMobile = typeof window !== "undefined" && window.innerWidth < 640;
    const swingX = isMobile ? 8 : 18;
    const dropY = isMobile ? -120 : -210;
    const initVelX = isMobile ? 36 : 78;
    const initVelY = isMobile ? 380 : 540;
    const initAngle = isMobile ? 4 : 8;
    posRef.current = { x: badge.slot === "left" ? -swingX : swingX, y: dropY };
    velRef.current = { vx: badge.slot === "left" ? initVelX : -initVelX, vy: initVelY };
    angleRef.current = badge.slot === "left" ? initAngle : -initAngle;
    angleVelRef.current = badge.slot === "left" ? -16 : 16;
    eyeletOffsetX.set(posRef.current.x);
    eyeletOffsetY.set(posRef.current.y);
    rotate.set(angleRef.current);
    runSpringSimulation();
    return () => stopPhysics();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-anclar suavemente si se redimensiona la ventana
  useEffect(() => {
    const onResize = () => {
      const nextWidth = getBadgeWidth();
      setBadgeWidth(nextWidth);
      badgeWidthMotion.set(nextWidth);
      if (window.innerWidth < 640) {
        const centered = window.innerWidth / 2;
        setAnchorX(centered);
        anchorXMotion.set(centered);
        return;
      }
      const minA = nextWidth / 2 + 12;
      const maxA = window.innerWidth - nextWidth / 2 - 12;
      const clamped = Math.max(minA, Math.min(maxA, anchorXMotion.get()));
      setAnchorX(clamped);
      anchorXMotion.set(clamped);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [anchorXMotion, badgeWidthMotion]);

  const onCordPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    onFocus();
    stopPhysics();
    isDraggingRef.current = true;
    setDragging(true);

    const startPointerX = e.clientX;
    const startAnchorX = anchorXMotion.get();
    let lastX = startAnchorX;
    let lastT = performance.now();
    let vx = 0;

    const onMove = (ev: PointerEvent) => {
      const half = badgeWidthMotion.get() / 2;
      const minA = half + 12;
      const maxA = window.innerWidth - half - 12;
      const nextA = Math.max(minA, Math.min(maxA, startAnchorX + (ev.clientX - startPointerX)));
      const now = performance.now();
      const dt = Math.max(0.008, (now - lastT) / 1000);
      const dx = nextA - lastX;
      vx = dx / dt;
      lastX = nextA;
      lastT = now;

      setAnchorX(nextA);
      anchorXMotion.set(nextA);

      if (!reducedMotion) {
        // El colgante se atrasa respecto del ancla y el cordón se inclina con la velocidad.
        posRef.current.x -= dx * 0.55;
        posRef.current.x *= 0.86;
        const sway = Math.max(-22, Math.min(22, -vx * 0.02 + posRef.current.x * 0.08));
        angleRef.current += (sway - angleRef.current) * 0.35;
        eyeletOffsetX.set(posRef.current.x);
        rotate.set(angleRef.current);
      }
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      isDraggingRef.current = false;
      setDragging(false);
      velRef.current = {
        vx: Math.max(-720, Math.min(720, vx * 0.28 - posRef.current.x * 6)),
        vy: 0,
      };
      angleVelRef.current = Math.max(-160, Math.min(160, -vx * 0.16));
      runSpringSimulation();
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const onBadgePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    onFocus();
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
          -30,
          Math.min(
            30,
            -Math.atan2(clampedX, Math.max(48, clampedY)) * (180 / Math.PI) * 0.95 +
              Math.max(-10, Math.min(10, vx * 0.012)),
          ),
        );
        angleRef.current += (pullAngle - angleRef.current) * 0.42;
        rotate.set(angleRef.current);
      }
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      isDraggingRef.current = false;
      setDragging(false);
      velRef.current = {
        vx: Math.max(-1100, Math.min(1100, velRef.current.vx * 0.55)),
        vy: Math.max(-860, Math.min(860, velRef.current.vy * 0.5)),
      };
      angleVelRef.current = Math.max(-140, Math.min(140, -velRef.current.vx * 0.08));
      runSpringSimulation();
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const { payload } = badge;
  const active = payload.items[payload.activeIndex] ?? null;
  const isMetaAd = Boolean(active?.metaAdId || active?.metaCreativeId);
  const metaVideoIntent =
    isMetaAd &&
    isMetaVideoFormatHint(active?.metaAdFormat, active?.media_type);
  const metaResolved = useMetaAdPreviewMedia({
    adId: active?.metaAdId,
    creativeId: active?.metaCreativeId,
    format: active?.metaAdFormat,
  });
  const carouselSlides =
    active?.media_urls && active.media_urls.length > 1 ? active.media_urls : [];
  const hasCarousel = carouselSlides.length > 1;
  const rawCarouselSlideUrl = hasCarousel
    ? carouselSlides[slideIndex % carouselSlides.length]
    : undefined;
  const playableVideoUrl = hasCarousel
    ? isVideoMediaUrl({ media_url: rawCarouselSlideUrl })
      ? rawCarouselSlideUrl
      : undefined
    : isMetaAd
      ? metaResolved.videoUrl || undefined
      : active && isVideoMediaUrl(active)
        ? active.media_url
        : undefined;
  const isVideo = Boolean(playableVideoUrl);
  const currentSlideUrl = hasCarousel
    ? rawCarouselSlideUrl
    : isVideo
      ? playableVideoUrl
      : isMetaAd
        ? metaResolved.imageUrl || active?.thumbnail_url || active?.media_url
        : active?.thumbnail_url || active?.media_url;
  const posterUrl = isMetaAd
    ? metaResolved.imageUrl || active?.thumbnail_url
    : active?.thumbnail_url;
  const hasMetaEmbed = Boolean(
    isMetaAd && !isVideo && metaResolved.embedIframeSrc,
  );
  const metaPermalink =
    metaResolved.permalinkUrl || active?.permalink || undefined;
  const showMetaPlayFallback =
    metaVideoIntent &&
    !metaResolved.loading &&
    !playableVideoUrl &&
    !hasMetaEmbed;
  const hasPrev = payload.activeIndex > 0;
  const hasNext = payload.activeIndex < payload.items.length - 1;

  useEffect(() => {
    const t = window.setTimeout(() => {
      setSlideIndex(0);
      setManualCarousel(false);
      setShowMetaEmbed(false);
    }, 0);
    return () => window.clearTimeout(t);
  }, [active?.id]);

  useEffect(() => {
    if (!metaVideoIntent || metaResolved.loading) return;
    const nextEmbed = !metaResolved.videoUrl && Boolean(metaResolved.embedIframeSrc);
    const t = window.setTimeout(() => setShowMetaEmbed(nextEmbed), 0);
    return () => window.clearTimeout(t);
  }, [
    metaVideoIntent,
    metaResolved.loading,
    metaResolved.videoUrl,
    metaResolved.embedIframeSrc,
    active?.id,
  ]);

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

  if (!active) return null;

  return (
    <div style={{ zIndex }} className="pointer-events-none fixed inset-0 overflow-hidden">
      {/* Cordones SVG siempre agarrados al header */}
      <svg className="pointer-events-none fixed inset-0 h-full w-full" aria-hidden>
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
        <motion.path
          d={cordLeftPath}
          fill="none"
          stroke="var(--text-primary, #1a1917)"
          strokeWidth={3.2}
          strokeLinecap="round"
        />
        <motion.path
          d={cordRightPath}
          fill="none"
          stroke="var(--text-primary, #1a1917)"
          strokeWidth={3.2}
          strokeLinecap="round"
        />
      </svg>

      {/* Credencial colgante */}
      <motion.aside
        onPointerDown={onBadgePointerDown}
        style={{
          x: badgeX,
          y: badgeY,
          rotate,
          width: badgeWidth,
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
        className={`ig-ticket-badge pointer-events-auto fixed left-0 top-0 flex w-full max-w-[calc(100vw-24px)] max-h-[calc(100dvh-76px)] overflow-x-hidden overflow-y-auto flex-col text-[var(--text-primary,#171614)] will-change-transform touch-none sm:touch-auto ${
          dragging ? "cursor-grabbing select-none" : "cursor-grab"
        }`}
      >
        <div className="ig-ticket-head min-w-0">
        {/* Ojal superior arrastrable para deslizar por todo el header */}
        <div
          data-lanyard-anchor="true"
          onPointerDown={onCordPointerDown}
          title="Arrastrá el cordón para moverla a lo largo del header"
          className="relative flex h-10 shrink-0 cursor-ew-resize items-center justify-center pt-1.5 select-none"
        >
          <div className="relative flex size-[20px] items-center justify-center rounded-full border-[3px] border-[var(--text-primary)] bg-[var(--bg-canvas)] shadow-[inset_0_2px_3px_rgba(0,0,0,0.4)] transition-transform hover:scale-110">
            <span className="size-1.5 rounded-full bg-black/55" aria-hidden />
          </div>
          <span
            className="pointer-events-none absolute -top-1 left-1/2 h-3.5 w-2.5 -translate-x-1/2 rounded-full bg-[var(--text-primary)] shadow-sm"
            aria-hidden
          />
        </div>

        {/* Cabecera */}
        <div className="min-w-0 px-3.5 pb-2.5 pt-1">
          <div className="flex min-w-0 items-start justify-between gap-2">
            <div className="min-w-0 space-y-1.5">
              <p className="truncate font-sans text-[16px] font-extrabold leading-tight tracking-tight text-[var(--text-primary)]">
                @{payload.username}
              </p>
              <span className="inline-flex items-center rounded-md border border-[var(--text-primary)]/25 bg-[var(--bg-canvas)] px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.12em] text-[var(--text-primary)]">
                {shortMediaLabel(active)}
              </span>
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
                onClick={onClose}
                aria-label="Cerrar vista previa"
                className="grid size-7 cursor-pointer place-items-center rounded-full bg-[var(--bg-muted)] text-[var(--text-primary)] hover:bg-[var(--border-subtle)]"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>
        </div>
        </div>

        <TicketPerforation />

        <div className="ig-ticket-body min-w-0">
        {/* Meta fila (estilo credencial Config) */}
        <div className="grid min-w-0 grid-cols-3 divide-x divide-[var(--text-primary)]/12 px-2 py-2.5 text-[8.5px] font-mono uppercase leading-snug tracking-wide text-[var(--text-secondary)]">
          <div className="min-w-0 px-1.5">
            <p className="mb-0.5 font-bold text-[var(--text-muted)]">CANAL</p>
            <p className="truncate text-[10px] font-extrabold text-[var(--text-primary)]">
              {active.kind === "story" ? "STORY 24H" : "FEED"}
            </p>
          </div>
          <div className="min-w-0 px-1.5">
            <p className="mb-0.5 font-bold text-[var(--text-muted)]">FECHA</p>
            <p className="text-[10px] font-extrabold leading-tight text-[var(--text-primary)]">
              {formatBadgeDate(active.timestamp)}
              {formatBadgeTime(active.timestamp) ? (
                <>
                  <br />
                  <span className="font-semibold text-[var(--text-secondary)]">
                    {formatBadgeTime(active.timestamp)}
                  </span>
                </>
              ) : null}
            </p>
          </div>
          <div className="min-w-0 px-1.5">
            <p className="mb-0.5 font-bold text-[var(--text-muted)]">PIEZA</p>
            <p className="text-[10px] font-extrabold tabular-nums text-[var(--text-primary)]">
              {payload.activeIndex + 1}/{payload.items.length}
            </p>
          </div>
        </div>

        <div className="mx-3 border-t border-[var(--text-primary)]/10" />

        <div className="grid min-w-0 grid-cols-2 gap-0 px-2 py-2 text-[8.5px] font-mono uppercase tracking-wide">
          <div className="min-w-0 border-r border-[var(--text-primary)]/12 px-1.5">
            <p className="font-bold text-[var(--text-muted)]">TIPO</p>
            <p className="mt-0.5 truncate text-[10px] font-extrabold text-[var(--text-primary)]">
              {shortMediaLabel(active)}
            </p>
          </div>
          <div className="min-w-0 px-1.5">
            <p className="font-bold text-[var(--text-muted)]">FORMATO</p>
            <p className="mt-0.5 truncate text-[10px] font-extrabold text-[var(--text-primary)]">
              {active.kind === "story" ? "24H" : "PUBLICACIÓN"}
            </p>
          </div>
        </div>

        {/* Barra de progreso */}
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

        {/* Media */}
        <div className="px-3.5 pb-3">
            <div
              onClick={() => {
                if (hasCarousel) setManualCarousel(true);
              }}
              onDoubleClick={(e) => {
                if (isVideo) return;
                e.stopPropagation();
                if (mediaZoom > 1) {
                  resetZoom();
                } else {
                  setMediaZoom(2);
                }
              }}
              onPointerDown={(e) => {
                if (mediaZoom <= 1) return;
                e.stopPropagation();
                panDragRef.current = {
                  startX: e.clientX,
                  startY: e.clientY,
                  origX: mediaPan.x,
                  origY: mediaPan.y,
                };
                (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (!panDragRef.current || mediaZoom <= 1) return;
                e.stopPropagation();
                const dx = e.clientX - panDragRef.current.startX;
                const dy = e.clientY - panDragRef.current.startY;
                const limit = (mediaZoom - 1) * 140;
                setMediaPan({
                  x: Math.max(-limit, Math.min(limit, panDragRef.current.origX + dx)),
                  y: Math.max(-limit, Math.min(limit, panDragRef.current.origY + dy)),
                });
              }}
              onPointerUp={(e) => {
                if (!panDragRef.current) return;
                e.stopPropagation();
                panDragRef.current = null;
              }}
              onPointerCancel={() => {
                panDragRef.current = null;
              }}
              className={`relative flex aspect-[4/5] max-h-[340px] w-full items-center justify-center overflow-hidden rounded-xl bg-[#11100f] shadow-inner ${
                mediaZoom > 1 ? "cursor-grab active:cursor-grabbing touch-none" : ""
              }`}
            >
              {showMetaEmbed && hasMetaEmbed && metaResolved.embedIframeSrc ? (
                <iframe
                  src={metaResolved.embedIframeSrc}
                  title={`Vista previa Meta de ${payload.username}`}
                  allow="autoplay; encrypted-media; fullscreen"
                  referrerPolicy="no-referrer"
                  className="h-full w-full border-0 bg-white"
                />
              ) : isVideo && playableVideoUrl ? (
                <video
                  key={`${active.id}-${slideIndex}`}
                  src={instagramMediaProxyUrl(playableVideoUrl)}
                  poster={instagramMediaProxyUrl(posterUrl)}
                  autoPlay
                  loop
                  playsInline
                  muted={muted}
                  controls
                  style={{
                    transform: `translate3d(${mediaPan.x}px, ${mediaPan.y}px, 0) scale(${mediaZoom})`,
                  }}
                  className="h-full w-full object-contain transition-transform duration-150"
                />
              ) : currentSlideUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  key={`${active.id}-${slideIndex}`}
                  src={instagramMediaProxyUrl(currentSlideUrl)}
                  alt={active.caption?.slice(0, 80) || "Publicación de Instagram"}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  style={{
                    transform: `translate3d(${mediaPan.x}px, ${mediaPan.y}px, 0) scale(${mediaZoom})`,
                  }}
                  className="h-full w-full select-none object-contain transition-transform duration-150"
                />
              ) : (
                <p className="px-4 text-center text-xs text-white/70">Vista previa no disponible.</p>
              )}

              {isMetaAd && metaResolved.loading && metaVideoIntent && (
                  <div className="pointer-events-none absolute right-2 top-2 z-10 inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/70 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">
                    <Loader2 className="size-3 animate-spin" />
                    Cargando video…
                  </div>
                )}

              {showMetaPlayFallback && metaPermalink ? (
                <a
                  href={metaPermalink}
                  target="_blank"
                  rel="noopener noreferrer"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute bottom-2.5 left-1/2 z-10 inline-flex -translate-x-1/2 cursor-pointer items-center gap-1.5 rounded-full border border-white/25 bg-black/80 px-3 py-1.5 text-[10.5px] font-bold text-white backdrop-blur-sm transition hover:bg-black/95"
                >
                  <ExternalLink className="size-3" />
                  Ver en Meta
                </a>
              ) : null}

              {showMetaPlayFallback && !metaPermalink ? (
                <p className="absolute bottom-3 left-1/2 z-10 max-w-[90%] -translate-x-1/2 rounded-full bg-black/75 px-3 py-1 text-center text-[10px] font-semibold text-white/85">
                  No pudimos reproducir el video aquí.
                </p>
              ) : null}

              {hasMetaEmbed && (
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    resetZoom();
                    setShowMetaEmbed((v) => !v);
                  }}
                  className="absolute bottom-2.5 right-2.5 z-10 inline-flex cursor-pointer items-center gap-1 rounded-full border border-white/25 bg-black/75 px-2.5 py-1 text-[10.5px] font-bold text-white backdrop-blur-sm transition hover:bg-black/90"
                >
                  {showMetaEmbed ? (
                    <>
                      <ImageIcon className="size-3" />
                      Ver imagen HD
                    </>
                  ) : (
                    <>
                      <Play className="size-3 fill-current" />
                      Reproducir Reel (Meta)
                    </>
                  )}
                </button>
              )}

              {currentSlideUrl && !showMetaEmbed && !isVideo && !metaVideoIntent && (
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute left-2 top-2 z-10 flex items-center gap-0.5 rounded-full border border-white/15 bg-black/65 px-1 py-0.5 text-white backdrop-blur-sm"
                >
                  <button
                    type="button"
                    aria-label="Alejar"
                    title="Alejar"
                    disabled={mediaZoom <= 1}
                    onClick={() => stepZoom(-0.25)}
                    className="grid size-5 cursor-pointer place-items-center rounded-full hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ZoomOut className="size-3" />
                  </button>
                  <button
                    type="button"
                    aria-label="Restablecer zoom"
                    title="Restablecer a 100%"
                    onClick={resetZoom}
                    className="min-w-[34px] cursor-pointer rounded-full px-1 font-mono text-[9.5px] font-bold hover:bg-white/15"
                  >
                    {Math.round(mediaZoom * 100)}%
                  </button>
                  <button
                    type="button"
                    aria-label="Acercar"
                    title="Acercar"
                    disabled={mediaZoom >= 3}
                    onClick={() => stepZoom(0.25)}
                    className="grid size-5 cursor-pointer place-items-center rounded-full hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ZoomIn className="size-3" />
                  </button>
                </div>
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
                    onChangeIndex(payload.activeIndex - 1);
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
                    onChangeIndex(payload.activeIndex + 1);
                  }
                }}
                aria-label="Siguiente"
                className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-black/55 text-white backdrop-blur-sm hover:bg-black/80"
              >
                <ChevronRight className="size-4" />
              </button>
            ) : null}
          </div>

          {(active.like_count != null ||
            active.comments_count != null ||
            active.views_count != null) ? (
            <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[11px] font-bold text-[var(--text-primary)] tabular-nums">
              {active.like_count != null ? (
                <span className="inline-flex items-center gap-1">
                  <Heart className="size-3.5 text-rose-500" />
                  {active.like_count.toLocaleString("es-AR")}
                </span>
              ) : null}
              {active.comments_count != null ? (
                <span className="inline-flex items-center gap-1">
                  <MessageCircle className="size-3.5 text-[var(--text-muted)]" />
                  {active.comments_count.toLocaleString("es-AR")}
                </span>
              ) : null}
              {active.views_count != null ? (
                <span className="inline-flex items-center gap-1">
                  <Eye className="size-3.5 text-[var(--text-muted)]" />
                  {active.views_count.toLocaleString("es-AR")}
                </span>
              ) : null}
            </div>
          ) : null}

          {active.caption ? (
            <p className="mt-1.5 line-clamp-2 text-[11px] leading-snug text-[var(--text-secondary)]">
              {active.caption}
            </p>
          ) : null}
        </div>
        </div>

        <TicketPerforation />

        {/* Talón inferior (barcode + ID publicación) */}
        <div className="ig-ticket-stub mt-auto min-w-0 px-3.5 pb-3 pt-2">
          <div className="flex min-w-0 items-end justify-between gap-2">
            <div className="min-w-0 flex-1 space-y-1 overflow-hidden">
              <TicketBarcode seed={active.id} />
              <p
                className="break-all font-mono text-[9px] font-semibold tracking-[0.06em] text-[var(--text-primary)] tabular-nums"
                title={`ID de publicación: ${active.id}`}
              >
                {publicationTicketNumber(active.id)}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="font-mono text-[8px] font-bold uppercase leading-tight tracking-[0.2em] text-[var(--text-muted)]">
                ESCANEAR
              </p>
              <p className="mt-1 font-mono text-[8.5px] font-bold uppercase leading-tight tracking-wider text-[var(--text-primary)]">
                COMPANION
                <br />
                PREVIEW
              </p>
            </div>
          </div>
        </div>
        <div className="ig-ticket-scallop shrink-0" aria-hidden />
      </motion.aside>
    </div>
  );
}

/**
 * Host global capaz de sostener hasta 2 credenciales colgantes simultáneas:
 * - La 1ra abre a la derecha.
 * - Si ya hay una abierta y se abre otra (cliente o competidor), abre a la izquierda.
 * - Pueden ser 2 de cliente, 2 de competencia, o 1 y 1.
 */
export function GlobalInstagramPhonePreview() {
  const [badges, setBadges] = useState<ActiveBadge[]>([]);
  const [topId, setTopId] = useState<string | null>(null);

  useEffect(() => {
    const onOpen = (e: Event) => {
      const detail = (e as CustomEvent<OpenPhonePreviewPayload>).detail;
      if (!detail?.items?.length) return;
      const badgeId = detail.username.toLowerCase();

      setBadges((prev) => {
        const isMobile = typeof window !== "undefined" && window.innerWidth < 768;
        if (isMobile) {
          return [{ id: badgeId, slot: "right", payload: detail }];
        }

        const existing = prev.find((b) => b.id === badgeId);
        if (existing) {
          return prev.map((b) => (b.id === badgeId ? { ...b, payload: detail } : b));
        }

        // Si ya hay 2 abiertas, reemplazamos la más vieja reutilizando su slot.
        if (prev.length >= MAX_BADGES) {
          const [, newest] = prev;
          const slot: BadgeSlot = newest.slot === "right" ? "left" : "right";
          return [newest, { id: badgeId, slot, payload: detail }];
        }

        // Si no hay ninguna, va a la derecha; si ya hay una, va al slot libre (izquierda).
        const usedRight = prev.some((b) => b.slot === "right");
        const slot: BadgeSlot = usedRight ? "left" : "right";
        return [...prev, { id: badgeId, slot, payload: detail }];
      });

      setTopId(badgeId);
    };

    window.addEventListener(IG_PHONE_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(IG_PHONE_OPEN_EVENT, onOpen);
  }, []);

  return (
    <AnimatePresence>
      {badges.map((badge) => (
        <HangingBadgeCard
          key={badge.id}
          badge={badge}
          zIndex={topId === badge.id ? 116 : 115}
          onFocus={() => setTopId(badge.id)}
          onClose={() => setBadges((prev) => prev.filter((b) => b.id !== badge.id))}
          onChangeIndex={(nextIndex) =>
            setBadges((prev) =>
              prev.map((b) =>
                b.id === badge.id
                  ? { ...b, payload: { ...b.payload, activeIndex: nextIndex } }
                  : b,
              ),
            )
          }
        />
      ))}
    </AnimatePresence>
  );
}
