"use client";

import { useEffect, useRef } from "react";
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
              <path d={i % 2 ? "M0 11V20" : "M0 17V30"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              <circle cy={i % 2 ? 26 : 36} r="1.6" fill="var(--party-light)" />
            </g>
          ))}
        </svg>
      ))}
    </div>
  );
}

// El desplazamiento se conserva al navegar, pausar o cambiar el ancho.
export function SidebarSeason({ season, paused }: { season: Season; paused: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const elapsed = useRef(0);
  const travel = useRef(0);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const style = getComputedStyle(canvas);
    let flakeColor = "", bankColor = "", glowColor = "";
    let light = false;
    let snowFront = "";
    let foil: string[] = [];
    let frame = 0;
    let last = 0;
    let width = 0;
    let height = 0;
    // Distribución estable sin generar posiciones aleatorias en cada cuadro.
    const flakes = Array.from({ length: 80 }, (_, i) => ({
      x: (i * 0.618034) % 1,
      y: (i * 0.754878) % 1,
      radius: 0.6 + (i * 17 % 13) / 10,
      speed: 14 + (i * 13 % 27),
    }));

    function draw(dt: number) {
      if (!ctx || !width || !height) return;
      elapsed.current += dt;
      const time = elapsed.current;
      ctx.clearRect(0, 0, width, height);
      if (season === "new-year") {
        // Piezas pequeñas de papel metalizado, con giro lento y deriva lateral.
        for (let i = 0; i < 42; i++) {
          const flake = flakes[i];
          const x = flake.x * 236 + 13 * Math.sin(time * .85 + i);
          if (x < -4 || x > width + 4) continue;
          const y = (flake.y * height + time * flake.speed * 1.25) % height;
          const angle = time * 1.45 + i * 2.3;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(angle);
          ctx.globalAlpha = x < 18 || x > width - 45 ? .88 : .44;
          ctx.fillStyle = foil[i % foil.length];
          const length = 2 + 4 * Math.abs(Math.cos(angle * .7));
          ctx.fillRect(-1.2, -length / 2, 2.4, length);
          ctx.restore();
        }
        return;
      }
      // La primera inversión ocurre a los seis segundos y se repite cada dos minutos.
      const phase = (time + 114) % 120;
      const pulse = paused || reduce.matches || phase > 4 ? 0 : Math.sin(phase * Math.PI / 4);
      travel.current += dt * (1 - 2.3 * pulse);
      if (pulse > 0) {
        const glow = ctx.createRadialGradient(38, 39, 12, 38, 39, 90);
        glow.addColorStop(0, glowColor);
        glow.addColorStop(1, "transparent");
        ctx.globalAlpha = pulse * 0.44;
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, width, 135);
      }
      for (const flake of flakes) {
        const x = flake.x * 236 + Math.sin(travel.current * 0.65 + flake.y * 50) * 10;
        if (x < -2 || x > width + 2) continue;
        const y = (flake.y * height + travel.current * flake.speed + height) % height;
        const edge = x < 18 || x > width - 36;
        ctx.globalAlpha = light
          ? (edge ? 0.56 : 0.29) + flake.radius * 0.16
          : (edge ? 0.44 : 0.17) * flake.radius;
        ctx.fillStyle = flakeColor;
        ctx.beginPath();
        if (light && flake.radius > 1.65) {
          // Cristales de seis puntas que se distinguen sobre el marfil y el blanco.
          for (let i = 0; i < 6; i++) {
            const angle = (i * Math.PI) / 3 + flake.x;
            ctx.moveTo(x, y);
            ctx.lineTo(x + 3.3 * Math.cos(angle), y + 3.3 * Math.sin(angle));
          }
          ctx.strokeStyle = flakeColor;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(x, y, light ? flake.radius * 1.13 : flake.radius, 0, Math.PI * 2);
        ctx.fill();
        if (pulse > 0) {
          ctx.globalAlpha *= pulse;
          ctx.fillStyle = glowColor;
          ctx.fill();
        }
      }

      // La acumulación ocupa como máximo los 14 px de margen debajo de la versión.
      const depth = reduce.matches ? 1 : Math.min(1, (light ? 0.6 : 0.28) + time / 120);
      const colors = [bankColor, snowFront];
      colors.forEach((color, layer) => {
        ctx.globalAlpha = light ? 0.95 : layer ? 0.88 : 0.75;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, height);
        for (let x = 0; x <= width; x += 2) {
          const drift = 8.5 - layer * 3 + 3 * Math.cos(x / 34 + layer) + 1.4 * Math.sin(x / 11);
          ctx.lineTo(x, height - depth * drift);
        }
        ctx.lineTo(width, height);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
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
      if (!width || !height) return; // La sidebar se oculta en móvil.
      light = document.documentElement.dataset.theme === "night";
      snowFront = style.getPropertyValue("--snow-front").trim();
      foil = ["--party-gold", "--party-light", "--party-color"].map((name) => style.getPropertyValue(name).trim());
      flakeColor = style.getPropertyValue("--holiday-flake").trim();
      bankColor = style.getPropertyValue("--holiday-bank").trim();
      glowColor = style.getPropertyValue("--holiday-glow").trim();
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
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-flavor"] });
    reduce.addEventListener("change", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      theme.disconnect();
      reduce.removeEventListener("change", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [paused, season]);

  return <canvas aria-hidden="true" ref={ref} className="pointer-events-none absolute inset-0 h-full w-full" />;
}
