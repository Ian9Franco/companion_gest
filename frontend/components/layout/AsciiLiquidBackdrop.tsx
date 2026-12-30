"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  MAX_RIPPLES,
  RIPPLE_LIFE,
  createGLRenderer,
  drawBackgroundGlyphs,
  drawImageSharp,
  drawPainted,
  prefersReducedMotion,
  sampleAt,
  type Rgb,
  type WaterEngine,
  type WaterRect,
  type WaterSurface,
} from "@/lib/asciiLiquidWater";
import { useAsciiStagePrefs } from "@/lib/asciiStageCache";

const LOGIN_SCENE_STORAGE_KEY = "companion:ascii-login-scene:v1";

interface AsciiLiquidBackdropProps {
  paused?: boolean;
}

interface BackdropTone {
  glass: boolean;
  night: boolean;
}

function readBackdropTone(): BackdropTone {
  if (typeof document === "undefined") return { glass: false, night: false };
  const root = document.documentElement;
  return {
    glass: root.getAttribute("data-glass-theme") === "on",
    night: root.getAttribute("data-theme") === "night",
  };
}

/**
 * Fondo animado global "ASCII Liquid" para el dashboard.
 * Reutiliza el mismo estanque vivo / imagen propia y estilo ASCII/Braille
 * cacheados desde el login, sin interceptar clics ni scroll.
 */
export function AsciiLiquidBackdrop({ paused = false }: AsciiLiquidBackdropProps) {
  const { prefs } = useAsciiStagePrefs(LOGIN_SCENE_STORAGE_KEY);
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const glyphCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pausedRef = useRef(paused);
  const scrollingRef = useRef(false);
  const [tone, setTone] = useState<BackdropTone>(readBackdropTone);
  const glassRef = useRef(tone.glass);

  useEffect(() => {
    glassRef.current = tone.glass;
  }, [tone.glass]);

  const customImageSrc = prefs.image?.src ?? null;
  const glyphStyle = prefs.glyphStyle ?? "ascii";

  const [initialEngine] = useState<WaterEngine>(() => ({
    time: 0,
    speed: 0.45,
    glyphStyle,
    chop: 1.15,
    glare: 1.1,
    wakeIntensity: 0.14,
    vw: 1280,
    vh: 800,
    dpr: 1,
    lensRect: { left: 0, top: 0, width: 1, height: 1 },
    ripples: [],
    lastPointer: { x: -1, y: -1 },
    art: null,
    artSource: null,
    maxTexture: 4096,
    texDirty: false,
    dirty: true,
    hold: { active: false, x: 0, y: 0, start: 0, lastEmit: 0 },
    fx: null,
  }));
  const engineRef = useRef<WaterEngine>(initialEngine);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    const eng = engineRef.current;
    eng.glyphStyle = glyphStyle;
    eng.dirty = true;
  }, [glyphStyle]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const sync = () => setTone(readBackdropTone());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-glass-theme", "data-flavor"],
    });
    return () => observer.disconnect();
  }, []);

  // Decodifica la imagen propia cacheada (si el usuario eligió una en el login)
  useEffect(() => {
    const eng = engineRef.current;
    if (!customImageSrc) {
      eng.art = null;
      eng.artSource = null;
      eng.dirty = true;
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (cancelled) return;
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      const cap = Math.min(eng.maxTexture, 2048);
      const big = Math.min(1, cap / Math.max(iw, ih));
      const full = document.createElement("canvas");
      full.width = Math.max(1, Math.round(iw * big));
      full.height = Math.max(1, Math.round(ih * big));
      const fctx = full.getContext("2d");
      if (!fctx) return;
      fctx.imageSmoothingQuality = "high";
      fctx.drawImage(img, 0, 0, full.width, full.height);

      const small = Math.min(1, 360 / Math.max(iw, ih));
      const sw = Math.max(1, Math.round(iw * small));
      const sh = Math.max(1, Math.round(ih * small));
      const sCanvas = document.createElement("canvas");
      sCanvas.width = sw;
      sCanvas.height = sh;
      const sctx = sCanvas.getContext("2d", { willReadFrequently: true });
      if (!sctx) return;
      sctx.drawImage(img, 0, 0, sw, sh);

      eng.art = { data: sctx.getImageData(0, 0, sw, sh).data, w: sw, h: sh };
      eng.artSource = full;
      eng.texDirty = true;
      eng.dirty = true;
    };
    img.src = customImageSrc;
    return () => {
      cancelled = true;
    };
  }, [customImageSrc]);

  useEffect(() => {
    const bg = bgCanvasRef.current;
    const glCanvas = glCanvasRef.current;
    const glyphs = glyphCanvasRef.current;
    if (!bg || !glCanvas || !glyphs) return;

    const bgCtx = bg.getContext("2d", { alpha: false });
    const glyphCtx = glyphs.getContext("2d");
    if (!bgCtx || !glyphCtx) return;

    const eng = engineRef.current;
    const reduced = prefersReducedMotion();
    eng.speed = reduced ? 0 : 0.45;

    const glr = createGLRenderer(glCanvas);
    if (glr) eng.maxTexture = glr.maxTexture;

    const off = document.createElement("canvas");
    const bgSurface: WaterSurface = {
      canvas: off,
      ctx: off.getContext("2d") as CanvasRenderingContext2D,
      img: null,
    };

    const readPainted = (u: number, v: number): Rgb => {
      const img = bgSurface.img;
      if (!img) return { r: 0, g: 0, b: 0 };
      const x = Math.min(img.width - 1, Math.round(u * (img.width - 1)));
      const y = Math.min(img.height - 1, Math.round(v * (img.height - 1)));
      const i = (y * img.width + x) * 4;
      return { r: img.data[i]!, g: img.data[i + 1]!, b: img.data[i + 2]! };
    };
    const readStill = (u: number, v: number): Rgb => sampleAt(eng, u, v, false, true);
    const fullRect = (): WaterRect => ({ left: 0, top: 0, width: eng.vw, height: eng.vh });

    const resize = () => {
      // DPR 1 en el fondo ambiental: luce idéntico detrás de las cards y reduce 2.25× el fillrate GPU
      const dpr = 1;
      eng.dpr = dpr;
      eng.vw = Math.max(320, window.innerWidth);
      eng.vh = Math.max(320, window.innerHeight);
      const W = Math.round(eng.vw * dpr);
      const H = Math.round(eng.vh * dpr);
      bg.width = W;
      bg.height = H;
      bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      glyphs.width = W;
      glyphs.height = H;
      glyphCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (glr) glr.resize(W, H);
      eng.dirty = true;
    };

    let scrollTimer: number | null = null;
    const onScroll = () => {
      scrollingRef.current = true;
      if (scrollTimer !== null) window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => {
        scrollingRef.current = false;
      }, 140);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (reduced || e.button !== 0) return;
      eng.ripples.push({
        x: e.clientX / Math.max(1, eng.vw),
        y: e.clientY / Math.max(1, eng.vh),
        age: 0,
        maxAge: RIPPLE_LIFE,
        strength: 0.75 * eng.wakeIntensity,
        bg: true,
      });
      if (eng.ripples.length > MAX_RIPPLES) eng.ripples.shift();
      eng.dirty = true;
    };

    resize();
    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });

    let imageMode = false;
    let lastGlyphKey = "";
    let lastGlyphAt = 0;
    let lastDraw = 0;
    let lastTime = performance.now();
    let raf = 0;

    const render = (now: number) => {
      if (eng.texDirty && eng.artSource) {
        if (glr) glr.upload(eng.artSource);
        eng.texDirty = false;
      }
      const useGL = !!(glr && eng.art && eng.artSource);
      if (useGL !== imageMode) {
        imageMode = useGL;
        glCanvas.style.opacity = useGL ? "1" : "0";
      }
      const hasImage = !!eng.artSource;
      const bgRipple = eng.ripples.some((r) => r.bg);

      if (useGL && glr) glr.draw(eng, fullRect(), false, true);
      else if (hasImage && eng.artSource) drawImageSharp(bgCtx, eng.artSource, eng);
      // Con Liquid Glass activo el fondo ya va difuminado: scale 24 reduce CPU sin pérdida visual
      else drawPainted(bgCtx, bgSurface, eng, 0, 0, eng.vw, eng.vh, glassRef.current ? 24 : 18);

      const glyphInterval = glassRef.current ? 420 : 260;
      const glyphCell = glassRef.current ? 22 : 19;
      const key = `${eng.vw}x${eng.vh}|${eng.glyphStyle}|${hasImage}|${eng.art ? eng.art.w : 0}|${glyphCell}`;
      const glyphsDue = hasImage
        ? key !== lastGlyphKey || bgRipple || eng.dirty
        : key !== lastGlyphKey || eng.speed === 0 || now - lastGlyphAt >= glyphInterval || eng.dirty;
      if (glyphsDue) {
        drawBackgroundGlyphs(glyphCtx, eng, 0.24, hasImage ? readStill : readPainted, glyphCell);
        lastGlyphKey = key;
        lastGlyphAt = now;
      }
    };

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden || pausedRef.current || scrollingRef.current) {
        lastTime = now;
        return;
      }
      // Con Liquid Glass activo cada repaint obliga a Chromium a re-blurrear todas las cards:
      // 8fps (~125ms) mantiene el agua fluida y reduce >55% el costo GPU.
      const minFrameMs = glassRef.current ? 125 : 55;
      if (now - lastDraw < minFrameMs && !eng.dirty && !eng.texDirty) return;
      const dt = Math.min(0.08, (now - lastTime) / 1000);
      lastTime = now;
      lastDraw = now;
      eng.time += dt * eng.speed;

      if (eng.ripples.length) {
        for (const rp of eng.ripples) rp.age += dt;
        eng.ripples = eng.ripples.filter((rp) => rp.age < rp.maxAge);
        eng.dirty = true;
      }

      if (eng.speed > 0 || eng.dirty || eng.texDirty) {
        render(now);
        eng.dirty = false;
      }
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      if (scrollTimer !== null) window.clearTimeout(scrollTimer);
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, []);

  const layerOpacity = tone.glass
    ? tone.night
      ? 0.84
      : 0.78
    : tone.night
      ? 0.42
      : 0.3;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden transition-opacity duration-500"
      style={{
        opacity: layerOpacity,
        contain: "strict",
        transform: "translateZ(0)",
      }}
    >
      <canvas ref={bgCanvasRef} className="absolute inset-0 h-full w-full" />
      <canvas
        ref={glCanvasRef}
        className="absolute inset-0 h-full w-full transition-opacity duration-500"
        style={{ opacity: 0 }}
      />
      <canvas ref={glyphCanvasRef} className="absolute inset-0 h-full w-full" />
      <div
        className="absolute inset-0"
        style={{
          background: tone.night
            ? "radial-gradient(120% 100% at 50% 40%, rgba(4,10,18,0.18), rgba(4,10,18,0.58))"
            : "radial-gradient(120% 100% at 50% 40%, rgba(255,255,255,0.08), rgba(6,17,28,0.28))",
        }}
      />
    </div>
  );
}
