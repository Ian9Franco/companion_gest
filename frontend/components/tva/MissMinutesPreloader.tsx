"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ShieldAlert, ShieldCheck } from "lucide-react";

interface MissMinutesPreloaderProps {
  onComplete: () => void;
}

type BootPhase = "denied" | "granted";

/**
 * Preloader retro TemPad de la TVA usando los WebP transparentes de Miss Minutes:
 *   1. ACCESO DENEGADO (verificando identidad variante)
 *   2. ACCESO CONCEDIDO (habilitando la Sagrada Línea del Tiempo)
 */
export function MissMinutesPreloader({ onComplete }: MissMinutesPreloaderProps) {
  const prefersReduced = useReducedMotion();
  const [phase, setPhase] = useState<BootPhase>("denied");
  const [progress, setProgress] = useState(prefersReduced ? 100 : 8);

  useEffect(() => {
    if (prefersReduced) {
      const t1 = window.setTimeout(() => setPhase("granted"), 250);
      const t2 = window.setTimeout(onComplete, 550);
      return () => {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
      };
    }

    const start = performance.now();
    const deniedUntilMs = 1950;
    const totalMs = 3900;
    let rafId = 0;
    let switchedToGranted = false;

    const tick = (now: number) => {
      const elapsed = now - start;
      const ratio = Math.min(1, elapsed / totalMs);
      setProgress(Math.max(8, Math.round(ratio * 100)));

      if (!switchedToGranted && elapsed >= deniedUntilMs) {
        switchedToGranted = true;
        setPhase("granted");
      }

      if (ratio < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        window.setTimeout(onComplete, 320);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [onComplete, prefersReduced]);

  const isDenied = phase === "denied";

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 0.985 }}
      transition={{ duration: 0.28 }}
      className="tva-shell tva-crt-grid tva-scanlines relative flex min-h-[76vh] w-full flex-col items-center justify-center p-4 sm:p-8"
      role="status"
      aria-live="polite"
      aria-label={isDenied ? "Acceso denegado, verificando credenciales" : "Acceso concedido"}
    >
      <div
        className={`relative flex w-full max-w-[400px] flex-col items-center rounded-2xl border-2 bg-[#0b0705]/95 p-5 transition-colors duration-300 ${
          isDenied
            ? "border-[#ef4444]/85 shadow-[0_0_52px_rgba(239,68,68,0.28),inset_0_0_28px_rgba(239,68,68,0.14)]"
            : "border-[#22c55e]/85 shadow-[0_0_52px_rgba(34,197,94,0.26),inset_0_0_28px_rgba(34,197,94,0.12)]"
        }`}
      >
        {/* Barra superior TemPad */}
        <div className="flex w-full items-center justify-between text-[11px] font-bold tracking-widest">
          <span
            className={`inline-flex items-center gap-1.5 ${
              isDenied ? "text-[#fca5a5]" : "text-[#86efac]"
            }`}
          >
            <span
              className={`inline-block size-2 rounded-full animate-pulse ${
                isDenied ? "bg-[#ef4444]" : "bg-[#22c55e]"
              }`}
            />
            TEMPAD · {progress}%
          </span>
          <img
            src="/miss_minutes/miss_minutes_logo.png"
            alt="Miss Minutes"
            className="size-7 rounded-full object-cover ring-1 ring-[#ff9d3b]/60"
          />
        </div>

        {/* GIF/WebP transparente de Miss Minutes */}
        <div className="relative my-3 flex h-[230px] w-full items-center justify-center">
          <AnimatePresence mode="wait">
            {isDenied ? (
              <motion.img
                key="mm-denied"
                src="/miss_minutes/miss_minutes_accessdenied.webp"
                alt="Miss Minutes — Acceso denegado"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.94 }}
                transition={{ duration: 0.22 }}
                className="h-[224px] w-auto object-contain drop-shadow-[0_0_22px_rgba(239,68,68,0.42)] select-none"
              />
            ) : (
              <motion.img
                key="mm-approve"
                src="/miss_minutes/miss_minutes_accessapprove.webp"
                alt="Miss Minutes — Acceso concedido"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.24 }}
                className="h-[224px] w-auto object-contain drop-shadow-[0_0_22px_rgba(34,197,94,0.42)] select-none"
              />
            )}
          </AnimatePresence>
        </div>

        {/* Banner Acceso Denegado -> Acceso Concedido */}
        <AnimatePresence mode="wait">
          <motion.div
            key={phase}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="flex flex-col items-center text-center"
          >
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-black tracking-[0.22em] uppercase ${
                isDenied
                  ? "border-[#ef4444]/80 bg-[#ef4444]/18 text-[#fecaca]"
                  : "border-[#22c55e]/80 bg-[#22c55e]/18 text-[#bbf7d0]"
              }`}
            >
              {isDenied ? (
                <>
                  <ShieldAlert className="size-3.5" /> Acceso Denegado
                </>
              ) : (
                <>
                  <ShieldCheck className="size-3.5" /> Acceso Concedido
                </>
              )}
            </span>

            <p className="mt-2.5 min-h-[2.3rem] max-w-[320px] text-[11.5px] leading-relaxed text-[#f6c471]">
              {isDenied
                ? "¡Alto ahí, variante! Verificando tu credencial en la Sagrada Línea del Tiempo…"
                : "¡Bienvenid@, y'all! Autorización confirmada. For All Time. Always."}
            </p>
          </motion.div>
        </AnimatePresence>

        {/* Barra de progreso */}
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full border border-[#e8751a]/45 bg-[#1a110b]">
          <div
            className={`h-full rounded-full transition-[width,background] duration-150 ${
              isDenied
                ? "bg-gradient-to-r from-[#b91c1c] via-[#ef4444] to-[#ff9d3b]"
                : "bg-gradient-to-r from-[#15803d] via-[#22c55e] to-[#f6c471]"
            }`}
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
