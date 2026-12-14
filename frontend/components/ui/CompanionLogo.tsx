"use client";

import React, { useEffect, useState } from "react";

interface CompanionLogoProps {
  alt?: string;
  className?: string;
  /** Intervalo en ms entre cada reproducción del GIF (default 4000ms) */
  intervalMs?: number;
  /** Duración visible del GIF antes de volver al logo estático (default 2400ms) */
  gifDurationMs?: number;
}

/**
 * Logo base de Companion: muestra `/companion.jpg` estático y cada 4 segundos
 * lo reemplaza de forma imperceptible por `/companion.gif` manteniendo exactamente
 * la misma caja y forma (`object-cover`), sin saltos ni cambios de tamaño.
 */
export function CompanionLogo({
  alt = "Companion",
  className = "w-9 h-9 rounded-xl",
  intervalMs = 4000,
  gifDurationMs = 2400,
}: CompanionLogoProps) {
  const [showGif, setShowGif] = useState(false);
  const [cycle, setCycle] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    let hideTimer: number | null = null;
    const interval = window.setInterval(() => {
      setCycle((c) => c + 1);
      setShowGif(true);
      hideTimer = window.setTimeout(() => {
        setShowGif(false);
      }, gifDurationMs);
    }, intervalMs + gifDurationMs);

    return () => {
      window.clearInterval(interval);
      if (hideTimer !== null) window.clearTimeout(hideTimer);
    };
  }, [intervalMs, gifDurationMs]);

  return (
    <span
      className={`relative inline-block overflow-hidden shrink-0 bg-[#E4E4E4] ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/companion.jpg"
        alt={alt}
        className="w-full h-full object-cover scale-[1.85] block"
      />
      {showGif && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={cycle}
          src={`/companion.gif?c=${cycle}`}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover scale-[1.85] block pointer-events-none"
        />
      )}
    </span>
  );
}
