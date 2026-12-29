"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

const BOOT_LINES = [
  "Hey y'all! Calibrando la Sagrada Línea del Tiempo…",
  "Escaneando Auth, RLS y 63 tablas de Supabase DB…",
  "Conectando ramas: Meta · IG · Tiendanube · Drive · Pinterest…",
  "FOR ALL TIME. ALWAYS.",
];

interface MissMinutesPreloaderProps {
  onComplete: () => void;
}

/**
 * Preloader retro CRT estilo TemPad de la TVA con Miss Minutes animada.
 */
export function MissMinutesPreloader({ onComplete }: MissMinutesPreloaderProps) {
  const prefersReduced = useReducedMotion();
  const [progress, setProgress] = useState(prefersReduced ? 100 : 6);
  const [lineIdx, setLineIdx] = useState(0);

  useEffect(() => {
    if (prefersReduced) {
      const t = window.setTimeout(onComplete, 260);
      return () => window.clearTimeout(t);
    }

    const start = performance.now();
    const totalMs = 2450;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const ratio = Math.min(1, elapsed / totalMs);
      const eased = 1 - Math.pow(1 - ratio, 2.4);
      setProgress(Math.max(6, Math.round(eased * 100)));
      setLineIdx(Math.min(BOOT_LINES.length - 1, Math.floor(ratio * BOOT_LINES.length)));
      if (ratio < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        window.setTimeout(onComplete, 340);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [onComplete, prefersReduced]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 0.985 }}
      transition={{ duration: 0.3 }}
      className="tva-shell tva-crt-grid tva-scanlines relative flex min-h-[76vh] w-full flex-col items-center justify-center p-4 sm:p-8"
      role="status"
      aria-live="polite"
      aria-label="Cargando monitor TVA de procesos"
    >
      {/* Marco TemPad vertical estilo captura */}
      <div className="relative flex w-full max-w-[390px] flex-col items-center rounded-2xl border-2 border-[#e8751a] bg-[#0b0705]/90 p-5 shadow-[0_0_48px_rgba(232,117,26,0.28),inset_0_0_32px_rgba(232,117,26,0.12)]">
        {/* Esquinas superiores de telemetría */}
        <div className="flex w-full items-center justify-between text-[11px] font-bold tracking-widest text-[#e8751a]">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block size-2 rounded-full bg-[#ff9d3b] animate-pulse" />
            TEMPAD · {progress}%
          </span>
          <span className="rounded border border-[#e8751a]/60 bg-[#e8751a]/15 px-2 py-0.5 text-[10px] font-black tracking-[0.22em] text-[#ff9d3b]">
            TVA
          </span>
        </div>

        {/* Ilustración SVG animada de Miss Minutes */}
        <div className="relative my-4 flex items-center justify-center">
          <span
            aria-hidden
            className="mr-3 text-lg text-[#e8751a]/80 select-none"
          >
            ◀
          </span>

          <svg
            viewBox="0 0 160 175"
            className="mm-float h-44 w-44 drop-shadow-[0_0_16px_rgba(255,157,59,0.52)]"
            aria-hidden="true"
          >
            {/* Piernas y botitas */}
            <path
              d="M66 132 L62 154 L50 156 Q48 162 56 163 L69 162 L72 134"
              fill="none"
              stroke="#ff9d3b"
              strokeWidth="4.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M94 132 L98 154 L110 156 Q112 162 104 163 L91 162 L88 134"
              fill="none"
              stroke="#ff9d3b"
              strokeWidth="4.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Brazo izquierdo */}
            <path
              d="M35 88 Q16 98 20 116 L15 123 M20 116 L27 121"
              fill="none"
              stroke="#ff9d3b"
              strokeWidth="4.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Brazo derecho saludando */}
            <g className="mm-wave-arm">
              <path
                d="M124 88 Q144 76 142 54 L148 45 M142 54 L134 48 M142 54 L150 56"
                fill="none"
                stroke="#ff9d3b"
                strokeWidth="4.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>

            {/* Cuerpo / esfera de reloj retro */}
            <circle
              cx="80"
              cy="80"
              r="49"
              fill="#140c07"
              stroke="#e8751a"
              strokeWidth="4.5"
            />
            <circle
              cx="80"
              cy="80"
              r="42"
              fill="none"
              stroke="#ff9d3b"
              strokeWidth="1.5"
              strokeOpacity="0.48"
            />

            {/* Marcas horarias del reloj */}
            {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
              <line
                key={deg}
                x1="80"
                y1={deg % 90 === 0 ? "34" : "37"}
                x2="80"
                y2="43"
                stroke="#ff9d3b"
                strokeWidth={deg % 90 === 0 ? "3" : "1.6"}
                strokeLinecap="round"
                transform={`rotate(${deg} 80 80)`}
              />
            ))}

            {/* Agujas girando detrás de la cara */}
            <line
              x1="80"
              y1="80"
              x2="80"
              y2="52"
              stroke="#e8751a"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeOpacity="0.55"
              className="mm-hand-hour"
            />
            <line
              x1="80"
              y1="80"
              x2="108"
              y2="80"
              stroke="#f6c471"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeOpacity="0.7"
              className="mm-hand-minute"
            />

            {/* Ojos vintage estilo cartoon */}
            <g className="mm-eyes">
              <ellipse cx="66" cy="74" rx="8.5" ry="13" fill="#ff9d3b" />
              <ellipse cx="94" cy="74" rx="8.5" ry="13" fill="#ff9d3b" />
              <ellipse cx="68" cy="76" rx="4.2" ry="7.2" fill="#0d0805" />
              <ellipse cx="96" cy="76" rx="4.2" ry="7.2" fill="#0d0805" />
              {/* Pestañas retro */}
              <path
                d="M57 64 L52 60 M62 60 L59 55 M103 64 L108 60 M98 60 L101 55"
                stroke="#ff9d3b"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </g>

            {/* Sonrisa clásica */}
            <path
              d="M58 95 Q80 113 102 95"
              fill="none"
              stroke="#ff9d3b"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <path
              d="M55 93 Q58 97 62 94 M98 94 Q102 97 105 93"
              fill="none"
              stroke="#ff9d3b"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>

          <span
            aria-hidden
            className="ml-3 text-lg text-[#e8751a]/80 select-none"
          >
            ▶
          </span>
        </div>

        <p className="tva-glow-text text-sm font-black tracking-[0.26em] text-[#ff9d3b]">
          MISS MINUTES
        </p>

        {/* Línea de calibración */}
        <p className="mt-2 min-h-[2.25rem] text-center text-[11.5px] leading-relaxed text-[#f6c471]">
          {BOOT_LINES[lineIdx]}
        </p>

        {/* Barra de progreso CRT */}
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full border border-[#e8751a]/50 bg-[#1c120b]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#d45f12] via-[#ff9d3b] to-[#fce5be] transition-[width] duration-100"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="mt-4 flex w-full items-center justify-between text-[10px] tracking-widest text-[#b68452]">
          <span>FOR ALL TIME. ALWAYS.</span>
          <button
            type="button"
            onClick={onComplete}
            className="cursor-pointer rounded border border-[#e8751a]/55 px-2 py-0.5 font-bold uppercase text-[#ff9d3b] hover:bg-[#e8751a]/20 transition-colors"
          >
            Saltar
          </button>
        </div>
      </div>
    </motion.div>
  );
}
