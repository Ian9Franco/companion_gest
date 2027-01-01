"use client";

import React, { useEffect, useRef, useState } from "react";
import { getIndustryMotifIcon } from "@/lib/industryMotif";
import type { ClientBannerMedia } from "@/lib/clients/clientBannerMedia";
import type { IndustryCategory } from "@/lib/types";
import {
  GLYPHS,
  MONO_FONT,
  clamp,
  prefersReducedMotion,
  sampleAt,
  type WaterEngine,
} from "@/lib/asciiLiquidWater";

interface ClientBannerBackgroundProps {
  media: ClientBannerMedia | null;
  palette: {
    bg: string;
    motif: string;
    accent: string;
    textOnPastel: string;
  };
  industryCategory: IndustryCategory;
  variant: "card" | "dossier";
  roundedClass: string;
  /** Semilla opcional para variar ligeramente el instante del estanque ASCII entre tarjetas. */
  seed?: string;
}

function hashSeed(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) | 0;
  }
  return Math.abs(h % 1000) / 100;
}

function AsciiDefaultWaterLayer({
  variant,
  seed = "",
}: {
  variant: "card" | "dossier";
  seed?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [inView, setInView] = useState(variant === "dossier");

  useEffect(() => {
    if (variant === "dossier" || inView) return;
    const el = canvasRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          io.disconnect();
        }
      },
      { rootMargin: "200px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [variant, inView]);

  useEffect(() => {
    if (!inView) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const eng: WaterEngine = {
      time: 1.8 + hashSeed(seed),
      speed: variant === "dossier" && !prefersReducedMotion() ? 0.55 : 0,
      glyphStyle: "ascii",
      chop: 1.2,
      glare: 1.12,
      wakeIntensity: 0,
      vw: 600,
      vh: 220,
      dpr: 1,
      lensRect: { left: 0, top: 0, width: 600, height: 220 },
      ripples: [],
      lastPointer: { x: -1, y: -1 },
      art: null,
      artSource: null,
      maxTexture: 1024,
      texDirty: false,
      dirty: true,
      hold: { active: false, x: 0, y: 0, start: 0, lastEmit: 0 },
      fx: null,
    };

    let lastW = 0;
    let lastH = 0;
    let scrolling = false;
    let scrollTimer: number | null = null;

    const draw = (force = false) => {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(80, Math.round(rect.width));
      const h = Math.max(60, Math.round(rect.height));
      // Evita redibujar en jitters mínimos de layout/scroll
      if (!force && lastW > 0 && Math.abs(w - lastW) < 16 && Math.abs(h - lastH) < 16) {
        return;
      }
      lastW = w;
      lastH = h;
      // DPR 1 bajo el velo opaco/blur: idéntico visualmente y ~2.25× más liviano
      const dpr = 1;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      eng.vw = w;
      eng.vh = h;
      eng.dpr = dpr;

      const chars = GLYPHS.ascii.chars;
      const cellH = variant === "dossier" ? 16 : 14;
      const cellW = cellH * 0.65;
      const cols = Math.ceil(w / cellW);
      const rows = Math.ceil(h / cellH);
      const len = chars.length;

      ctx.fillStyle = "#08141f";
      ctx.fillRect(0, 0, w, h);

      ctx.font = `700 ${cellH}px ${MONO_FONT}`;
      ctx.textBaseline = "top";

      for (let r = 0; r < rows; r++) {
        const py = r * cellH;
        const v = clamp((py + cellH * 0.5) / h, 0, 1);
        for (let c = 0; c < cols; c++) {
          const px = c * cellW;
          const u = clamp((px + cellW * 0.5) / w, 0, 1);
          const col = sampleAt(eng, u, v, true, false, 1);
          const lum = Math.pow((0.299 * col.r + 0.587 * col.g + 0.114 * col.b) / 255, 0.86);
          const idx = clamp(Math.floor(lum * (len - 1) + 0.5), 1, len - 1);
          ctx.fillStyle = `rgb(${Math.min(255, col.r * 1.05 + 32) | 0},${
            Math.min(255, col.g * 1.05 + 32) | 0
          },${Math.min(255, col.b * 1.05 + 36) | 0})`;
          ctx.fillText(chars[idx]!, px, py);
        }
      }
    };

    draw(true);

    const ro = new ResizeObserver(() => {
      draw(false);
    });
    ro.observe(canvas);

    if (eng.speed <= 0) {
      return () => ro.disconnect();
    }

    const onScroll = () => {
      scrolling = true;
      if (scrollTimer !== null) window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => {
        scrolling = false;
      }, 180);
    };
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });

    let raf = 0;
    let lastDraw = 0;
    let lastTime = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden || scrolling) {
        lastTime = now;
        return;
      }
      if (now - lastDraw < 110) return; // ~9fps suave bajo el velo/blur (sin ahogar GPU en Liquid Glass)
      const dt = Math.min(0.12, (now - lastTime) / 1000);
      lastTime = now;
      lastDraw = now;
      eng.time += dt * eng.speed;
      draw(true);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      if (scrollTimer !== null) window.clearTimeout(scrollTimer);
      window.removeEventListener("scroll", onScroll, { capture: true });
      ro.disconnect();
    };
  }, [variant, seed, inView]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="h-full w-full block opacity-35"
    />
  );
}

/**
 * Fondo reutilizable del banner de cliente (tarjeta y cabecera 360°):
 * - Prioridad 1: último Reel del feed de Instagram del cliente.
 * - Prioridad 2: último anuncio de video/Reel de Meta Ads.
 * - Fallback: estanque de agua ASCII por defecto (NUNCA hereda imagen del login).
 * Siempre mantiene el motivo SVG según el rubro y un velo protector para legibilidad.
 */
export function ClientBannerBackground({
  media,
  palette,
  industryCategory,
  variant,
  roundedClass,
  seed = "",
}: ClientBannerBackgroundProps) {
  const srcKey = media ? `${media.src}|${media.fallbackSrc ?? ""}` : "";
  const [failedState, setFailedState] = useState<{ key: string; usedFallback: boolean; dead: boolean }>({
    key: "",
    usedFallback: false,
    dead: false,
  });

  const activeFailed = failedState.key === srcKey ? failedState : { key: srcKey, usedFallback: false, dead: false };
  const resolvedImgSrc =
    media && !activeFailed.dead
      ? activeFailed.usedFallback && media.fallbackSrc
        ? media.fallbackSrc
        : media.src
      : null;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${roundedClass}`}
    >
      {resolvedImgSrc ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={resolvedImgSrc}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => {
            if (media?.fallbackSrc && !activeFailed.usedFallback) {
              setFailedState({ key: srcKey, usedFallback: true, dead: false });
            } else {
              setFailedState({ key: srcKey, usedFallback: true, dead: true });
            }
          }}
          className={
            variant === "dossier"
              ? "h-full w-full scale-[1.06] object-cover opacity-75 blur-[4px] saturate-[1.1] transition-opacity duration-500"
              : "h-full w-full scale-[1.08] object-cover opacity-80 blur-[3px] saturate-[1.12] transition-opacity duration-500"
          }
        />
      ) : (
        <AsciiDefaultWaterLayer variant={variant} seed={seed} />
      )}

      {/* Velo tintado con la paleta del cliente para garantizar legibilidad de botones y textos */}
      <div
        className="absolute inset-0"
        style={{
          background: resolvedImgSrc
            ? `linear-gradient(135deg, color-mix(in srgb, ${palette.bg} 42%, transparent) 0%, color-mix(in srgb, ${palette.motif} 26%, transparent) 55%, color-mix(in srgb, ${palette.bg} 48%, transparent) 100%)`
            : `linear-gradient(135deg, color-mix(in srgb, ${palette.bg} 82%, transparent) 0%, color-mix(in srgb, ${palette.motif} 66%, transparent) 100%)`,
        }}
      />

      {/* Motivo según rubro (siempre visible arriba del fondo) */}
      {React.createElement(getIndustryMotifIcon(industryCategory), {
        "aria-hidden": true,
        strokeWidth: variant === "dossier" ? 1.3 : 1.4,
        className:
          variant === "dossier"
            ? "client-industry-motif pointer-events-none absolute -bottom-6 right-4 size-36 opacity-28"
            : "client-industry-motif pointer-events-none absolute -bottom-4 right-0 size-28 opacity-28",
        style: { color: variant === "dossier" ? palette.accent : palette.textOnPastel },
      })}
    </div>
  );
}
