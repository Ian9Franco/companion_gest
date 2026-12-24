"use client";

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Smartphone } from "lucide-react";
import { TodayRightRail } from "@/components/dashboard/TodayRightRail";
import { PhoneFrame } from "@/components/dashboard/PhoneFrame";
import { StoryPlayer } from "@/components/dashboard/StoryPlayer";
import { isAnyModalOpen, isEditableElementFocused } from "@/lib/dashboard/useIdle";
import { useAppStore } from "@/lib/store";
import {
  ShowcaseItem,
  pickShowcaseQueue,
} from "@/lib/dashboard/showcaseMocks";
import { TaskItem } from "@/lib/types";

const DEFAULT_ALTERNATE_MS = 7_000;
const GOO_DURATION_MS = 720;

interface OriginRect {
  x: number;
  y: number;
  size: number;
}

interface ShowcaseColumnProps {
  tasks?: TaskItem[];
  onSelectTask?: (taskId: string) => void;
  /** Piezas opcionales para override/pruebas. Si se omite, lee datos reales desde `/api/dashboard/showcase`. */
  items?: ShowcaseItem[];
  /** Intervalo de alternancia automática entre calendario y celular (default 7_000 ms). */
  idleMs?: number;
  /** Notifica cuando el celular se abre o cierra (para coordinar Meta / Tareas activas). */
  onOpenChange?: (open: boolean) => void;
}

/**
 * Envuelve `TodayRightRail` sin desmontarlo nunca (queda `inert` cuando el celular está activo)
 * y alterna entre el calendario y el celular cada 7 s hasta que el usuario haga clic en alguno.
 * Si HOY no está visible (otro mes) o hay `prefers-reduced-motion`, usa fundido simple.
 */
export function ShowcaseColumn({
  tasks,
  onSelectTask,
  items: itemsOverride,
  idleMs = DEFAULT_ALTERNATE_MS,
  onOpenChange,
}: ShowcaseColumnProps) {
  const { activeFlavor } = useAppStore();
  const containerRef = useRef<HTMLDivElement>(null);
  const railWrapperRef = useRef<HTMLDivElement>(null);
  const phoneSlotRef = useRef<HTMLDivElement>(null);
  const morphTimerRef = useRef<number | null>(null);
  const rawGooId = useId();
  const gooFilterId = `showcase-goo-${rawGooId.replace(/:/g, "")}`;

  const [fetchedItems, setFetchedItems] = useState<ShowcaseItem[]>([]);
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [queue, setQueue] = useState<ShowcaseItem[]>([]);
  const [isDirty, setIsDirty] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [queryIdleMs, setQueryIdleMs] = useState<number | null>(null);
  const effectiveAlternateMs = queryIdleMs ?? idleMs;
  const [origin, setOrigin] = useState<OriginRect | null>(null);
  const [isMorphing, setIsMorphing] = useState(false);

  useEffect(() => {
    onOpenChange?.(open);
  }, [open, onOpenChange]);

  const items = useMemo(
    () => itemsOverride ?? fetchedItems,
    [itemsOverride, fetchedItems],
  );

  // Fase 2: cargar piezas reales desde `client_instagram_organic_cache` vía API
  useEffect(() => {
    if (itemsOverride !== undefined) return;
    let cancelled = false;

    const load = async () => {
      try {
        const res = await fetch("/api/dashboard/showcase", {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as { items?: ShowcaseItem[] };
        if (!cancelled && Array.isArray(data.items)) {
          setFetchedItems(data.items);
        }
      } catch {
        // Silencioso: si falla la red, simplemente no se activa el showcase
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [itemsOverride, activeFlavor.id]);

  const hasAnyItems = useMemo(() => items.length > 0, [items]);
  const isTodayFallback = useMemo(
    () => items.length > 0 && !items.some((item) => item.isToday),
    [items]
  );

  // Detectar prefers-reduced-motion
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // Permitir probar rápido sin esperar 60 s vía query param ?showcaseIdle=3000
  useEffect(() => {
    if (typeof window === "undefined") return;
    const param = new URLSearchParams(window.location.search).get("showcaseIdle");
    if (!param) return;
    const parsed = Number(param);
    if (!Number.isFinite(parsed) || parsed < 500) return;
    const timer = window.setTimeout(() => setQueryIdleMs(parsed), 0);
    return () => window.clearTimeout(timer);
  }, []);

  // Aplicar atributo nativo `inert` al TodayRightRail cuando el celular está activo
  useEffect(() => {
    const el = railWrapperRef.current;
    if (!el) return;
    if (open) {
      el.setAttribute("inert", "");
    } else {
      el.removeAttribute("inert");
    }
  }, [open]);

  const measureTodayOrigin = useCallback((): OriginRect | null => {
    const container = containerRef.current;
    if (!container) return null;
    const todayBtn = container.querySelector<HTMLElement>('[data-showcase-today="true"]');
    if (!todayBtn) return null;

    const cRect = container.getBoundingClientRect();
    const tRect = todayBtn.getBoundingClientRect();
    // Verificar que el círculo esté realmente dentro del viewport visible de la columna
    if (tRect.width === 0 || tRect.height === 0) return null;

    return {
      x: tRect.left - cRect.left + tRect.width / 2,
      y: tRect.top - cRect.top + tRect.height / 2,
      size: Math.max(tRect.width, tRect.height),
    };
  }, []);

  const triggerMorphWindow = useCallback(() => {
    if (morphTimerRef.current !== null) {
      window.clearTimeout(morphTimerRef.current);
    }
    setIsMorphing(true);
    morphTimerRef.current = window.setTimeout(() => {
      morphTimerRef.current = null;
      setIsMorphing(false);
    }, GOO_DURATION_MS + 40);
  }, []);

  useEffect(() => {
    return () => {
      if (morphTimerRef.current !== null) {
        window.clearTimeout(morphTimerRef.current);
      }
    };
  }, []);

  const openShowcase = useCallback(() => {
    const nextQueue = pickShowcaseQueue(items, 5);
    if (nextQueue.length === 0) return;

    const measured = reducedMotion ? null : measureTodayOrigin();
    setOrigin(measured);
    setQueue(nextQueue);
    setOpen(true);
    if (measured) {
      triggerMorphWindow();
    }
  }, [items, measureTodayOrigin, reducedMotion, triggerMorphWindow]);

  const closeShowcase = useCallback(() => {
    const measured = reducedMotion ? null : measureTodayOrigin();
    setOrigin(measured);
    setOpen(false);
    if (measured) {
      triggerMorphWindow();
    }
  }, [measureTodayOrigin, reducedMotion, triggerMorphWindow]);

  // Alternar automáticamente entre calendario y celular cada 7 s hasta que el usuario haga clic en alguno
  useEffect(() => {
    if (pinned || reducedMotion || !hasAnyItems || isDirty) return;
    if (!Number.isFinite(effectiveAlternateMs) || effectiveAlternateMs <= 0) return;

    const timer = window.setTimeout(() => {
      if (document.hidden) return;
      if (!open && (isEditableElementFocused() || isAnyModalOpen())) return;
      if (open) {
        closeShowcase();
      } else {
        openShowcase();
      }
    }, effectiveAlternateMs);

    return () => window.clearTimeout(timer);
  }, [
    pinned,
    reducedMotion,
    hasAnyItems,
    isDirty,
    open,
    effectiveAlternateMs,
    openShowcase,
    closeShowcase,
  ]);

  // Cerrar con Esc o clic fuera del celular (sin disparar accidentalmente botones de abajo)
  useEffect(() => {
    if (!open) return;
    let swallowNextClick = false;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPinned(true);
        closeShowcase();
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (phoneSlotRef.current?.contains(target)) {
        setPinned(true);
        return;
      }
      swallowNextClick = true;
      e.preventDefault();
      e.stopPropagation();
      setPinned(true);
      closeShowcase();
    };

    const onClickCapture = (e: MouseEvent) => {
      if (!swallowNextClick) return;
      swallowNextClick = false;
      e.preventDefault();
      e.stopPropagation();
    };

    window.addEventListener("keydown", onKeyDown);
    const armTimer = window.setTimeout(() => {
      document.addEventListener("pointerdown", onPointerDown, true);
      document.addEventListener("click", onClickCapture, true);
    }, 0);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.clearTimeout(armTimer);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("click", onClickCapture, true);
    };
  }, [open, closeShowcase]);

  const useGoo = Boolean(origin) && !reducedMotion;

  return (
    <div ref={containerRef} className="relative min-w-0 w-full">
      {/* Filtro SVG goo montado SOLO durante la transición */}
      {isMorphing && useGoo && (
        <svg
          aria-hidden="true"
          width="0"
          height="0"
          className="pointer-events-none absolute"
        >
          <defs>
            <filter id={gooFilterId}>
              <feGaussianBlur in="SourceGraphic" stdDeviation="12" result="blur" />
              <feColorMatrix
                in="blur"
                mode="matrix"
                values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9"
                result="goo"
              />
              <feComposite in="SourceGraphic" in2="goo" operator="atop" />
            </filter>
          </defs>
        </svg>
      )}

      {/* Botón compacto para abrir manualmente (oculto si no hay piezas) */}
      {hasAnyItems && !open && (
        <div className="mb-2 flex items-center justify-end">
          <button
            type="button"
            onClick={() => {
              setPinned(true);
              openShowcase();
            }}
            title={
              isTodayFallback
                ? "Ver lo último publicado"
                : "Ver lo publicado hoy"
            }
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-canvas-alt)] px-3 py-1 text-[11px] font-bold text-[var(--text-primary)] cursor-pointer transition-colors"
          >
            <Smartphone className="size-3.5 text-[var(--ui-accent-ink)]" />
            <span>{isTodayFallback ? "Ver recientes" : "Ver publicado hoy"}</span>
          </button>
        </div>
      )}

      {/* Capa de fondo "goo" (solo formas planas, solo durante la transición) */}
      {isMorphing && useGoo && origin && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 overflow-hidden rounded-[28px]"
          style={{ filter: `url(#${gooFilterId})` }}
        >
          <motion.span
            initial={
              open
                ? {
                    x: origin.x - origin.size / 2,
                    y: origin.y - origin.size / 2,
                    width: origin.size,
                    height: origin.size,
                    borderRadius: 999,
                    opacity: 1,
                  }
                : {
                    x: 16,
                    y: 0,
                    width: "calc(100% - 32px)",
                    height: "min(640px, calc(100dvh - 7.5rem))",
                    borderRadius: 34,
                    opacity: 1,
                  }
            }
            animate={
              open
                ? {
                    x: 16,
                    y: 0,
                    width: "calc(100% - 32px)",
                    height: "min(640px, calc(100dvh - 7.5rem))",
                    borderRadius: 34,
                    opacity: 0,
                  }
                : {
                    x: origin.x - origin.size / 2,
                    y: origin.y - origin.size / 2,
                    width: origin.size,
                    height: origin.size,
                    borderRadius: 999,
                    opacity: 0,
                  }
            }
            transition={{
              duration: GOO_DURATION_MS / 1000,
              ease: [0.22, 1, 0.36, 1],
              opacity: { duration: 0.2, delay: (GOO_DURATION_MS - 200) / 1000 },
            }}
            className="absolute block bg-[var(--ui-accent-soft)]"
          />
          <motion.span
            initial={open ? { opacity: 0.9, scale: 1 } : { opacity: 0, scale: 0.9 }}
            animate={open ? { opacity: 0, scale: 0.94 } : { opacity: 0, scale: 1 }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-x-0 top-0 h-[280px] rounded-[24px] bg-[var(--bg-surface)]"
          />
        </div>
      )}

      {/* TodayRightRail nunca se desmonta: queda oculto e `inert` al abrir el celular */}
      <motion.div
        ref={railWrapperRef}
        aria-hidden={open}
        onPointerDownCapture={() => {
          if (!open) setPinned(true);
        }}
        animate={
          open
            ? reducedMotion
              ? { opacity: 0 }
              : { opacity: 0, scale: 0.96 }
            : { opacity: 1, scale: 1 }
        }
        transition={{
          duration: reducedMotion ? 0.2 : open ? 0.32 : 0.42,
          ease: [0.22, 1, 0.36, 1],
        }}
        className={open ? "pointer-events-none select-none" : undefined}
      >
        <TodayRightRail
          tasks={tasks}
          onSelectTask={onSelectTask}
          onDirtyChange={setIsDirty}
        />
      </motion.div>

      {/* Celular superpuesto en el mismo ancho de columna (sin mover el layout y sin generar scroll) */}
      <AnimatePresence>
        {open && queue.length > 0 && (
          <motion.div
            key="showcase-phone"
            initial={
              useGoo && origin
                ? {
                    opacity: 0,
                    scale: 0.28,
                    x: 0,
                    y: Math.max(-120, Math.min(220, origin.y - 260)),
                  }
                : { opacity: 0 }
            }
            animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
            exit={
              useGoo && origin
                ? {
                    opacity: 0,
                    scale: 0.32,
                    y: Math.max(-120, Math.min(220, origin.y - 260)),
                  }
                : { opacity: 0 }
            }
            transition={{
              duration: reducedMotion ? 0.22 : GOO_DURATION_MS / 1000,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="absolute inset-x-0 top-0 z-20 flex justify-center"
          >
            <div ref={phoneSlotRef} className="w-full">
              <PhoneFrame>
                <StoryPlayer
                  items={queue}
                  onClose={() => {
                    setPinned(true);
                    closeShowcase();
                  }}
                  reducedMotion={reducedMotion}
                />
              </PhoneFrame>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
