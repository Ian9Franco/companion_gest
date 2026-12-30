"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ShieldAlert, ShieldCheck } from "lucide-react";

interface MissMinutesPreloaderProps {
  onComplete: () => void;
}

type BootPhase = "denied" | "granted";

/**
 * Preloader retro TemPad de la TVA con globo de diálogo de Miss Minutes:
 *   1. ACCESO DENEGADO (verificando credencial variante)
 *   2. ACCESO CONCEDIDO (solo ingresa cuando la barra llega al 100%)
 */
export function MissMinutesPreloader({ onComplete }: MissMinutesPreloaderProps) {
  const prefersReduced = useReducedMotion();
  const [phase, setPhase] = useState<BootPhase>("denied");
  const [progress, setProgress] = useState(prefersReduced ? 0 : 2);

  useEffect(() => {
    let cancelled = false;
    let finishTimer: number | null = null;
    let rafId = 0;

    if (prefersReduced) {
      const t1 = window.setTimeout(() => {
        if (cancelled) return;
        setProgress(55);
        setPhase("granted");
      }, 280);
      const t2 = window.setTimeout(() => {
        if (cancelled) return;
        setProgress(100);
        finishTimer = window.setTimeout(() => {
          if (!cancelled) onComplete();
        }, 220);
      }, 620);
      return () => {
        cancelled = true;
        window.clearTimeout(t1);
        window.clearTimeout(t2);
        if (finishTimer !== null) window.clearTimeout(finishTimer);
      };
    }

    const start = performance.now();
    const deniedUntilMs = 2050;
    const fillDurationMs = 4200;
    let switchedToGranted = false;

    const tick = (now: number) => {
      if (cancelled) return;
      const elapsed = now - start;
      const ratio = Math.min(1, elapsed / fillDurationMs);
      const nextProgress = Math.round(ratio * 100);
      setProgress(nextProgress);

      if (!switchedToGranted && elapsed >= deniedUntilMs) {
        switchedToGranted = true;
        setPhase("granted");
      }

      if (ratio < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        // Garantiza que la barra se vea al 100% antes de entrar
        setProgress(100);
        setPhase("granted");
        finishTimer = window.setTimeout(() => {
          if (!cancelled) onComplete();
        }, 380);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      if (finishTimer !== null) window.clearTimeout(finishTimer);
    };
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
        className={`relative flex w-full max-w-[420px] flex-col items-center rounded-2xl border-2 bg-[#0b0705]/95 p-5 transition-colors duration-300 ${
          isDenied
            ? "border-[#ef4444]/85 shadow-[0_0_52px_rgba(239,68,68,0.28),inset_0_0_28px_rgba(239,68,68,0.14)]"
            : "border-[#22c55e]/85 shadow-[0_0_52px_rgba(34,197,94,0.26),inset_0_0_28px_rgba(34,197,94,0.12)]"
        }`}
      >
        {/* Barra superior TemPad */}
        <div className="flex w-full items-center justify-between text-[11px] font-bold tracking-widest">
          <span
            className={`inline-flex items-center gap-1.5 tabular-nums ${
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

        {/* Globo de diálogo apuntando a Miss Minutes */}
        <div className="relative mt-4 w-full max-w-[320px]">
          <AnimatePresence mode="wait">
            <motion.div
              key={phase}
              initial={{ opacity: 0, y: 6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.96 }}
              transition={{ duration: 0.22 }}
              className={`relative rounded-2xl border-2 px-4 py-2.5 text-center shadow-lg ${
                isDenied
                  ? "border-[#ef4444]/85 bg-[#1b0c0c] text-[#fee2e2]"
                  : "border-[#22c55e]/85 bg-[#0c1a11] text-[#dcfce7]"
              }`}
            >
              <p className="text-[11.5px] font-bold leading-snug">
                {isDenied
                  ? "“Hold on there, Variant! Let me take a little look at your temporal pass, darlin'...”"
                  : "“Howdy, y'all! Everything looks to be in order on the Sacred Timeline! Y'all have a wonderful day!”"}
              </p>
              {/* Colita del globo apuntando hacia abajo (a Miss Minutes) */}
              <span
                aria-hidden
                className={`absolute left-1/2 -bottom-[9px] size-4 -translate-x-1/2 rotate-45 border-r-2 border-b-2 ${
                  isDenied
                    ? "border-[#ef4444]/85 bg-[#1b0c0c]"
                    : "border-[#22c55e]/85 bg-[#0c1a11]"
                }`}
              />
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Miss Minutes animada (WebP transparente) */}
        <div className="relative mt-2 mb-2 flex h-[220px] w-full items-center justify-center">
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
                className="h-[214px] w-auto object-contain drop-shadow-[0_0_22px_rgba(239,68,68,0.42)] select-none"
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
                className="h-[214px] w-auto object-contain drop-shadow-[0_0_22px_rgba(34,197,94,0.42)] select-none"
              />
            )}
          </AnimatePresence>
        </div>

        {/* Estado Acceso Denegado -> Acceso Concedido */}
        <AnimatePresence mode="wait">
          <motion.span
            key={phase}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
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
          </motion.span>
        </AnimatePresence>

        {/* Barra de progreso (solo ingresa al llegar a 100%) */}
        <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full border border-[#e8751a]/50 bg-[#1a110b]">
          <div
            className={`h-full rounded-full transition-[background] duration-200 ${
              isDenied
                ? "bg-gradient-to-r from-[#b91c1c] via-[#ef4444] to-[#ff9d3b]"
                : "bg-gradient-to-r from-[#15803d] via-[#22c55e] to-[#f6c471]"
            }`}
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="mt-4 flex w-full items-center justify-between text-[10px] tracking-widest text-[#d1a26d]">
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
