"use client";

import React, { useEffect, useRef } from "react";
import {
  GLYPHS,
  MONO_FONT,
  clamp,
  prefersReducedMotion,
  type GlyphStyle,
} from "@/lib/asciiLiquidWater";

interface AsciiMediaBadgeProps {
  src: string;
  alt?: string;
  glyphStyle: GlyphStyle;
  /** Tamaño en px CSS (cuadrado). Default 96. */
  size?: number;
  className?: string;
}

/**
 * Renderiza un GIF / WebP animado (p. ej. `/companion.webp`) en vivo
 * usando glifos ASCII de alta densidad o Braille sub-píxel 2×4 real
 * para que la silueta y los rasgos se distingan con nitidez.
 */
export function AsciiMediaBadge({
  src,
  alt = "Companion",
  glyphStyle,
  size = 96,
  className = "",
}: AsciiMediaBadgeProps) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const styleRef = useRef<GlyphStyle>(glyphStyle);

  useEffect(() => {
    styleRef.current = glyphStyle;
  }, [glyphStyle]);

  useEffect(() => {
    const img = imgRef.current;
    const canvas = canvasRef.current;
    if (!img || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const sampleCanvas = document.createElement("canvas");
    const sampleCtx = sampleCanvas.getContext("2d", { willReadFrequently: true });
    if (!sampleCtx) return;

    const reduced = prefersReducedMotion();
    let raf = 0;
    let lastDraw = 0;
    let drawnOnce = false;

    const sampleCover = (sw: number, sh: number): Uint8ClampedArray | null => {
      if (sampleCanvas.width !== sw || sampleCanvas.height !== sh) {
        sampleCanvas.width = sw;
        sampleCanvas.height = sh;
      }
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      const sc = Math.max(sw / iw, sh / ih);
      const dw = iw * sc;
      const dh = ih * sc;
      sampleCtx.clearRect(0, 0, sw, sh);
      sampleCtx.drawImage(img, (sw - dw) * 0.5, (sh - dh) * 0.5, dw, dh);
      try {
        return sampleCtx.getImageData(0, 0, sw, sh).data;
      } catch {
        return null;
      }
    };

    const drawFrame = () => {
      if (!img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) return;

      const style = styleRef.current;
      const pad = 3;
      const inner = Math.max(16, size - pad * 2);

      ctx.fillStyle = "#070f17";
      ctx.fillRect(0, 0, size, size);

      if (style === "braille") {
        // Braille sub-píxel 2×4 real: cada punto muestrea su propia coordenada
        const cellW = 3.2;
        const cellH = 5.6;
        const cols = Math.max(10, Math.floor(inner / cellW));
        const rows = Math.max(8, Math.floor(inner / cellH));
        const sw = cols * 2;
        const sh = rows * 4;
        const pixels = sampleCover(sw, sh);
        if (!pixels) return;

        const ox = (size - cols * cellW) * 0.5;
        const oy = (size - rows * cellH) * 0.5;
        const dotSize = Math.max(1, cellW * 0.34);
        const halfDot = dotSize * 0.5;

        for (let r = 0; r < rows; r++) {
          const py = oy + r * cellH;
          for (let c = 0; c < cols; c++) {
            const px = ox + c * cellW;
            for (let dy = 0; dy < 4; dy++) {
              const sy = r * 4 + dy;
              for (let dx = 0; dx < 2; dx++) {
                const sx = c * 2 + dx;
                const idx4 = (sy * sw + sx) * 4;
                const cr = pixels[idx4]!;
                const cg = pixels[idx4 + 1]!;
                const cb = pixels[idx4 + 2]!;
                const ca = pixels[idx4 + 3]!;
                if (ca < 24) continue;

                const lum = (0.299 * cr + 0.587 * cg + 0.114 * cb) / 255;
                // Mantener los negros puros como vacío oscuro para definir silueta y boca
                if (lum < 0.22) continue;

                const boost = 0.85 + lum * 0.25;
                ctx.fillStyle = `rgb(${Math.min(255, cr * boost + 18) | 0},${
                  Math.min(255, cg * boost + 18) | 0
                },${Math.min(255, cb * boost + 22) | 0})`;
                ctx.fillRect(
                  px + cellW * (0.28 + 0.44 * dx) - halfDot,
                  py + cellH * (0.14 + 0.24 * dy) - halfDot,
                  dotSize,
                  dotSize,
                );
              }
            }
          }
        }
      } else {
        // ASCII fino con vacíos reales en negro
        const { chars } = GLYPHS.ascii;
        const cellH = 4.2;
        const cellW = cellH * 0.6;
        const cols = Math.max(14, Math.floor(inner / cellW));
        const rows = Math.max(12, Math.floor(inner / cellH));
        const pixels = sampleCover(cols, rows);
        if (!pixels) return;

        const ox = (size - cols * cellW) * 0.5;
        const oy = (size - rows * cellH) * 0.5;
        const len = chars.length;

        ctx.font = `700 ${cellH}px ${MONO_FONT}`;
        ctx.textBaseline = "top";

        for (let r = 0; r < rows; r++) {
          const py = oy + r * cellH;
          for (let c = 0; c < cols; c++) {
            const idx4 = (r * cols + c) * 4;
            const cr = pixels[idx4]!;
            const cg = pixels[idx4 + 1]!;
            const cb = pixels[idx4 + 2]!;
            const ca = pixels[idx4 + 3]!;
            if (ca < 24) continue;

            const lum = (0.299 * cr + 0.587 * cg + 0.114 * cb) / 255;
            if (lum < 0.16) continue;

            const mapped = Math.pow((lum - 0.16) / 0.84, 0.85);
            const gIdx = clamp(Math.floor(mapped * (len - 1) + 0.5), 1, len - 1);
            ctx.fillStyle = `rgb(${Math.min(255, cr * 1.05 + 16) | 0},${
              Math.min(255, cg * 1.05 + 16) | 0
            },${Math.min(255, cb * 1.05 + 20) | 0})`;
            ctx.fillText(chars[gIdx]!, ox + c * cellW, py);
          }
        }
      }

      drawnOnce = true;
    };

    const loop = (now: number) => {
      if (now - lastDraw >= 55) {
        lastDraw = now;
        drawFrame();
      }
      if (!reduced || !drawnOnce) {
        raf = requestAnimationFrame(loop);
      }
    };

    const onLoad = () => {
      drawFrame();
    };
    img.addEventListener("load", onLoad);
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      img.removeEventListener("load", onLoad);
    };
  }, [src, size, glyphStyle]);

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-white/20 bg-[#070f17]/85 shadow-[0_14px_34px_-12px_rgba(0,0,0,0.65)] backdrop-blur-md ${className}`}
      style={{ width: size, height: size }}
      title={alt}
    >
      {/* Imagen fuente viva con tamaño real para que el navegador avance los frames del WebP */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[0.001]"
      />
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="relative z-10 block h-full w-full"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 rounded-2xl bg-gradient-to-br from-white/15 via-transparent to-black/20"
      />
    </div>
  );
}
