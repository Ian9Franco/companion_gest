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

/**
 * Capa exclusiva de lluvia para días con lluvia en Buenos Aires (OpenWeather).
 * Se superpone encima de la estación activa con gotas diagonales y micro salpicaduras.
 */
export function drawBuenosAiresRain(
  params: DrawContext,
  intensity: 1 | 2 | 3 = 2,
) {
  const { ctx, width, height, time, palette, seeds } = params;
  const dropColor = palette.lightSurface ? "#334155" : "#BAE6FD";
  const count = Math.min(seeds.length, intensity === 1 ? 26 : intensity === 2 ? 44 : 64);
  const slant = intensity === 3 ? 6.5 : 4;
  const lengthBase = intensity === 3 ? 16 : 11;
  const speedBase = intensity === 3 ? 280 : 210;

  ctx.save();
  ctx.strokeStyle = dropColor;
  ctx.lineCap = "round";
  ctx.lineWidth = intensity === 3 ? 1.25 : 1;

  for (let i = 0; i < count; i++) {
    const seed = seeds[i];
    const speed = speedBase + seed.speed * 2.2;
    const y = (seed.y * height + time * speed) % (height + 24) - 12;
    const x = ((seed.x * width + time * speed * (slant / 28)) % (width + 16)) - 8;
    const len = lengthBase + seed.radius * 3.5;

    ctx.globalAlpha = edgeAlpha(x, width, 0.24, 0.48);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + slant, y + len);
    ctx.stroke();

    // Micro salpicadura al tocar el borde inferior.
    if (y + len > height - 6 && y < height) {
      const ripple = ((y + len - (height - 6)) / 6) * 4;
      ctx.globalAlpha = 0.22;
      ctx.beginPath();
      ctx.ellipse(x + slant, height - 2, ripple + 1.5, 1, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Truenos / relámpagos ocasionales cuando es tormenta (intensity === 3).
  if (intensity === 3 && !params.reducedOrPaused) {
    const cycle = time % 7.8;
    const flash =
      cycle < 0.14
        ? 1 - cycle / 0.14
        : cycle > 0.2 && cycle < 0.34
          ? (1 - (cycle - 0.2) / 0.14) * 0.65
          : 0;

    if (flash > 0.01) {
      ctx.globalAlpha = flash * (palette.lightSurface ? 0.18 : 0.22);
      ctx.fillStyle = palette.lightSurface ? "#475569" : "#F8FAFC";
      ctx.fillRect(0, 0, width, height);

      // Rayo sutil zigzag cerca del borde superior
      const boltX = width * (0.25 + ((Math.floor(time / 7.8) * 37) % 50) / 100);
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
 * Capa atmosférica suave para días nublados o cubiertos en Buenos Aires.
 * Dibuja bandas de nubes lentas y translúcidas sin tapar la navegación.
 */
export function drawCloudyOverlay(params: DrawContext) {
  const { ctx, width, height, time, palette } = params;
  const cloudColor = palette.lightSurface ? "#475569" : "#E2E8F0";

  const clouds = [
    { y: height * 0.09, speed: 6.5, scale: 1.0, alpha: palette.lightSurface ? 0.09 : 0.11, offset: 0.1 },
    { y: height * 0.28, speed: 4.8, scale: 1.25, alpha: palette.lightSurface ? 0.07 : 0.09, offset: 0.55 },
    { y: height * 0.58, speed: 5.5, scale: 1.1, alpha: palette.lightSurface ? 0.06 : 0.08, offset: 0.8 },
    { y: height * 0.82, speed: 3.9, scale: 1.3, alpha: palette.lightSurface ? 0.07 : 0.08, offset: 0.35 },
  ];

  ctx.save();
  ctx.fillStyle = cloudColor;

  for (const c of clouds) {
    const span = width + 140;
    const cx = (((c.offset * span + time * c.speed) % span) - 70);
    const r = 24 * c.scale;
    ctx.globalAlpha = c.alpha;
    ctx.beginPath();
    ctx.ellipse(cx, c.y, r * 1.9, r * 0.58, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - r * 0.75, c.y + 3, r * 1.1, r * 0.45, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + r * 0.8, c.y + 4, r * 1.2, r * 0.46, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  ctx.globalAlpha = 1;
}
