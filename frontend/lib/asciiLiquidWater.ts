/**
 * Pure water-field math, procedural koi pond palette, ASCII/Braille glyph renderers,
 * and WebGL refraction shader for uploaded custom images.
 */

export type MotionSpeed = "flow" | "calm" | "still";
export type GlyphStyle = "ascii" | "braille";

export interface WaterRipple {
  x: number;
  y: number;
  age: number;
  maxAge: number;
  strength: number;
  /** Also disturbs the full-screen background (click, hold, submit). Pointer wake stays in the lens. */
  bg: boolean;
}

export interface WaterRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface WaterArt {
  data: Uint8ClampedArray;
  w: number;
  h: number;
}

export interface FxCell {
  x: number;
  y: number;
  delay: number;
  idx: number;
  color: string;
  vx: number;
  vy: number;
}

export interface DissolveFx {
  start: number;
  ox: number;
  oy: number;
  maxR: number;
  cellH: number;
  style: GlyphStyle;
  chars: string;
  cells: FxCell[];
  onDone: () => void;
}

export interface HoldCharge {
  active: boolean;
  x: number;
  y: number;
  start: number;
  lastEmit: number;
}

export interface WaterEngine {
  time: number;
  speed: number;
  glyphStyle: GlyphStyle;
  chop: number;
  glare: number;
  wakeIntensity: number;
  vw: number;
  vh: number;
  dpr: number;
  lensRect: WaterRect;
  ripples: WaterRipple[];
  lastPointer: { x: number; y: number };
  art: WaterArt | null;
  artSource: HTMLCanvasElement | null;
  maxTexture: number;
  texDirty: boolean;
  dirty: boolean;
  hold: HoldCharge;
  fx: DissolveFx | null;
}

export interface WaterSurface {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  img: ImageData | null;
}

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export const SUBMERGED_BLOBS = [
  { x: 0.06, y: 0.27, rx: 0.07, ry: 0.025, angle: -0.2, r: 165, g: 38, b: 28, weight: 1.2 },
  { x: 0.08, y: 0.42, rx: 0.09, ry: 0.04, angle: -0.35, r: 18, g: 32, b: 52, weight: 1.3 },
  { x: 0.14, y: 0.4, rx: 0.08, ry: 0.035, angle: -0.3, r: 220, g: 92, b: 28, weight: 1.15 },
  { x: 0.28, y: 0.36, rx: 0.13, ry: 0.05, angle: -0.25, r: 242, g: 175, b: 52, weight: 1.1 },
  { x: 0.45, y: 0.4, rx: 0.12, ry: 0.045, angle: -0.2, r: 215, g: 168, b: 58, weight: 1.0 },
  { x: 0.26, y: 0.54, rx: 0.14, ry: 0.055, angle: -0.35, r: 235, g: 98, b: 24, weight: 1.35 },
  { x: 0.18, y: 0.57, rx: 0.09, ry: 0.045, angle: -0.4, r: 212, g: 58, b: 26, weight: 1.3 },
  { x: 0.08, y: 0.59, rx: 0.08, ry: 0.04, angle: -0.3, r: 15, g: 45, b: 92, weight: 1.3 },
  { x: 0.36, y: 0.61, rx: 0.08, ry: 0.05, angle: 0.15, r: 215, g: 64, b: 28, weight: 1.3 },
  { x: 0.47, y: 0.55, rx: 0.11, ry: 0.05, angle: -0.15, r: 230, g: 135, b: 35, weight: 1.1 },
  { x: 0.12, y: 0.72, rx: 0.07, ry: 0.06, angle: 0.1, r: 198, g: 38, b: 24, weight: 1.4 },
  { x: 0.04, y: 0.74, rx: 0.06, ry: 0.07, angle: 0.0, r: 10, g: 18, b: 28, weight: 1.5 },
  { x: 0.21, y: 0.69, rx: 0.09, ry: 0.065, angle: -0.2, r: 38, g: 102, b: 205, weight: 1.25 },
  { x: 0.3, y: 0.73, rx: 0.08, ry: 0.055, angle: 0.25, r: 238, g: 132, b: 32, weight: 1.25 },
  { x: 0.45, y: 0.72, rx: 0.11, ry: 0.07, angle: -0.1, r: 162, g: 196, b: 118, weight: 1.15 },
  { x: 0.56, y: 0.68, rx: 0.09, ry: 0.06, angle: 0.2, r: 235, g: 178, b: 50, weight: 1.2 },
  { x: 0.38, y: 0.84, rx: 0.12, ry: 0.08, angle: -0.25, r: 95, g: 135, b: 78, weight: 1.25 },
  { x: 0.42, y: 0.92, rx: 0.08, ry: 0.06, angle: 0.1, r: 58, g: 122, b: 56, weight: 1.3 },
  { x: 0.76, y: 0.66, rx: 0.09, ry: 0.055, angle: -0.1, r: 14, g: 48, b: 96, weight: 1.35 },
  { x: 0.85, y: 0.82, rx: 0.13, ry: 0.09, angle: 0.15, r: 44, g: 98, b: 52, weight: 1.35 },
  { x: 0.72, y: 0.85, rx: 0.1, ry: 0.08, angle: -0.15, r: 52, g: 108, b: 84, weight: 1.2 },
  { x: 0.26, y: 0.9, rx: 0.08, ry: 0.06, angle: -0.3, r: 238, g: 115, b: 28, weight: 1.4 },
  { x: 0.14, y: 0.92, rx: 0.1, ry: 0.07, angle: -0.35, r: 16, g: 38, b: 72, weight: 1.45 },
  { x: 0.58, y: 0.89, rx: 0.09, ry: 0.075, angle: 0.08, r: 236, g: 112, b: 24, weight: 1.45 },
  { x: 0.68, y: 0.95, rx: 0.08, ry: 0.06, angle: 0.0, r: 175, g: 38, b: 24, weight: 1.4 },
  { x: 0.8, y: 0.95, rx: 0.07, ry: 0.06, angle: -0.1, r: 12, g: 26, b: 58, weight: 1.45 },
  { x: 0.93, y: 0.94, rx: 0.08, ry: 0.06, angle: 0.2, r: 230, g: 118, b: 28, weight: 1.35 },
].map((b) => ({ ...b, cos: Math.cos(b.angle), sin: Math.sin(b.angle) }));

export const GLYPHS: Record<GlyphStyle, { cellSize: number; chars: string }> = {
  ascii: { cellSize: 7, chars: " .:;!)]}?$S0O8" },
  braille: { cellSize: 8, chars: " ⠁⠃⠇⠏⠟⠿⡿⣿" },
};

export const SPEED_MAP: Record<MotionSpeed, number> = {
  flow: 1.0,
  calm: 0.35,
  still: 0.0,
};

export const MAX_RIPPLES = 16;
export const RIPPLE_LIFE = 2.2;
export const FX_SWEEP = 0.85;
export const FX_LIFE = 0.95;
export const FX_CELL = 14;
export const HOLD_FULL = 1400;
export const HOLD_EMIT_EVERY = 170;

export const UI_FONT =
  "var(--font-ui), 'Plus Jakarta Sans', 'DM Sans', ui-sans-serif, system-ui, -apple-system, sans-serif";
export const MONO_FONT =
  "var(--font-code), 'JetBrains Mono', ui-monospace, 'SF Mono', Menlo, monospace";

export const clamp = (v: number, min: number, max: number) =>
  v < min ? min : v > max ? max : v;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const lifeFade = (rp: WaterRipple) =>
  Math.pow(Math.max(0, 1 - rp.age / rp.maxAge), 1.5);

export const prefersReducedMotion = (): boolean =>
  typeof window !== "undefined" &&
  !!window.matchMedia &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const IMG_REFRACT_BASE = 0.004;
const IMG_REFRACT_DEPTH = 0.008;
const IMG_SPEC = 0.18;
const PREVIEW_REFRACT_BOOST = 2.6;

export function evaluateWaveField(
  eng: WaterEngine,
  u: number,
  v: number,
  t: number,
  waves = true,
  bgOnly = false,
) {
  if (!waves && !eng.ripples.length) return { height: 0, slopeX: 0, slopeY: 0 };
  const depthScale = 0.22 + 0.78 * Math.pow(v, 1.15);
  const invDepth = 1.0 / depthScale;

  const px = ((u - 0.5) * 9.0) / Math.sqrt(depthScale);
  const py = Math.pow(v, 0.52) * 26.0;

  const a1 = px * 1.35 + py * 1.85 - t * 2.1;
  const a2 = px * 2.4 - py * 1.45 - t * 1.65;
  const a3 = px * 3.8 + py * 2.9 - t * 2.8;

  const w1 = Math.sin(a1 + 0.7 * Math.sin(px * 0.9 - t * 0.8));
  const w2 = Math.sin(a2 + 0.55 * Math.cos(py * 1.2 + t * 0.9));
  const w3 = Math.cos(a3) * 0.45;
  const w4 = Math.sin((px - py * 0.6) * 4.5 + t * 3.1) * 0.25 * (0.4 + 0.6 * v);

  const c1 = Math.cos(a1);
  const c2 = Math.cos(a2);
  const s3 = Math.sin(a3);
  const yk = invDepth * 0.45;

  const k = waves ? 1 : 0;
  let height = (w1 + w2 * 0.75 + w3 + w4) * 0.45 * k;
  let slopeX = (1.35 * c1 + 1.8 * c2 - 1.71 * s3) * 0.35 * k;
  let slopeY = (1.85 * c1 - 1.0875 * c2 - 1.305 * s3) * yk * 0.35 * k;

  const aspect = eng.vw / Math.max(1, eng.vh);
  for (let i = 0; i < eng.ripples.length; i++) {
    const rp = eng.ripples[i]!;
    if (bgOnly && !rp.bg) continue;
    const dx = (u - rp.x) * aspect;
    const dy = (v - rp.y) / (0.48 + 0.52 * v);
    const dist = Math.sqrt(dx * dx + dy * dy) + 0.0001;
    const band = dist - rp.age * 0.23;

    if (Math.abs(band) < 0.09) {
      const env = Math.exp(-band * band * 260.0) * lifeFade(rp) * rp.strength;
      const phase = band * 85.0 - rp.age * 11.0;
      const c = Math.cos(phase) * env * 3.2;
      height += Math.sin(phase) * env * 0.24;
      slopeX += (dx / dist) * c;
      slopeY += (dy / dist) * c;
    }
  }

  return { height, slopeX, slopeY };
}

export function sampleWaterColor(
  eng: WaterEngine,
  u: number,
  v: number,
  height: number,
  slopeX: number,
  slopeY: number,
  refractBoost = 1,
): Rgb {
  const chop = eng.chop;

  if (eng.art) {
    const art = eng.art;
    const refract = (IMG_REFRACT_BASE + IMG_REFRACT_DEPTH * v) * chop * refractBoost;
    const ru = clamp(u + slopeX * refract, 0, 1);
    const rv = clamp(v + slopeY * refract, 0, 1);
    const sc = Math.max(eng.vw / art.w, eng.vh / art.h);
    const ix = clamp(Math.floor((ru * eng.vw - (eng.vw - art.w * sc) * 0.5) / sc), 0, art.w - 1);
    const iy = clamp(Math.floor((rv * eng.vh - (eng.vh - art.h * sc) * 0.5) / sc), 0, art.h - 1);
    const idx = (iy * art.w + ix) * 4;

    let r = art.data[idx]!;
    let g = art.data[idx + 1]!;
    let b = art.data[idx + 2]!;

    const spec = clamp((height * 0.42 + slopeY * 0.36) * eng.glare * IMG_SPEC, -0.15, 0.35);
    if (spec > 0) {
      r = mix(r, 255, spec);
      g = mix(g, 248, spec);
      b = mix(b, 220, spec * 0.85);
    } else {
      r = mix(r, 8, -spec);
      g = mix(g, 20, -spec);
      b = mix(b, 36, -spec);
    }
    return { r, g, b };
  }

  const refractScale = (0.022 + 0.045 * v) * chop;
  const ru = clamp(u + slopeX * refractScale, 0.0, 1.0);
  const rv = clamp(v + slopeY * refractScale * 0.85, 0.0, 1.0);

  const vPow = Math.pow(v, 0.75);
  let skyR = mix(158, 72, vPow);
  let skyG = mix(206, 146, vPow);
  let skyB = mix(236, 204, vPow);

  const skyTilt = clamp((slopeY * 0.45 + height * 0.55) * chop, -1.0, 1.0);
  if (skyTilt > 0) {
    skyR = mix(skyR, 208, skyTilt * 0.65);
    skyG = mix(skyG, 232, skyTilt * 0.65);
    skyB = mix(skyB, 248, skyTilt * 0.65);
  } else {
    const deepT = -skyTilt * 0.7;
    skyR = mix(skyR, 28, deepT);
    skyG = mix(skyG, 88, deepT);
    skyB = mix(skyB, 142, deepT);
  }

  let subR = 28;
  let subG = 88;
  let subB = 142;
  let totalBlobWeight = 0.0;

  for (let i = 0; i < SUBMERGED_BLOBS.length; i++) {
    const b = SUBMERGED_BLOBS[i]!;
    const dx = ru - b.x;
    const dy = rv - b.y;
    if (Math.abs(dx) > b.rx * 2.4 || Math.abs(dy) > b.ry * 2.4) continue;

    const lx = (dx * b.cos - dy * b.sin) / b.rx;
    const ly = (dx * b.sin + dy * b.cos) / b.ry;
    const d2 = lx * lx + ly * ly;

    if (d2 < 3.2) {
      const w = Math.exp(-d2 * 1.35) * b.weight;
      const k = clamp(w, 0, 1);
      subR = mix(subR, b.r, k);
      subG = mix(subG, b.g, k);
      subB = mix(subB, b.b, k);
      totalBlobWeight += w;
    }
  }

  const depthVisibility = clamp(
    Math.pow(v, 0.85) * 0.78 +
      (0.25 - height * 0.38) * chop +
      clamp(totalBlobWeight * 0.22, 0, 0.38),
    0.06,
    0.92,
  );

  let r = mix(skyR, subR, depthVisibility);
  let g = mix(skyG, subG, depthVisibility);
  let b = mix(skyB, subB, depthVisibility);

  const slopeMag = Math.sqrt(slopeX * slopeX + slopeY * slopeY);
  const causticRidge = clamp((slopeMag - 0.65) * 1.4 * chop, 0.0, 1.0);
  if (causticRidge > 0.05) {
    r = mix(r, 235, causticRidge * 0.42);
    g = mix(g, 168, causticRidge * 0.38);
    b = mix(b, 48, causticRidge * 0.35);
  }

  const sunCenterX = 0.64 - 0.1 * v;
  const distToSunAxis = Math.abs(u + slopeX * 0.08 * chop - sunCenterX);
  const columnWidth = 0.19 * (1.0 - 0.42 * v) + 0.05;
  const sunColumnFactor =
    Math.exp(-Math.pow(distToSunAxis / columnWidth, 2.0)) * Math.pow(1.0 - v * 0.55, 1.15);
  const facetSparkle = clamp((height * 0.65 + slopeY * 0.55 + 0.35) * chop, 0.0, 1.6);
  const sunGlint = clamp(sunColumnFactor * facetSparkle * eng.glare, 0.0, 1.35);

  if (sunGlint > 0.02) {
    const goldFactor = clamp(sunGlint * 1.1, 0.0, 1.0);
    r = mix(r, 255, goldFactor);
    g = mix(g, 212, goldFactor * 0.92);
    b = mix(b, 82, goldFactor * 0.75);

    if (sunGlint > 0.52) {
      const coreFactor = clamp((sunGlint - 0.52) * 1.9, 0.0, 1.0);
      r = mix(r, 255, coreFactor);
      g = mix(g, 250, coreFactor);
      b = mix(b, 232, coreFactor);
    }
  }

  return { r, g, b };
}

export const sampleAt = (
  eng: WaterEngine,
  u: number,
  v: number,
  waves = true,
  bgOnly = false,
  boost = 1,
): Rgb => {
  const w = evaluateWaveField(eng, u, v, eng.time, waves, bgOnly);
  return sampleWaterColor(eng, u, v, w.height, w.slopeX, w.slopeY, boost);
};

export function drawPainted(
  ctx: CanvasRenderingContext2D,
  surface: WaterSurface,
  eng: WaterEngine,
  x0: number,
  y0: number,
  w: number,
  h: number,
  scale: number,
) {
  const pw = Math.max(16, Math.ceil(w / scale));
  const ph = Math.max(16, Math.ceil(h / scale));
  const { canvas, ctx: sctx } = surface;
  if (canvas.width !== pw || canvas.height !== ph || !surface.img) {
    canvas.width = pw;
    canvas.height = ph;
    surface.img = sctx.createImageData(pw, ph);
  }
  const img = surface.img;
  const data = img.data;
  let p = 0;
  for (let y = 0; y < ph; y++) {
    const v = clamp((y0 + (y / (ph - 1)) * h) / eng.vh, 0, 1);
    for (let x = 0; x < pw; x++) {
      const col = sampleAt(eng, clamp((x0 + (x / (pw - 1)) * w) / eng.vw, 0, 1), v);
      data[p++] = col.r;
      data[p++] = col.g;
      data[p++] = col.b;
      data[p++] = 255;
    }
  }
  sctx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(canvas, 0, 0, w, h);
}

export function drawImageSharp(
  ctx: CanvasRenderingContext2D,
  src: HTMLCanvasElement,
  eng: WaterEngine,
) {
  const sc = Math.max(eng.vw / src.width, eng.vh / src.height);
  const dw = src.width * sc;
  const dh = src.height * sc;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, (eng.vw - dw) * 0.5, (eng.vh - dh) * 0.5, dw, dh);
}

const BRAILLE_ORDER: [number, number][] = [
  [0, 0],
  [0, 1],
  [0, 2],
  [1, 0],
  [1, 1],
  [1, 2],
  [0, 3],
  [1, 3],
];

export function drawGlyph(
  ctx: CanvasRenderingContext2D,
  style: GlyphStyle,
  chars: string,
  idx: number,
  px: number,
  py: number,
  cellW: number,
  cellH: number,
) {
  if (style !== "braille") {
    ctx.fillText(chars[idx] ?? " ", px, py);
    return;
  }
  const d = Math.max(1, cellW * 0.24);
  const h = d / 2;
  for (let i = 0; i < idx && i < 8; i++) {
    const [c, row] = BRAILLE_ORDER[i]!;
    ctx.fillRect(px + cellW * (0.3 + 0.4 * c) - h, py + cellH * (0.14 + 0.24 * row) - h, d, d);
  }
}

export function drawLensGlyphs(
  ctx: CanvasRenderingContext2D,
  eng: WaterEngine,
  rect: WaterRect,
  cellH: number,
  chars: string,
  inset: number,
) {
  const { left, top, width: w, height: h } = rect;
  ctx.fillStyle = "#070f17";
  ctx.fillRect(0, 0, w, h);

  const cellW = cellH * 0.6;
  const gw = Math.max(0, w - inset * 2);
  const gh = Math.max(0, h - inset * 2);
  const cols = Math.floor(gw / cellW);
  const rows = Math.floor(gh / cellH);
  const ox = inset + (gw - cols * cellW) * 0.5;
  const oy = inset + (gh - rows * cellH) * 0.5;
  const len = chars.length;

  ctx.font = `600 ${cellH}px ${MONO_FONT}`;
  ctx.textBaseline = "top";

  for (let r = 0; r < rows; r++) {
    const py = oy + r * cellH;
    const v = clamp((top + py + cellH * 0.5) / eng.vh, 0, 1);
    for (let c = 0; c < cols; c++) {
      const px = ox + c * cellW;
      const col = sampleAt(
        eng,
        clamp((left + px + cellW * 0.5) / eng.vw, 0, 1),
        v,
        true,
        false,
        PREVIEW_REFRACT_BOOST,
      );
      const lum = Math.pow((0.299 * col.r + 0.587 * col.g + 0.114 * col.b) / 255, 0.8);
      const idx = clamp(Math.floor(lum * (len - 1) + 0.5), 1, len - 1);

      ctx.fillStyle = `rgb(${Math.min(255, col.r * 1.08 + 44) | 0},${
        Math.min(255, col.g * 1.08 + 44) | 0
      },${Math.min(255, col.b * 1.08 + 50) | 0})`;
      drawGlyph(ctx, eng.glyphStyle, chars, idx, px, py, cellW, cellH);
    }
  }
}

export function drawBackgroundGlyphs(
  ctx: CanvasRenderingContext2D,
  eng: WaterEngine,
  opacity: number,
  sample: (u: number, v: number) => Rgb,
) {
  const w = eng.vw;
  const h = eng.vh;
  ctx.clearRect(0, 0, w, h);
  if (opacity <= 0) return;
  const style = eng.glyphStyle;
  const { chars } = GLYPHS[style] || GLYPHS.ascii;
  const cellH = 13;
  const cellW = cellH * 0.6;
  const len = chars.length;
  ctx.font = `600 ${cellH}px ${MONO_FONT}`;
  ctx.textBaseline = "top";
  ctx.globalAlpha = opacity;
  ctx.fillStyle = "#eef1f4";
  for (let py = 0; py < h; py += cellH) {
    const v = clamp((py + cellH * 0.5) / h, 0, 1);
    for (let px = 0; px < w; px += cellW) {
      const col = sample(clamp((px + cellW * 0.5) / w, 0, 1), v);
      const lum = (0.299 * col.r + 0.587 * col.g + 0.114 * col.b) / 255;
      const idx = clamp(Math.floor(lum * (len - 1) + 0.5), 1, len - 1);
      drawGlyph(ctx, style, chars, idx, px, py, cellW, cellH);
    }
  }
  ctx.globalAlpha = 1;
}

const VERT_SRC = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG_SRC = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uRes;
uniform vec4 uRect;
uniform vec2 uImg;
uniform float uTime;
uniform float uChop;
uniform float uGlare;
uniform float uWave;
uniform vec4 uRip[${MAX_RIPPLES}];
uniform float uRipN;

void main() {
  vec2 sv = (uRect.xy + vUv * uRect.zw) / uRes;
  float u = sv.x;
  float v = sv.y;
  float t = uTime;
  float depth = 0.22 + 0.78 * pow(v, 1.15);
  float yk = 0.45 / depth;
  float px = (u - 0.5) * 9.0 / sqrt(depth);
  float py = pow(v, 0.52) * 26.0;

  float a1 = px * 1.35 + py * 1.85 - t * 2.1;
  float a2 = px * 2.4 - py * 1.45 - t * 1.65;
  float a3 = px * 3.8 + py * 2.9 - t * 2.8;
  float w1 = sin(a1 + 0.7 * sin(px * 0.9 - t * 0.8));
  float w2 = sin(a2 + 0.55 * cos(py * 1.2 + t * 0.9));
  float w3 = cos(a3) * 0.45;
  float w4 = sin((px - py * 0.6) * 4.5 + t * 3.1) * 0.25 * (0.4 + 0.6 * v);
  float c1 = cos(a1);
  float c2 = cos(a2);
  float s3 = sin(a3);

  float h = (w1 + w2 * 0.75 + w3 + w4) * 0.45 * uWave;
  vec2 s = vec2(1.35 * c1 + 1.8 * c2 - 1.71 * s3, (1.85 * c1 - 1.0875 * c2 - 1.305 * s3) * yk) * 0.35 * uWave;

  float aspect = uRes.x / uRes.y;
  for (int i = 0; i < ${MAX_RIPPLES}; i++) {
    if (float(i) >= uRipN) break;
    vec4 rp = uRip[i];
    float dx = (u - rp.x) * aspect;
    float dy = (v - rp.y) / (0.48 + 0.52 * v);
    float d = sqrt(dx * dx + dy * dy) + 0.0001;
    float band = d - rp.z * 0.23;
    if (abs(band) < 0.09) {
      float env = exp(-band * band * 260.0) * rp.w;
      float ph = band * 85.0 - rp.z * 11.0;
      float c = cos(ph) * env * 3.2;
      h += sin(ph) * env * 0.24;
      s += vec2(dx, dy) / d * c;
    }
  }

  float refr = (${IMG_REFRACT_BASE.toFixed(4)} + ${IMG_REFRACT_DEPTH.toFixed(4)} * v) * uChop;
  vec2 q = clamp(vec2(u, v) + s * refr, 0.0, 1.0);
  float sc = max(uRes.x / uImg.x, uRes.y / uImg.y);
  vec2 iuv = (q * uRes - (uRes - uImg * sc) * 0.5) / (uImg * sc);
  vec3 col = texture2D(uTex, clamp(iuv, 0.0, 1.0)).rgb;

  float spec = clamp((h * 0.42 + s.y * 0.36) * uGlare * ${IMG_SPEC.toFixed(3)}, -0.15, 0.35);
  if (spec > 0.0) {
    col = mix(col, vec3(1.0, 0.973, 0.863), vec3(spec, spec, spec * 0.85));
  } else {
    col = mix(col, vec3(0.03, 0.08, 0.14), -spec);
  }
  gl_FragColor = vec4(col, 1.0);
}`;

export function createGLRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl", { antialias: false, premultipliedAlpha: false });
  if (!gl) return null;

  const compile = (type: number, src: string) => {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.warn(gl.getShaderInfoLog(sh));
      return null;
    }
    return sh;
  };
  const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
  const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, "aPos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const loc = (n: string) => gl.getUniformLocation(prog, n);
  const U = {
    res: loc("uRes"),
    rect: loc("uRect"),
    img: loc("uImg"),
    time: loc("uTime"),
    chop: loc("uChop"),
    glare: loc("uGlare"),
    wave: loc("uWave"),
    rip: loc("uRip"),
    ripN: loc("uRipN"),
    tex: loc("uTex"),
  };

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.uniform1i(U.tex, 0);

  const ripData = new Float32Array(MAX_RIPPLES * 4);
  let imgW = 1;
  let imgH = 1;

  return {
    maxTexture: gl.getParameter(gl.MAX_TEXTURE_SIZE) as number,
    upload(source: HTMLCanvasElement) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
      imgW = source.width;
      imgH = source.height;
    },
    resize(w: number, h: number) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    },
    draw(eng: WaterEngine, rect: WaterRect, waves: boolean, bgOnly: boolean) {
      ripData.fill(0);
      let n = 0;
      for (let i = 0; i < eng.ripples.length && n < MAX_RIPPLES; i++) {
        const rp = eng.ripples[i]!;
        if (bgOnly && !rp.bg) continue;
        ripData[n * 4] = rp.x;
        ripData[n * 4 + 1] = rp.y;
        ripData[n * 4 + 2] = rp.age;
        ripData[n * 4 + 3] = rp.strength * lifeFade(rp);
        n++;
      }
      gl.uniform2f(U.res, eng.vw, eng.vh);
      gl.uniform4f(U.rect, rect.left, rect.top, rect.width, rect.height);
      gl.uniform1f(U.wave, waves ? 1 : 0);
      gl.uniform2f(U.img, imgW, imgH);
      gl.uniform1f(U.time, eng.time);
      gl.uniform1f(U.chop, eng.chop);
      gl.uniform1f(U.glare, eng.glare);
      gl.uniform4fv(U.rip, ripData);
      gl.uniform1f(U.ripN, n);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
