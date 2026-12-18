"use client";

import React, { useEffect, useRef, useState } from "react";

interface CompanionLogoProps {
  alt?: string;
  className?: string;
  /** Intervalo en ms entre cada reproducción del GIF (default 4000ms) */
  intervalMs?: number;
  /** Duración visible del GIF antes de volver al logo estático (default 2400ms) */
  gifDurationMs?: number;
}

const COMPANION_GIF_PATH = "/companion.webp";

/**
 * Logo base de Companion: muestra `/companion.jpg` estático y cada 4 segundos
 * lo reemplaza de forma imperceptible por `/companion.webp` manteniendo exactamente
 * la misma caja y forma (`object-cover`), sin saltos ni cambios de tamaño.
 *
 * La animación WebP (~46 KB) se descarga una sola vez y se reutiliza vía blob URL
 * (sin query de cache-bust en cada ciclo) para evitar re-transferencias por pestaña.
 */
export function CompanionLogo({
  alt = "Companion",
  className = "w-9 h-9 rounded-xl",
  intervalMs = 4000,
  gifDurationMs = 3000,
}: CompanionLogoProps) {
  const [showGif, setShowGif] = useState(false);
  const [gifBlobUrl, setGifBlobUrl] = useState<string | null>(null);
  const gifRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    const controller = new AbortController();
    let objectUrl: string | null = null;

    void (async () => {
      try {
        const response = await fetch(COMPANION_GIF_PATH, {
          signal: controller.signal,
        });
        if (!response.ok) return;
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        const url = URL.createObjectURL(blob);
        if (controller.signal.aborted) {
          URL.revokeObjectURL(url);
          return;
        }
        objectUrl = url;
        setGifBlobUrl(url);
      } catch {
        /* ignore abort / network errors — static logo still shows */
      }
    })();

    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, []);

  useEffect(() => {
    if (!gifBlobUrl) return;
    if (typeof window === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    let hideTimer: number | null = null;
    let interval: number | null = null;

    const playCycle = () => {
      setShowGif(true);
      hideTimer = window.setTimeout(() => {
        setShowGif(false);
      }, gifDurationMs);
    };

    const clearTimers = () => {
      if (interval !== null) {
        window.clearInterval(interval);
        interval = null;
      }
      if (hideTimer !== null) {
        window.clearTimeout(hideTimer);
        hideTimer = null;
      }
    };

    const pause = () => {
      clearTimers();
      setShowGif(false);
    };

    const resume = () => {
      if (interval !== null) return;
      interval = window.setInterval(playCycle, intervalMs + gifDurationMs);
    };

    const onVisibilityChange = () => {
      if (document.hidden) pause();
      else resume();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    if (!document.hidden) resume();

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      pause();
    };
  }, [gifBlobUrl, intervalMs, gifDurationMs]);

  useEffect(() => {
    if (!showGif || !gifBlobUrl) return;
    const img = gifRef.current;
    if (!img) return;
    // Remount may reuse decoded frames; force frame 0 without refetching.
    img.src = "";
    img.src = gifBlobUrl;
  }, [showGif, gifBlobUrl]);

  return (
    <span
      className={`relative inline-block overflow-hidden shrink-0 bg-[#DFDFDF] ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/companion.jpg"
        alt={alt}
        className="w-full h-full object-cover block"
      />
      {showGif && gifBlobUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={gifRef}
          src={gifBlobUrl}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover block pointer-events-none"
        />
      )}
    </span>
  );
}