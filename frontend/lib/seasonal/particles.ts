import type { ParticleSeed } from "@/lib/seasonal/types";

/**
 * Paleta leída desde variables CSS para que cada animación respete
 * tanto el tema (morning / afternoon / night) como el flavor activo.
 */
export interface SeasonalPalette {
  lightSurface: boolean;
  flake: string;
  bank: string;
  snowFront: string;
  glow: string;
  foil: string[];
}

export interface DrawContext {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  /** Tiempo acumulado desde el montaje (segundos). */
  time: number;
  /** Desplazamiento vertical acumulado (se invierte brevemente en el pulso navideño). */
  travel: number;
  /** Si la animación está pausada o el usuario prefiere movimiento reducido. */
  reducedOrPaused: boolean;
  palette: SeasonalPalette;
  seeds: ParticleSeed[];
}

/**
 * Genera una secuencia estable de semillas usando razones áureas para distribuir
 * partículas de forma orgánica sin crear saltos ni alocar arrays en cada frame.
 */
export function createParticleSeeds(count: number): ParticleSeed[] {
  return Array.from({ length: count }, (_, i) => ({
    x: (i * 0.61803398875) % 1,
    y: (i * 0.7548776662) % 1,
    radius: 0.7 + ((i * 17) % 13) / 10,
    speed: 14 + ((i * 13) % 27),
    phase: i * 1.37,
    variant: i,
  }));
}

/** Factor de opacidad más intenso cerca de los bordes para no tapar el menú central. */
function edgeAlpha(x: number, width: number, inner: number, outer: number): number {
  return x < 18 || x > width - 38 ? outer : inner;
}

/**
 * Helper reutilizable para dibujar la acumulación temática en el borde inferior
 * de la barra lateral (nieve, hojas, pétalos, arena/olas o confeti).
 */
function drawBottomAccumulation(
  params: DrawContext,
  layers: ReadonlyArray<{ color: string; alpha: number; height: number; waveAmp: number; waveFreq: number; speed?: number }>,
) {
  const { ctx, width, height, time, reducedOrPaused, palette } = params;
  // Arranca con volumen visible desde el primer frame y termina de asentarse suavemente.
  const depth = reducedOrPaused
    ? 1
    : Math.min(1, (palette.lightSurface ? 0.9 : 0.82) + time / 60);

  for (let i = 0; i < layers.length; i++) {
    const layer = layers[i];
    const phase = reducedOrPaused ? 0 : time * (layer.speed ?? 0);
    ctx.globalAlpha = layer.alpha;
    ctx.fillStyle = layer.color;
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width; x += 2) {
      const drift =
        layer.height +
        layer.waveAmp * Math.cos(x / layer.waveFreq + i + phase) +
        1.5 * Math.sin(x / 11 + phase * 0.7);
      ctx.lineTo(x, height - depth * drift);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/**
 * Año Nuevo: piezas finas de papel metalizado girando con deriva lateral
 * y acumulación de confeti metálico en la base.
 */
export function drawNewYearConfetti(params: DrawContext) {
  const { ctx, width, height, time, palette, seeds } = params;
  const count = Math.min(42, seeds.length);
  for (let i = 0; i < count; i++) {
    const seed = seeds[i];
    const x = seed.x * width + 13 * Math.sin(time * 0.85 + seed.phase);
    if (x < -4 || x > width + 4) continue;
    const y = (seed.y * height + time * seed.speed * 1.25) % height;
    const angle = time * 1.45 + i * 2.3;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.globalAlpha = edgeAlpha(x, width, 0.44, 0.88);
    ctx.fillStyle = palette.foil[i % palette.foil.length] || palette.flake;
    const len = 2 + 4 * Math.abs(Math.cos(angle * 0.7));
    ctx.fillRect(-1.2, -len / 2, 2.4, len);
    ctx.restore();
  }
  drawBottomAccumulation(params, [
    { color: palette.foil[2] || palette.bank, alpha: palette.lightSurface ? 0.52 : 0.42, height: 8, waveAmp: 2.6, waveFreq: 28 },
    { color: palette.foil[0] || palette.snowFront, alpha: palette.lightSurface ? 0.72 : 0.62, height: 5, waveAmp: 2, waveFreq: 22 },
  ]);
  ctx.globalAlpha = 1;
}

/**
 * Invierno (y Navidad + Doomsday): nieve suave, cristales de 6 puntas y banco inferior.
 * Cuando `withDoomsdayPulse` es true, conserva el pulso de gravedad invertida.
 */
export function drawWinterSnow(
  params: DrawContext,
  options: { withDoomsdayPulse?: boolean; pulse?: number } = {},
) {
  const { ctx, width, height, time, travel, reducedOrPaused, palette, seeds } = params;
  const pulse = options.withDoomsdayPulse ? options.pulse ?? 0 : 0;

  if (pulse > 0) {
    const glow = ctx.createRadialGradient(38, 39, 12, 38, 39, 90);
    glow.addColorStop(0, palette.glow);
    glow.addColorStop(1, "transparent");
    ctx.globalAlpha = pulse * 0.44;
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, 135);
  }

  for (const seed of seeds) {
    const x = seed.x * width + Math.sin(travel * 0.65 + seed.y * 50) * 10;
    if (x < -2 || x > width + 2) continue;
    const y = (seed.y * height + travel * seed.speed + height) % height;
    ctx.globalAlpha = palette.lightSurface
      ? edgeAlpha(x, width, 0.28, 0.56) + seed.radius * 0.14
      : edgeAlpha(x, width, 0.17, 0.44) * seed.radius;
    ctx.fillStyle = palette.flake;

    if (palette.lightSurface && seed.radius > 1.65) {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const angle = (i * Math.PI) / 3 + seed.x;
        ctx.moveTo(x, y);
        ctx.lineTo(x + 3.2 * Math.cos(angle), y + 3.2 * Math.sin(angle));
      }
      ctx.strokeStyle = palette.flake;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(x, y, palette.lightSurface ? seed.radius * 1.1 : seed.radius, 0, Math.PI * 2);
    ctx.fill();

    if (pulse > 0) {
      ctx.globalAlpha *= pulse;
      ctx.fillStyle = palette.glow;
      ctx.fill();
    }
  }

  // Acumulación de nieve completa (idéntica al volumen original de Navidad + Invierno).
  drawBottomAccumulation(params, [
    { color: palette.bank, alpha: palette.lightSurface ? 0.95 : 0.85, height: 10.5, waveAmp: 3.6, waveFreq: 34 },
    { color: palette.snowFront, alpha: palette.lightSurface ? 0.96 : 0.92, height: 6.8, waveAmp: 3.2, waveFreq: 30 },
  ]);
  ctx.globalAlpha = 1;
}

/**
 * Otoño (Argentina): hojas cálidas cayendo en zigzag con colchón de hojas acumuladas abajo.
 */
export function drawAutumnLeaves(params: DrawContext) {
  const { ctx, width, height, time, palette, seeds } = params;
  const leafColors = palette.lightSurface
    ? ["#B45309", "#C2410C", "#9A3412", "#A16207"]
    : ["#F59E0B", "#EA580C", "#FB923C", "#FACC15"];
  const count = Math.min(28, seeds.length);

  for (let i = 0; i < count; i++) {
    const seed = seeds[i];
    const drift = Math.sin(time * 0.7 + seed.phase) * 18;
    const x = ((seed.x * width + drift) % width + width) % width;
    const y = (seed.y * height + time * (seed.speed * 0.75 + 8)) % (height + 16) - 8;
    const rot = Math.sin(time * 1.1 + seed.phase) * 0.8 + time * 0.35;
    const scale = 3.2 + seed.radius * 1.8;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = edgeAlpha(x, width, 0.34, 0.72);
    ctx.fillStyle = leafColors[i % leafColors.length];
    ctx.beginPath();
    ctx.ellipse(0, 0, scale, scale * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = palette.lightSurface ? "rgba(67,20,7,0.35)" : "rgba(255,255,255,0.28)";
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(-scale * 0.8, 0);
    ctx.lineTo(scale * 0.8, 0);
    ctx.stroke();
    ctx.restore();
  }

  // Colchón de hojas secas acumuladas en la base.
  drawBottomAccumulation(params, [
    { color: palette.lightSurface ? "#9A3412" : "#C2410C", alpha: palette.lightSurface ? 0.72 : 0.65, height: 9, waveAmp: 3, waveFreq: 26 },
    { color: palette.lightSurface ? "#B45309" : "#F59E0B", alpha: palette.lightSurface ? 0.85 : 0.72, height: 5.5, waveAmp: 2.5, waveFreq: 20 },
  ]);
  ctx.globalAlpha = 1;
}

/**
 * Primavera (Argentina): pétalos de jacarandá / floración flotando con brisa diagonal
 * y alfombra de pétalos acumulados en el borde inferior.
 */
export function drawSpringPetals(params: DrawContext) {
  const { ctx, width, height, time, palette, seeds } = params;
  const petalColors = palette.lightSurface
    ? ["#7E22CE", "#A855F7", "#DB2777", "#C084FC"]
    : ["#E9D5FF", "#C4B5FD", "#FBCFE8", "#DDD6FE"];
  const count = Math.min(34, seeds.length);

  for (let i = 0; i < count; i++) {
    const seed = seeds[i];
    const x = ((seed.x * width + time * 14 + Math.sin(time * 0.9 + seed.phase) * 14) % (width + 16)) - 8;
    const y = (seed.y * height + time * (seed.speed * 0.65 + 6)) % (height + 14) - 7;
    const rot = time * 0.9 + seed.phase;
    const size = 2.6 + seed.radius * 1.4;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = edgeAlpha(x, width, 0.3, 0.65);
    ctx.fillStyle = petalColors[i % petalColors.length];
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.quadraticCurveTo(size * 0.95, 0, 0, size);
    ctx.quadraticCurveTo(-size * 0.95, 0, 0, -size);
    ctx.fill();
    ctx.restore();
  }

  // Alfombra de pétalos lilas/rosados en la base.
  drawBottomAccumulation(params, [
    { color: palette.lightSurface ? "#9333EA" : "#C084FC", alpha: palette.lightSurface ? 0.52 : 0.48, height: 8.5, waveAmp: 2.8, waveFreq: 30 },
    { color: palette.lightSurface ? "#DB2777" : "#FBCFE8", alpha: palette.lightSurface ? 0.62 : 0.62, height: 5, waveAmp: 2.2, waveFreq: 22 },
  ]);
  ctx.globalAlpha = 1;
}

/**
 * Verano (Argentina): rayos suaves de sol desde la esquina superior izquierda,
 * destellos cálidos tipo sol sobre agua y oleaje turquesa + arena en la base.
 */
export function drawSummerSunMotes(params: DrawContext) {
  const { ctx, width, height, time, reducedOrPaused, palette, seeds } = params;
  const sunColor = palette.lightSurface ? "rgba(217, 119, 6, 0.14)" : "rgba(253, 224, 71, 0.18)";
  const gleamColor = palette.lightSurface ? "#B45309" : "#FEF08A";
  const breath = reducedOrPaused ? 1 : 0.85 + 0.15 * Math.sin(time * 0.7);

  // 1. Halo y rayos diagonales de sol en la esquina superior.
  ctx.save();
  const originX = 24;
  const originY = -10;
  const halo = ctx.createRadialGradient(originX, originY, 4, originX, originY, 130);
  halo.addColorStop(0, sunColor);
  halo.addColorStop(1, "transparent");
  ctx.globalAlpha = breath;
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, width, 160);

  for (let i = 0; i < 4; i++) {
    const angle = 0.35 + i * 0.24 + (reducedOrPaused ? 0 : Math.sin(time * 0.4 + i) * 0.03);
    const len = 180 + i * 28;
    ctx.save();
    ctx.translate(originX, originY);
    ctx.rotate(angle);
    const ray = ctx.createLinearGradient(0, 0, len, 0);
    ray.addColorStop(0, sunColor);
    ray.addColorStop(1, "transparent");
    ctx.fillStyle = ray;
    ctx.fillRect(0, -10, len, 20);
    ctx.restore();
  }
  ctx.restore();

  // 2. Pequeños destellos cálidos intermitentes.
  const count = Math.min(18, seeds.length);
  for (let i = 0; i < count; i++) {
    const seed = seeds[i];
    const x = seed.x * width;
    const y = seed.y * (height - 28);
    const twinkle = Math.max(0, Math.sin(time * 1.6 + seed.phase * 2.1));
    if (twinkle < 0.3) continue;
    const r = 1.2 + seed.radius * 0.9;
    ctx.save();
    ctx.globalAlpha = (twinkle - 0.3) * 0.55;
    ctx.fillStyle = gleamColor;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 3. Oleaje suave de agua + franja de arena cálida acumulada abajo.
  drawBottomAccumulation(params, [
    {
      color: palette.lightSurface ? "#0284C7" : "#38BDF8",
      alpha: palette.lightSurface ? 0.55 : 0.48,
      height: 11.5,
      waveAmp: 3.4,
      waveFreq: 26,
      speed: 1.35,
    },
    {
      color: palette.lightSurface ? "#0EA5E9" : "#7DD3FC",
      alpha: palette.lightSurface ? 0.42 : 0.45,
      height: 8.5,
      waveAmp: 2.8,
      waveFreq: 20,
      speed: -1.05,
    },
    {
      color: palette.lightSurface ? "#D97706" : "#FDE68A",
      alpha: palette.lightSurface ? 0.78 : 0.78,
      height: 4.5,
      waveAmp: 1.6,
      waveFreq: 38,
    },
  ]);
  ctx.globalAlpha = 1;
}

const RAIN_POOL = createParticleSeeds(160);
const CLOUD_POOL = createParticleSeeds(12);

export type CloudOverlayOptions = {
  /** 0 despejado … 4 cubierto. */
  cover?: 0 | 1 | 2 | 3 | 4;
  fog?: boolean;
  storm?: boolean;
};

/**
 * Capa exclusiva de lluvia para días con lluvia en Buenos Aires (OpenWeather).
 * Mezcla llovizna, gotas medias y cortinas cercanas según la intensidad.
 */
export function drawBuenosAiresRain(
  params: DrawContext,
  intensity: 1 | 2 | 3 = 2,
) {
  const { ctx, width, height, time, palette } = params;
  const dropColor = palette.lightSurface ? "#334155" : "#BAE6FD";
  const profile =
    intensity === 1
      ? { count: 48, slant: 2.1, length: 5.5, speed: 130, width: 0.7, alpha: 0.34 }
      : intensity === 2
        ? { count: 92, slant: 4.6, length: 11, speed: 230, width: 1.05, alpha: 0.48 }
        : { count: 148, slant: 8.4, length: 17, speed: 340, width: 1.35, alpha: 0.62 };

  ctx.save();
  ctx.strokeStyle = dropColor;
  ctx.lineCap = "round";

  for (let i = 0; i < profile.count; i++) {
    const seed = RAIN_POOL[i % RAIN_POOL.length]!;
    const layer = seed.variant % 4;
    const far = layer === 0;
    const mist = layer === 1;
    const near = layer === 3;
    const wind = profile.slant * (0.55 + (seed.phase % 1.4) * 0.45) * (near ? 1.25 : far ? 0.55 : 1);
    const speed = profile.speed * (far ? 0.42 : mist ? 0.62 : near ? 1.35 : 1) + seed.speed * (near ? 3.2 : 1.1);
    const len =
      profile.length * (far ? 0.35 : mist ? 0.55 : near ? 1.45 : 1) +
      seed.radius * (near ? 4.2 : 1.6);
    const y = (seed.y * height + time * speed) % (height + len + 28) - len;
    const drift = time * speed * (wind / (near ? 22 : 34));
    const x = ((seed.x * width + drift) % (width + 28)) - 14;

    ctx.lineWidth = profile.width * (far ? 0.45 : mist ? 0.7 : near ? 1.55 : 1);
    ctx.globalAlpha =
      edgeAlpha(x, width, profile.alpha * (far ? 0.45 : mist ? 0.62 : near ? 1 : 0.82), profile.alpha) *
      (mist ? 0.75 : 1);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + wind, y + len);
    ctx.stroke();

    if (near && y + len > height - 8 && y < height) {
      const ripple = ((y + len - (height - 8)) / 8) * (3 + (seed.variant % 3));
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(x + wind, height - 2, ripple + 1.2, 0.9, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  if (intensity === 3 && !params.reducedOrPaused) {
    const cycle = time % 6.4;
    const flash =
      cycle < 0.1
        ? 1 - cycle / 0.1
        : cycle > 0.16 && cycle < 0.28
          ? (1 - (cycle - 0.16) / 0.12) * 0.7
          : 0;

    if (flash > 0.01) {
      ctx.globalAlpha = flash * (palette.lightSurface ? 0.16 : 0.2);
      ctx.fillStyle = palette.lightSurface ? "#475569" : "#F8FAFC";
      ctx.fillRect(0, 0, width, height);

      const boltX = width * (0.18 + ((Math.floor(time / 6.4) * 37) % 64) / 100);
      ctx.globalAlpha = flash * (palette.lightSurface ? 0.55 : 0.85);
      ctx.strokeStyle = palette.lightSurface ? "#0F172A" : "#FEF08A";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(boltX, 0);
      ctx.lineTo(boltX - 8, height * 0.12);
      ctx.lineTo(boltX + 4, height * 0.19);
      ctx.lineTo(boltX - 10, height * 0.34);
      ctx.stroke();
    }
  }

  ctx.restore();
  ctx.globalAlpha = 1;
}

/**
 * Nubes según la cobertura: pocas y rápidas, dispersas, rotas o un manto cubierto.
 * La niebla usa bandas horizontales en lugar de cúmulos.
 */
export function drawCloudyOverlay(params: DrawContext, options: CloudOverlayOptions = {}) {
  const { ctx, width, height, time, palette } = params;
  const cover = options.cover ?? 2;
  if (cover <= 0 && !options.fog) return;

  const storm = Boolean(options.storm);
  const cloudColor = storm
    ? palette.lightSurface
      ? "#1E293B"
      : "#94A3B8"
    : palette.lightSurface
      ? "#475569"
      : "#E2E8F0";
  const count = cover <= 1 ? 2 : cover === 2 ? 4 : cover === 3 ? 7 : 9;
  const alphaBase = (storm ? 0.16 : 0.08) + cover * (palette.lightSurface ? 0.018 : 0.022);
  const scaleBase = 0.72 + cover * 0.18;

  ctx.save();
  ctx.fillStyle = cloudColor;

  if (cover >= 4 || storm) {
    ctx.globalAlpha = palette.lightSurface ? 0.08 : 0.1;
    ctx.fillRect(0, 0, width, height);
  }

  for (let i = 0; i < count; i++) {
    const seed = CLOUD_POOL[i % CLOUD_POOL.length]!;
    const y = height * (0.08 + ((i * 0.17 + seed.y * 0.2) % 0.84));
    const speed = (storm ? 2.4 : 8.5 - cover * 1.15) * (0.7 + (seed.speed % 9) / 18);
    const span = width + 180;
    const cx = ((seed.x * span + time * speed) % span) - 90;
    const r = (16 + seed.radius * 8) * scaleBase * (0.85 + (i % 3) * 0.18);
    ctx.globalAlpha = alphaBase * (0.7 + (seed.phase % 1));
    ctx.beginPath();
    ctx.ellipse(cx, y, r * 1.85, r * 0.52, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - r * 0.7, y + r * 0.12, r * 1.05, r * 0.42, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + r * 0.78, y + r * 0.16, r * 1.15, r * 0.4, 0, 0, Math.PI * 2);
    if (cover >= 3) {
      ctx.ellipse(cx + r * 0.1, y - r * 0.28, r * 0.72, r * 0.36, 0, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  if (options.fog) {
    ctx.fillStyle = palette.lightSurface ? "#64748B" : "#CBD5E1";
    for (let band = 0; band < 3; band++) {
      const y = height * (0.18 + band * 0.28) + Math.sin(time * 0.35 + band) * 4;
      ctx.globalAlpha = 0.07 + band * 0.02;
      ctx.beginPath();
      ctx.ellipse(width * 0.5, y, width * 0.62, height * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
  ctx.globalAlpha = 1;
}
