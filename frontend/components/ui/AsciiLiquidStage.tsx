"use client";

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { Upload, X } from "lucide-react";
import {
  FX_CELL,
  FX_LIFE,
  FX_SWEEP,
  GLYPHS,
  HOLD_EMIT_EVERY,
  HOLD_FULL,
  MAX_RIPPLES,
  MONO_FONT,
  RIPPLE_LIFE,
  SPEED_MAP,
  UI_FONT,
  clamp,
  createGLRenderer,
  drawBackgroundGlyphs,
  drawGlyph,
  drawImageSharp,
  drawLensGlyphs,
  drawPainted,
  prefersReducedMotion,
  sampleAt,
  type FxCell,
  type GlyphStyle,
  type MotionSpeed,
  type Rgb,
  type WaterEngine,
  type WaterRect,
  type WaterSurface,
} from "@/lib/asciiLiquidWater";
import {
  compressImageFileForStage,
  useAsciiStagePrefs,
} from "@/lib/asciiStageCache";

export interface AsciiLiquidStageHandle {
  ripple: (strength?: number) => void;
  dissolve: (originEl: Element | null, onDone: () => void) => void;
  resetDissolve: () => void;
}

export interface AsciiLiquidStageProps {
  motionSpeed?: MotionSpeed;
  glyphStyle?: GlyphStyle;
  backgroundGlyphOpacity?: number;
  customImageSrc?: string | null;
  showImageUpload?: boolean;
  showGlyphToggle?: boolean;
  /** Clave en localStorage para recordar fondo elegido y estilo ASCII/Braille. Pasar `null` para desactivar. */
  storageKey?: string | null;
  onImageChange?: (file: File | null) => void;
  cardAriaLabel?: string;
  paperColor?: string;
  className?: string;
  /** Optional overlay rendered behind the dissolving scene (e.g. success screen). */
  underlay?: React.ReactNode;
  sceneHidden?: boolean;
  /** Optional subtle overlay inside the left ASCII lens (bottom-left badge, etc.). */
  lensOverlay?: React.ReactNode;
  /** Optional element rendered directly above the bottom ASCII/Upload pill. */
  aboveControls?: (glyphStyle: GlyphStyle) => React.ReactNode;
  children: React.ReactNode;
}

const FOCUS_ON_DARK =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70";

/**
 * Reusable split-card stage over living water (or custom image via WebGL ripples)
 * with an interactive coloured ASCII/Braille glass lens on the left and a crisp
 * editorial panel on the right.
 */
export const AsciiLiquidStage = forwardRef<AsciiLiquidStageHandle, AsciiLiquidStageProps>(
  function AsciiLiquidStage(
    {
      motionSpeed = "flow",
      glyphStyle: initialGlyphStyle = "ascii",
      backgroundGlyphOpacity = 0.32,
      customImageSrc = null,
      showImageUpload = true,
      showGlyphToggle = true,
      storageKey = "ascii-liquid-stage:v1",
      onImageChange,
      cardAriaLabel = "Acceso",
      paperColor = "#f4f0e8",
      className = "",
      underlay,
      sceneHidden = false,
      lensOverlay,
      aboveControls,
      children,
    },
    ref,
  ) {
    const {
      prefs: cachedPrefs,
      setGlyphStyle: persistGlyphStyle,
      setImage: persistImage,
    } = useAsciiStagePrefs(storageKey);
    const [localUploadedImage, setLocalUploadedImage] = useState<{
      src: string;
      name: string;
    } | null>(null);
    const [localGlyphStyle, setLocalGlyphStyle] = useState<GlyphStyle | null>(null);
    const [imageError, setImageError] = useState<string | null>(null);
    const [dragging, setDragging] = useState(false);

    const activeGlyphStyle: GlyphStyle =
      localGlyphStyle ?? cachedPrefs.glyphStyle ?? initialGlyphStyle;
    const uploadedImage = storageKey ? cachedPrefs.image : localUploadedImage;
    const effectiveImageSrc = uploadedImage ? uploadedImage.src : customImageSrc;

    const containerRef = useRef<HTMLDivElement | null>(null);
    const sceneRef = useRef<HTMLDivElement | null>(null);
    const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const fxCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const lensCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const bgGlyphCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const bgGlyphOpacityRef = useRef(backgroundGlyphOpacity);
    const lensContainerRef = useRef<HTMLDivElement | null>(null);
    const formPanelRef = useRef<HTMLDivElement | null>(null);
    const holdRingRef = useRef<HTMLDivElement | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const dragDepth = useRef(0);

    const [initialEngine] = useState<WaterEngine>(() => ({
      time: 0,
      speed: SPEED_MAP[motionSpeed] ?? 1.0,
      glyphStyle: initialGlyphStyle,
      chop: 1.28,
      glare: 1.22,
      wakeIntensity: 0.18,
      vw: 1200,
      vh: 800,
      dpr: 1,
      lensRect: { left: 0, top: 0, width: 560, height: 620 },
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
      const eng = engineRef.current;
      eng.speed = prefersReducedMotion() ? 0 : SPEED_MAP[motionSpeed] ?? 1.0;
      eng.dirty = true;
    }, [motionSpeed]);

    useEffect(() => {
      engineRef.current.glyphStyle = activeGlyphStyle;
      engineRef.current.dirty = true;
    }, [activeGlyphStyle]);

    useEffect(() => {
      bgGlyphOpacityRef.current = clamp(backgroundGlyphOpacity, 0, 1);
      engineRef.current.dirty = true;
    }, [backgroundGlyphOpacity]);

    // Decode custom image into full-res GPU texture source + small CPU sampling buffer
    useEffect(() => {
      const eng = engineRef.current;
      if (!effectiveImageSrc) {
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

        const cap = Math.min(eng.maxTexture, 4096);
        const big = Math.min(1, cap / Math.max(iw, ih));
        const full = document.createElement("canvas");
        full.width = Math.max(1, Math.round(iw * big));
        full.height = Math.max(1, Math.round(ih * big));
        const fctx = full.getContext("2d");
        if (!fctx) return;
        fctx.imageSmoothingQuality = "high";
        fctx.drawImage(img, 0, 0, full.width, full.height);

        const small = Math.min(1, 480 / Math.max(iw, ih));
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
      img.onerror = () => {
        if (!cancelled) setImageError("No se pudo cargar esa imagen.");
      };
      img.src = effectiveImageSrc;
      return () => {
        cancelled = true;
      };
    }, [effectiveImageSrc]);

    const spawnRipple = useCallback(
      (normX: number, normY: number, baseStrength = 0.32, maxAge = RIPPLE_LIFE, bg = true) => {
        const eng = engineRef.current;
        eng.ripples.push({
          x: normX,
          y: normY,
          age: 0,
          maxAge,
          strength: baseStrength * eng.wakeIntensity,
          bg,
        });
        if (eng.ripples.length > MAX_RIPPLES) eng.ripples.shift();
      },
      [],
    );

    const rippleFromLens = useCallback(
      (strength = 1.4) => {
        const eng = engineRef.current;
        const lr = eng.lensRect;
        spawnRipple(
          (lr.left + lr.width / 2) / Math.max(1, eng.vw),
          (lr.top + lr.height / 2) / Math.max(1, eng.vh),
          strength,
        );
      },
      [spawnRipple],
    );

    const startDissolve = useCallback(
      (originEl: Element | null, onDone: () => void) => {
        const eng = engineRef.current;
        const container = containerRef.current;
        if (!container || prefersReducedMotion()) {
          onDone();
          return;
        }
        const cb = container.getBoundingClientRect();
        const rel = (el: Element | null): WaterRect | null => {
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return {
            left: r.left - cb.left,
            top: r.top - cb.top,
            width: r.width,
            height: r.height,
          };
        };
        const inside = (r: WaterRect | null, x: number, y: number) =>
          !!r && x >= r.left && x <= r.left + r.width && y >= r.top && y <= r.top + r.height;

        const btn = rel(originEl);
        const ox = btn ? btn.left + btn.width / 2 : eng.vw / 2;
        const oy = btn ? btn.top + btn.height / 2 : eng.vh / 2;
        const form = rel(formPanelRef.current);
        const maxR = Math.max(
          Math.hypot(ox, oy),
          Math.hypot(eng.vw - ox, oy),
          Math.hypot(ox, eng.vh - oy),
          Math.hypot(eng.vw - ox, eng.vh - oy),
        );

        const cellH = FX_CELL;
        const cellW = cellH * 0.6;
        const chars = (GLYPHS[eng.glyphStyle] || GLYPHS.ascii).chars;
        const cells: FxCell[] = [];
        for (let y = 0; y < eng.vh; y += cellH) {
          for (let x = 0; x < eng.vw; x += cellW) {
            const cx = x + cellW / 2;
            const cy = y + cellH / 2;
            let color: string;
            let lum: number;
            if (inside(form, cx, cy)) {
              const k = 0.88 + Math.random() * 0.12;
              color = `rgb(${(244 * k) | 0},${(240 * k) | 0},${(232 * k) | 0})`;
              lum = 0.5 + Math.random() * 0.5;
            } else {
              const col = sampleAt(eng, cx / eng.vw, cy / eng.vh);
              lum = (0.299 * col.r + 0.587 * col.g + 0.114 * col.b) / 255;
              color = `rgb(${Math.min(255, col.r * 1.05 + 25) | 0},${
                Math.min(255, col.g * 1.05 + 25) | 0
              },${Math.min(255, col.b * 1.05 + 30) | 0})`;
            }
            const dist = Math.hypot(cx - ox, cy - oy) + 0.001;
            const idx = clamp(Math.floor(lum * (chars.length - 1) + 0.5), 1, chars.length - 1);
            const push = 24 + Math.random() * 46;
            cells.push({
              x,
              y,
              delay: FX_SWEEP * Math.sqrt(dist / maxR) + Math.random() * 0.06,
              idx,
              color,
              vx: ((cx - ox) / dist) * push + (Math.random() - 0.5) * 20,
              vy: ((cy - oy) / dist) * push * 0.6 - (20 + Math.random() * 60),
            });
          }
        }

        spawnRipple(ox / eng.vw, oy / eng.vh, 3.5, 2.6);
        eng.fx = {
          start: performance.now(),
          ox,
          oy,
          maxR: maxR + 80,
          cellH,
          style: eng.glyphStyle,
          chars,
          cells,
          onDone,
        };
      },
      [spawnRipple],
    );

    const resetDissolve = useCallback(() => {
      const scene = sceneRef.current;
      if (scene) {
        scene.style.webkitMaskImage = "";
        scene.style.maskImage = "";
      }
      engineRef.current.fx = null;
      rippleFromLens(1.6);
    }, [rippleFromLens]);

    useImperativeHandle(
      ref,
      () => ({
        ripple: rippleFromLens,
        dissolve: startDissolve,
        resetDissolve,
      }),
      [rippleFromLens, startDissolve, resetDissolve],
    );

    // Resize + 60fps animation loop
    useEffect(() => {
      const eng = engineRef.current;
      const bg = bgCanvasRef.current;
      const glCanvas = glCanvasRef.current;
      const lens = lensCanvasRef.current;
      const bgGlyphs = bgGlyphCanvasRef.current;
      const fxCanvas = fxCanvasRef.current;
      if (!bg || !lens || !glCanvas || !fxCanvas || !bgGlyphs) return;

      const bgCtx = bg.getContext("2d", { alpha: false });
      const lensCtx = lens.getContext("2d");
      const bgGlyphCtx = bgGlyphs.getContext("2d");
      const fxCtx = fxCanvas.getContext("2d");
      if (!bgCtx || !lensCtx || !bgGlyphCtx || !fxCtx) return;

      const glr = createGLRenderer(glCanvas);
      if (glr) eng.maxTexture = glr.maxTexture;

      const makeSurface = (): WaterSurface => {
        const c = document.createElement("canvas");
        return { canvas: c, ctx: c.getContext("2d") as CanvasRenderingContext2D, img: null };
      };
      const bgSurface = makeSurface();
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

      const updateDimensions = () => {
        if (!containerRef.current || !lensContainerRef.current) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cb = containerRef.current.getBoundingClientRect();
        const lb = lensContainerRef.current.getBoundingClientRect();

        eng.dpr = dpr;
        eng.vw = Math.max(320, cb.width);
        eng.vh = Math.max(320, cb.height);
        eng.lensRect = {
          left: lb.left - cb.left,
          top: lb.top - cb.top,
          width: Math.max(1, lb.width),
          height: Math.max(1, lb.height),
        };

        const W = Math.round(eng.vw * dpr);
        const H = Math.round(eng.vh * dpr);
        bg.width = W;
        bg.height = H;
        bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        fxCanvas.width = W;
        fxCanvas.height = H;
        fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        bgGlyphs.width = W;
        bgGlyphs.height = H;
        bgGlyphCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (glr) glr.resize(W, H);

        const LW = Math.round(eng.lensRect.width * dpr);
        const LH = Math.round(eng.lensRect.height * dpr);
        lens.width = LW;
        lens.height = LH;
        lensCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

        eng.dirty = true;
      };

      let imageMode = false;
      let frameNo = 0;
      let lastGlyphKey = "";
      const renderScene = () => {
        frameNo++;
        if (eng.texDirty && eng.artSource) {
          if (glr) glr.upload(eng.artSource);
          eng.texDirty = false;
        }
        const useGL = !!(glr && eng.art && eng.artSource);
        if (useGL !== imageMode) {
          imageMode = useGL;
          glCanvas.style.opacity = useGL ? "1" : "0";
        }
        const lr = eng.lensRect;
        const hasImage = !!eng.artSource;
        const bgRipple = eng.ripples.some((r) => r.bg);

        if (useGL && glr) glr.draw(eng, fullRect(), false, true);
        else if (hasImage && eng.artSource) drawImageSharp(bgCtx, eng.artSource, eng);
        else drawPainted(bgCtx, bgSurface, eng, 0, 0, eng.vw, eng.vh, 6);

        const key = `${eng.vw}x${eng.vh}|${eng.glyphStyle}|${bgGlyphOpacityRef.current}|${hasImage}|${eng.art ? eng.art.w : 0}`;
        const glyphsDue = hasImage
          ? key !== lastGlyphKey || bgRipple || eng.dirty
          : key !== lastGlyphKey || eng.speed === 0 || frameNo % 3 === 0 || eng.dirty;
        if (glyphsDue) {
          drawBackgroundGlyphs(
            bgGlyphCtx,
            eng,
            bgGlyphOpacityRef.current,
            hasImage ? readStill : readPainted,
          );
          lastGlyphKey = key;
        }

        const palette = GLYPHS[eng.glyphStyle] || GLYPHS.ascii;
        const inset = lr.width < 400 ? 18 : 32;
        drawLensGlyphs(lensCtx, eng, lr, palette.cellSize * 1.5, palette.chars, inset);
      };

      const renderFx = (now: number) => {
        const fx = eng.fx;
        const scene = sceneRef.current;
        if (!fx || !scene) return;
        const t = (now - fx.start) / 1000;
        const R = fx.maxR * Math.pow(clamp(t / FX_SWEEP, 0, 1), 2);
        const edge = 70;
        const mask = `radial-gradient(circle at ${fx.ox}px ${fx.oy}px, transparent ${R}px, #000 ${
          R + edge
        }px)`;
        scene.style.webkitMaskImage = mask;
        scene.style.maskImage = mask;

        fxCtx.clearRect(0, 0, eng.vw, eng.vh);
        fxCtx.font = `600 ${fx.cellH}px ${MONO_FONT}`;
        fxCtx.textBaseline = "top";
        for (let i = 0; i < fx.cells.length; i++) {
          const c = fx.cells[i]!;
          const a = t - c.delay;
          if (a < 0 || a > FX_LIFE) continue;
          fxCtx.globalAlpha = 1 - a / FX_LIFE;
          fxCtx.fillStyle = c.color;
          drawGlyph(
            fxCtx,
            fx.style,
            fx.chars,
            c.idx,
            c.x + c.vx * a,
            c.y + c.vy * a - 90 * a * a,
            fx.cellH * 0.6,
            fx.cellH,
          );
        }
        fxCtx.globalAlpha = 1;

        if (t > FX_SWEEP + FX_LIFE + 0.1) {
          fxCtx.clearRect(0, 0, eng.vw, eng.vh);
          const done = fx.onDone;
          eng.fx = null;
          done();
        }
      };

      const updateHold = (now: number) => {
        const h = eng.hold;
        const ring = holdRingRef.current;
        if (!h.active) {
          if (ring && ring.style.opacity !== "0") ring.style.opacity = "0";
          return;
        }
        const charge = clamp((now - h.start) / HOLD_FULL, 0, 1);
        if (now - h.lastEmit > HOLD_EMIT_EVERY) {
          h.lastEmit = now;
          spawnRipple(h.x / eng.vw, h.y / eng.vh, 0.5 + 1.3 * charge, 1.6);
        }
        if (ring) {
          const size = 28 + 90 * charge;
          ring.style.opacity = String(0.25 + 0.6 * charge);
          ring.style.transform = `translate(${h.x - size / 2}px, ${h.y - size / 2}px)`;
          ring.style.width = `${size}px`;
          ring.style.height = `${size}px`;
        }
      };

      updateDimensions();
      const ro = new ResizeObserver(updateDimensions);
      if (containerRef.current) ro.observe(containerRef.current);
      if (lensContainerRef.current) ro.observe(lensContainerRef.current);
      window.addEventListener("resize", updateDimensions);
      window.addEventListener("scroll", updateDimensions, { passive: true });

      let raf = 0;
      let last = performance.now();
      const frame = (now: number) => {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        eng.time += dt * eng.speed;

        updateHold(now);

        if (eng.ripples.length) {
          for (const rp of eng.ripples) rp.age += dt;
          eng.ripples = eng.ripples.filter((rp) => rp.age < rp.maxAge);
          eng.dirty = true;
        }

        if (eng.speed > 0 || eng.dirty || eng.texDirty) {
          renderScene();
          eng.dirty = false;
        }
        if (eng.fx) renderFx(now);
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);

      return () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        window.removeEventListener("resize", updateDimensions);
        window.removeEventListener("scroll", updateDimensions);
      };
    }, [spawnRipple]);

    useEffect(() => {
      const release = () => {
        const eng = engineRef.current;
        const h = eng.hold;
        if (!h.active) return;
        const charge = clamp((performance.now() - h.start) / HOLD_FULL, 0, 1);
        h.active = false;
        if (charge > 0.25) spawnRipple(h.x / eng.vw, h.y / eng.vh, 2 + 3.5 * charge, 3.2);
      };
      window.addEventListener("pointerup", release);
      window.addEventListener("pointercancel", release);
      window.addEventListener("blur", release);
      return () => {
        window.removeEventListener("pointerup", release);
        window.removeEventListener("pointercancel", release);
        window.removeEventListener("blur", release);
      };
    }, [spawnRipple]);

    const local = (e: { clientX: number; clientY: number }) => {
      const rect = containerRef.current!.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    const handlePointerMove = (e: React.PointerEvent) => {
      if (sceneHidden) return;
      const eng = engineRef.current;
      const p = local(e);
      if (eng.hold.active) {
        eng.hold.x = p.x;
        eng.hold.y = p.y;
        return;
      }
      const nx = p.x / eng.vw;
      const ny = p.y / eng.vh;
      const dx = nx - eng.lastPointer.x;
      const dy = ny - eng.lastPointer.y;
      if (dx * dx + dy * dy > 0.0009) {
        spawnRipple(nx, ny, 0.32, RIPPLE_LIFE, false);
        eng.lastPointer = { x: nx, y: ny };
      }
    };

    const handlePointerDown = (e: React.PointerEvent) => {
      if (sceneHidden || e.button !== 0) return;
      const target = e.target as HTMLElement;
      if (target.closest("input, button, a, label, select, textarea, [data-no-ripple]")) return;
      const eng = engineRef.current;
      const p = local(e);
      spawnRipple(p.x / eng.vw, p.y / eng.vh, 1.2);
      const now = performance.now();
      eng.hold = { active: true, x: p.x, y: p.y, start: now, lastEmit: now };
    };

    const loadFile = (file: File | null | undefined) => {
      if (!file) return;
      if (!file.type.startsWith("image/")) {
        setImageError("Elegí un archivo de imagen.");
        return;
      }
      setImageError(null);
      void compressImageFileForStage(file)
        .then((dataUrl) => {
          const next = { src: dataUrl, name: file.name };
          if (storageKey) {
            persistImage(next);
          } else {
            setLocalUploadedImage(next);
          }
          onImageChange?.(file);
          rippleFromLens(1.8);
        })
        .catch(() => {
          setImageError("No se pudo leer esa imagen.");
        });
    };

    const clearImage = () => {
      if (storageKey) {
        persistImage(null);
      } else {
        setLocalUploadedImage(null);
      }
      setImageError(null);
      onImageChange?.(null);
    };

    const hasFiles = (e: React.DragEvent) =>
      Array.from(e.dataTransfer?.types || []).includes("Files");

    return (
      <div
        ref={containerRef}
        onPointerMove={handlePointerMove}
        onPointerDown={handlePointerDown}
        onDragEnter={(e) => {
          if (!showImageUpload || !hasFiles(e)) return;
          e.preventDefault();
          dragDepth.current += 1;
          setDragging(true);
        }}
        onDragOver={(e) => {
          if (showImageUpload && hasFiles(e)) e.preventDefault();
        }}
        onDragLeave={() => {
          dragDepth.current = Math.max(0, dragDepth.current - 1);
          if (dragDepth.current === 0) setDragging(false);
        }}
        onDrop={(e) => {
          if (!showImageUpload || !hasFiles(e)) return;
          e.preventDefault();
          dragDepth.current = 0;
          setDragging(false);
          loadFile(e.dataTransfer.files[0]);
        }}
        className={`relative isolate min-h-[100svh] w-full touch-manipulation select-none overflow-hidden bg-[#06111c] antialiased ${className}`}
        style={{ fontFamily: UI_FONT }}
      >
        {underlay}

        <div
          ref={sceneRef}
          aria-hidden={sceneHidden || undefined}
          className={`absolute inset-0 ${sceneHidden ? "invisible" : ""}`}
        >
          <canvas ref={bgCanvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />
          <canvas
            ref={glCanvasRef}
            aria-hidden="true"
            className="absolute inset-0 h-full w-full transition-opacity duration-500"
            style={{ opacity: 0 }}
          />
          <canvas
            ref={bgGlyphCanvasRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(130%_100%_at_50%_45%,transparent_55%,rgba(3,10,18,0.45))]"
          />

          <main
            className={`relative z-10 flex min-h-[100svh] items-center justify-center px-4 pt-8 sm:px-8 sm:pt-10 ${
              aboveControls ? "pb-32 sm:pb-36" : "pb-20"
            }`}
          >
            <section
              aria-label={cardAriaLabel}
              className="isolate grid w-full max-w-[1040px] overflow-hidden rounded-3xl shadow-[0_50px_120px_-40px_rgba(0,0,0,0.75)] ring-1 ring-white/40 [transform:translateZ(0)] md:min-h-[min(580px,calc(100svh-140px))] md:grid-cols-2"
            >
              {/* Lente izquierdo ASCII / Braille */}
              <div
                ref={lensContainerRef}
                className="relative h-36 overflow-hidden rounded-t-3xl bg-[#0a1520] sm:h-48 md:h-auto md:rounded-l-3xl md:rounded-tr-none"
              >
                <canvas
                  ref={lensCanvasRef}
                  aria-hidden="true"
                  className="absolute inset-0 h-full w-full"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/[0.12] via-transparent to-black/10"
                />
                {lensOverlay}
              </div>

              {/* Panel derecho editorial (siempre papel cálido claro, aislado de data-theme="night") */}
              <div
                ref={formPanelRef}
                data-no-ripple
                className="keep-light relative flex select-text flex-col rounded-b-3xl px-6 py-7 text-[#151310] sm:px-10 sm:py-9 md:rounded-r-3xl md:rounded-bl-none lg:px-12"
                style={{ backgroundColor: paperColor, colorScheme: "light" }}
              >
                {children}
              </div>
            </section>
          </main>

          {/* Barra inferior sutil: badge opcional arriba + subir fondo custom + toggle ASCII/Braille */}
          {(aboveControls || showImageUpload || showGlyphToggle) && (
            <div className="absolute inset-x-0 bottom-4 z-20 flex flex-col items-center gap-2.5 px-4 sm:bottom-5">
              {aboveControls && (
                <div data-no-ripple className="flex items-center justify-center">
                  {aboveControls(activeGlyphStyle)}
                </div>
              )}
              {imageError && (
                <p
                  role="alert"
                  className="rounded-full bg-rose-500/90 px-3 py-1 text-[12px] font-medium text-white"
                >
                  {imageError}
                </p>
              )}
              {(showImageUpload || showGlyphToggle) && (
                <div
                  data-no-ripple
                  className="flex items-center gap-1 rounded-full border border-white/15 bg-[#06121f]/55 p-1 text-white backdrop-blur-xl"
                >
                  {showGlyphToggle && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextStyle: GlyphStyle =
                          activeGlyphStyle === "ascii" ? "braille" : "ascii";
                        if (storageKey) persistGlyphStyle(nextStyle);
                        else setLocalGlyphStyle(nextStyle);
                        rippleFromLens(1.2);
                      }}
                      title="Cambiar estilo de glifos (ASCII / Braille)"
                      className={`inline-flex h-8 cursor-pointer items-center rounded-full px-3 font-mono text-[11px] font-semibold uppercase tracking-wider text-white/85 transition-colors hover:bg-white/10 ${FOCUS_ON_DARK}`}
                    >
                      {activeGlyphStyle}
                    </button>
                  )}

                  {showImageUpload && (
                    <>
                      {showGlyphToggle && <span className="h-4 w-px bg-white/15" aria-hidden />}
                      {effectiveImageSrc ? (
                        <>
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            title="Cambiar imagen de fondo"
                            className={`flex cursor-pointer items-center gap-2 rounded-full py-0.5 pl-0.5 pr-2 transition-colors hover:bg-white/10 ${FOCUS_ON_DARK}`}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={effectiveImageSrc}
                              alt="Escena actual"
                              className="h-7 w-7 rounded-full object-cover ring-1 ring-white/40"
                            />
                            <span className="max-w-[130px] truncate text-[12px] text-white/85">
                              {uploadedImage?.name || "Imagen"}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={clearImage}
                            aria-label="Quitar imagen"
                            title="Volver al estanque"
                            className={`grid h-7 w-7 cursor-pointer place-items-center rounded-full text-white/70 transition-colors hover:bg-white/15 hover:text-white ${FOCUS_ON_DARK}`}
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[12px] font-medium text-white/90 transition-colors hover:bg-white/10 ${FOCUS_ON_DARK}`}
                        >
                          <Upload className="h-3.5 w-3.5" />
                          Fondo propio
                        </button>
                      )}
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          loadFile(e.target.files?.[0]);
                          e.target.value = "";
                        }}
                        className="hidden"
                      />
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Anillo hold-to-charge */}
          <div
            ref={holdRingRef}
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-0 z-30 rounded-full border border-white/80 shadow-[0_0_24px_rgba(255,255,255,0.35)]"
            style={{ opacity: 0, width: 28, height: 28, transition: "opacity 200ms" }}
          />
        </div>

        {/* Partículas de disolución */}
        <canvas
          ref={fxCanvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-40 h-full w-full"
        />

        {/* Overlay drag & drop */}
        {dragging && (
          <div className="pointer-events-none absolute inset-3 z-50 grid place-items-center rounded-3xl border-2 border-dashed border-white/70 bg-[#06121f]/40 backdrop-blur-sm">
            <p className="rounded-full bg-white/90 px-4 py-2 text-[14px] font-medium text-[#151310]">
              Soltá una imagen para cambiar la escena
            </p>
          </div>
        )}
      </div>
    );
  },
);
