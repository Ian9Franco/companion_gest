"use client";

import { useEffect, useRef } from "react";
import {
  createParticleSeeds,
  drawAutumnLeaves,
  drawBuenosAiresRain,
  drawCloudyOverlay,
  drawNewYearConfetti,
  drawSpringPetals,
  drawSummerSunMotes,
  drawWinterSnow,
  useBuenosAiresWeather,
  type SeasonalPalette,
} from "@/lib/seasonal";
import type { Season } from "@/lib/seasonalEvents";

export function HolidayHat() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 52 38"
      className="holiday-hat pointer-events-none absolute -left-2 -top-4 z-10 w-10 -rotate-[22deg] drop-shadow-sm"
    >
      <path d="M9 29Q8 7 23 4Q34 0 46 22Q38 17 36 19L38 27Z" fill="var(--holiday-hat)" />
      <path d="M9 29Q10 12 18 7Q13 17 27 19Q31 20 33 10L38 26Z" fill="#650f32" opacity=".35" />
      <g strokeWidth="9" strokeLinecap="round" fill="none">
        <path d="M9 25Q18 20 37 23" stroke="#cbdbe0" />
        <path d="M9 23Q18 18 37 21" stroke="#fffdf5" />
      </g>
      <circle cx="45" cy="22" r="6" fill="#fffdf5" />
    </svg>
  );
}

export function NewYearSky({ paused }: { paused: boolean }) {
  return (
    <div className="party-sky" aria-hidden="true" data-paused={paused}>
      {[0, 1].map((id) => (
        <svg key={id} className="party-burst" viewBox="-40 -40 80 80">
          {Array.from({ length: 16 }, (_, i) => (
            <g key={i} transform={`rotate(${i * 22.5 + id * 10})`}>
              <path
                d={i % 2 ? "M0 11V20" : "M0 17V30"}
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <circle cy={i % 2 ? 26 : 36} r="1.6" fill="var(--party-light)" />
            </g>
          ))}
        </svg>
      ))}
    </div>
  );
}

/**
 * Canvas ambiental reutilizable de la barra lateral.
 * - Dibuja la animación de la estación activa (Argentina) o evento especial.
 * - Si OpenWeather reporta lluvia en Buenos Aires, superpone una capa exclusiva de lluvia.
 * - Conserva el desplazamiento al navegar, pausar o redimensionar.
 */
export function SidebarSeason({ season, paused }: { season: Season; paused: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const elapsed = useRef(0);
  const travel = useRef(0);
  const weather = useBuenosAiresWeather();

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const style = getComputedStyle(canvas);
    const seeds = createParticleSeeds(80);

    let palette: SeasonalPalette = {
      lightSurface: false,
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
      elapsed.current += dt;
      const time = elapsed.current;
      const reducedOrPaused = paused || reduce.matches;

      ctx.clearRect(0, 0, width, height);

      // Pulso de gravedad invertida exclusivo de Navidad + Doomsday.
      const phase = (time + 114) % 120;
      const pulse =
        season === "doomsday-christmas" && !reducedOrPaused && phase <= 4
          ? Math.sin((phase * Math.PI) / 4)
          : 0;
      travel.current += dt * (1 - 2.3 * pulse);

      const drawCtx = {
        ctx,
        width,
        height,
        time,
        travel: travel.current,
        reducedOrPaused,
        palette,
        seeds,
      };

      // 1. Capa principal según estación o evento especial.
      switch (season) {
        case "new-year":
          drawNewYearConfetti(drawCtx);
          break;
        case "doomsday-christmas":
          drawWinterSnow(drawCtx, { withDoomsdayPulse: true, pulse });
          break;
        case "winter":
          drawWinterSnow(drawCtx);
          break;
        case "autumn":
          drawAutumnLeaves(drawCtx);
          break;
        case "spring":
          drawSpringPetals(drawCtx);
          break;
        case "summer":
          drawSummerSunMotes(drawCtx);
          break;
      }

      const cover = weather.cloudCover ?? 0;
      if (cover > 0 || weather.fog) {
        drawCloudyOverlay(drawCtx, {
          cover,
          fog: weather.fog,
          storm: weather.intensity === 3,
        });
      }

      // 3. Capa combinada de lluvia si OpenWeather detecta lluvia en Buenos Aires.
      if (weather.raining && weather.intensity > 0) {
        drawBuenosAiresRain(drawCtx, weather.intensity as 1 | 2 | 3);
      }
    }

    function tick(now: number) {
      if (reduce.matches || document.hidden || paused) return;
      if (now - last >= 1000 / 30 - 1) {
        draw(Math.min((now - last) / 1000, 0.1));
        last = now;
      }
      frame = requestAnimationFrame(tick);
    }

    function refresh() {
      cancelAnimationFrame(frame);
      if (!canvas || !ctx || document.hidden) return;
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      if (!width || !height) return;

      palette = {
        lightSurface: document.documentElement.dataset.theme === "night",
        snowFront: style.getPropertyValue("--snow-front").trim(),
        foil: ["--party-gold", "--party-light", "--party-color"].map((name) =>
          style.getPropertyValue(name).trim(),
        ),
        flake: style.getPropertyValue("--holiday-flake").trim(),
        bank: style.getPropertyValue("--holiday-bank").trim(),
        glow: style.getPropertyValue("--holiday-glow").trim(),
      };

      const scale = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      draw(0);

      if (!paused && !reduce.matches) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    }

    const resize = new ResizeObserver(refresh);
    resize.observe(canvas);
    const theme = new MutationObserver(refresh);
    theme.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-flavor"],
    });
    reduce.addEventListener("change", refresh);
    document.addEventListener("visibilitychange", refresh);

    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      theme.disconnect();
      reduce.removeEventListener("change", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [
    paused,
    season,
    weather.cloudCover,
    weather.fog,
    weather.intensity,
    weather.raining,
  ]);

  return (
    <canvas
      aria-hidden="true"
      ref={ref}
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
