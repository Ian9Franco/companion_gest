"use client";

import { useEffect, useRef } from "react";
import {
  createParticleSeeds,
  drawBuenosAiresRain,
  drawCloudyOverlay,
  useBuenosAiresWeather,
  type SeasonalPalette,
} from "@/lib/seasonal";

/**
 * Capa ambiental climática reutilizable para la Dynamic Island.
 * - Comparte el mismo estado de clima (OpenWeather o preview del selector) que la sidebar.
 * - Se adapta automáticamente al tono claro/oscuro de la isla (`lightSurface`).
 */
export function IslandWeatherCanvas({
  lightSurface,
  reducedMotion = false,
}: {
  lightSurface: boolean;
  reducedMotion?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const elapsed = useRef(0);
  const weather = useBuenosAiresWeather();

  const cover = weather.cloudCover ?? 0;
  const active = Boolean(cover > 0 || weather.fog || (weather.raining && weather.intensity > 0));

  useEffect(() => {
    if (!active) return;
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const seeds = createParticleSeeds(48);
    const palette: SeasonalPalette = {
      lightSurface,
      flake: "",
      bank: "",
      snowFront: "",
      glow: "",
      foil: [],
    };

    let frame = 0;
    let last = 0;
    let width = 0;
    let height = 0;

    function draw(dt: number) {
      if (!ctx || !width || !height) return;
      if (!reducedMotion) elapsed.current += dt;
      ctx.clearRect(0, 0, width, height);

      const drawCtx = {
        ctx,
        width,
        height,
        time: elapsed.current,
        travel: elapsed.current,
        reducedOrPaused: reducedMotion,
        palette,
        seeds,
      };

      if (cover > 0 || weather.fog) {
        drawCloudyOverlay(drawCtx, {
          cover,
          fog: weather.fog,
          storm: weather.intensity === 3,
        });
      }
      if (weather.raining && weather.intensity > 0) {
        drawBuenosAiresRain(drawCtx, weather.intensity as 1 | 2 | 3);
      }
    }

    function tick(now: number) {
      if (reducedMotion || document.hidden) return;
      if (now - last >= 1000 / 30 - 1) {
        draw(Math.min((now - last) / 1000, 0.1));
        last = now;
      }
      frame = requestAnimationFrame(tick);
    }

    function resizeCanvas() {
      cancelAnimationFrame(frame);
      if (!canvas || !ctx || document.hidden) return;
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      if (!width || !height) return;

      const scale = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      draw(0);

      if (!reducedMotion) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    }

    const observer = new ResizeObserver(resizeCanvas);
    observer.observe(canvas);
    document.addEventListener("visibilitychange", resizeCanvas);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", resizeCanvas);
    };
  }, [
    active,
    cover,
    lightSurface,
    reducedMotion,
    weather.fog,
    weather.intensity,
    weather.raining,
  ]);

  if (!active) return null;

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 h-full w-full rounded-[inherit] opacity-85"
    />
  );
}
