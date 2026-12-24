"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Pause, X } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { CLIENT_PALETTES } from "@/lib/types";
import type { ShowcaseItem } from "@/lib/dashboard/showcaseMocks";

const STORY_DURATION_MS = 5000;
const POST_DURATION_MS = 6000;

interface StoryPlayerProps {
  items: ShowcaseItem[];
  onClose: () => void;
  reducedMotion?: boolean;
}

/**
 * Reproductor de piezas publicadas (historias 5 s, posts 6 s).
 * - Pausa en hover y cuando la pestaña no está visible.
 * - Si una imagen o video falla, salta automáticamente a la siguiente pieza.
 * - Sin logos de Instagram.
 */
export function StoryPlayer({ items, onClose, reducedMotion = false }: StoryPlayerProps) {
  const [index, setIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);
  const [failedIds, setFailedIds] = useState<Record<string, true>>({});

  const elapsedRef = useRef(0);
  const lastFrameRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  const activeItems = items.filter((item) => !failedIds[item.id]);
  const safeIndex = activeItems.length > 0 ? Math.min(index, activeItems.length - 1) : 0;
  const current = activeItems[safeIndex] ?? null;
  const durationMs = current?.kind === "post" ? POST_DURATION_MS : STORY_DURATION_MS;
  const paused = hovered || tabHidden;

  // Precargar imágenes antes de mostrarlas
  useEffect(() => {
    const preloaded: HTMLImageElement[] = [];
    for (const item of items) {
      if (item.mediaType !== "image") continue;
      const img = new Image();
      img.src = item.mediaUrl;
      preloaded.push(img);
    }
    return () => {
      for (const img of preloaded) {
        img.src = "";
      }
    };
  }, [items]);

  // Pausar si la pestaña no está visible
  useEffect(() => {
    const onVisibility = () => setTabHidden(document.hidden);
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const goNext = useCallback(() => {
    elapsedRef.current = 0;
    lastFrameRef.current = null;
    setProgress(0);
    setIndex((prev) => {
      if (activeItems.length <= 1) return 0;
      if (prev + 1 >= activeItems.length) {
        onClose();
        return prev;
      }
      return prev + 1;
    });
  }, [activeItems.length, onClose]);

  const goPrev = useCallback(() => {
    elapsedRef.current = 0;
    lastFrameRef.current = null;
    setProgress(0);
    setIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const handleMediaError = useCallback(
    (failedId: string) => {
      elapsedRef.current = 0;
      lastFrameRef.current = null;
      setProgress(0);
      setFailedIds((prev) => {
        const next = { ...prev, [failedId]: true as const };
        const remaining = items.filter((it) => !next[it.id]);
        if (remaining.length === 0) {
          window.setTimeout(() => onClose(), 0);
        }
        return next;
      });
    },
    [items, onClose]
  );

  // Reiniciar progreso al cambiar de pieza
  useEffect(() => {
    elapsedRef.current = 0;
    lastFrameRef.current = null;
    const resetTimer = window.setTimeout(() => setProgress(0), 0);
    return () => window.clearTimeout(resetTimer);
  }, [current?.id]);

  // Loop de barras de progreso con limpieza de rAF
  useEffect(() => {
    if (!current || paused) {
      lastFrameRef.current = null;
      return;
    }

    const tick = (now: number) => {
      if (lastFrameRef.current === null) {
        lastFrameRef.current = now;
      }
      const delta = now - lastFrameRef.current;
      lastFrameRef.current = now;
      elapsedRef.current += delta;

      const pct = Math.min(1, elapsedRef.current / durationMs);
      setProgress(pct);

      if (pct >= 1) {
        goNext();
        return;
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      lastFrameRef.current = null;
    };
  }, [current, durationMs, goNext, paused]);

  if (!current) return null;

  const palette = CLIENT_PALETTES[current.palette] ?? CLIENT_PALETTES.rose;

  return (
    <div
      className="relative h-full w-full flex flex-col select-none bg-[#181614]"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Barras de progreso superiores */}
      <div className="absolute top-0 inset-x-0 z-20 px-3 pt-2.5 flex items-center gap-1">
        {activeItems.map((item, i) => {
          const fill = i < safeIndex ? 1 : i === safeIndex ? progress : 0;
          return (
            <div
              key={item.id}
              className="h-[3px] flex-1 rounded-full bg-white/30 overflow-hidden"
            >
              <div
                className="h-full bg-white rounded-full"
                style={{
                  width: `${fill * 100}%`,
                }}
              />
            </div>
          );
        })}
      </div>

      {/* Header: cliente + hora + cerrar */}
      <div className="absolute top-5 inset-x-0 z-20 px-3 pt-1 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="keep-light size-8 rounded-full flex items-center justify-center text-[11px] font-bold text-[#141413] shrink-0 border border-white/60"
            style={{ backgroundColor: palette.bg }}
          >
            {current.clientInitials}
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold text-white truncate drop-shadow-sm">
              {current.clientName}
            </p>
            <p className="text-[10px] font-medium text-white/85 truncate drop-shadow-sm">
              {current.publishedLabel} · {current.kind === "story" ? "Historia" : "Post"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {paused && !tabHidden && (
            <span
              aria-label="En pausa"
              className="size-6 rounded-full bg-black/40 text-white flex items-center justify-center"
            >
              <Pause className="size-3" />
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar vista de publicaciones"
            className="size-7 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="size-3.5" />
          </button>
        </div>
      </div>

      {/* Gradiente superior para legibilidad del header */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 inset-x-0 h-24 z-10 bg-gradient-to-b from-black/55 to-transparent"
      />

      {/* Media con transición suave */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={current.id}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 1.02 }}
            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0 }}
            transition={{ duration: reducedMotion ? 0.16 : 0.24 }}
            className="absolute inset-0"
          >
            {current.mediaType === "video" ? (
              <video
                src={current.mediaUrl}
                muted
                playsInline
                autoPlay
                onError={() => handleMediaError(current.id)}
                className="h-full w-full object-cover"
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={current.mediaUrl}
                alt={`${current.clientName} — ${current.caption ?? current.publishedLabel}`}
                onError={() => handleMediaError(current.id)}
                className="h-full w-full object-cover"
              />
            )}
          </motion.div>
        </AnimatePresence>

        {/* Zonas de tap izquierda/derecha para navegar */}
        <button
          type="button"
          onClick={goPrev}
          aria-label="Pieza anterior"
          className="absolute inset-y-16 left-0 w-1/3 z-10 cursor-pointer bg-transparent focus:outline-none"
        />
        <button
          type="button"
          onClick={goNext}
          aria-label="Siguiente pieza"
          className="absolute inset-y-16 right-0 w-2/3 z-10 cursor-pointer bg-transparent focus:outline-none"
        />
      </div>

      {/* Footer: caption + Abrir ficha */}
      <div className="absolute bottom-0 inset-x-0 z-20 px-3.5 pb-3.5 pt-10 bg-gradient-to-t from-black/75 via-black/45 to-transparent space-y-2.5">
        {current.caption && (
          <p className="text-[11px] leading-snug text-white/95 line-clamp-2">
            {current.caption}
          </p>
        )}
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold text-white/75 tabular-nums">
            {safeIndex + 1} / {activeItems.length}
          </span>
          <Link
            href={current.href}
            className="inline-flex items-center gap-1 rounded-full bg-white text-[#141413] hover:bg-white/90 px-3 py-1.5 text-[11px] font-bold transition-colors"
          >
            <span>Abrir ficha</span>
            <ArrowUpRight className="size-3" />
          </Link>
        </div>
      </div>
    </div>
  );
}
