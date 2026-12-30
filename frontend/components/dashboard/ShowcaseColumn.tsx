"use client";

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, Smartphone } from "lucide-react";
import { TodayRightRail } from "@/components/dashboard/TodayRightRail";
import { PhoneFrame } from "@/components/dashboard/PhoneFrame";
import { StoryPlayer } from "@/components/dashboard/StoryPlayer";
import { isAnyModalOpen, isEditableElementFocused } from "@/lib/dashboard/useIdle";
import { useAppStore } from "@/lib/store";
import {
  ShowcaseItem,
  pickShowcaseQueue,
} from "@/lib/dashboard/showcaseMocks";
import { shouldShowDashboardShowcaseToggle } from "@/lib/dashboard/showcaseViewToggle";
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
  /** Señal externa (ej. botón superior en mobile) para abrir y fijar el celular al instante. */
  externalOpenSignal?: number;
  /** Notifica si hay piezas disponibles para mostrar el acceso rápido en mobile. */
  onHasItemsChange?: (hasItems: boolean) => void;
}

/**
 * Envuelve `TodayRightRail` sin desmontarlo nunca (queda `inert` cuando el celular está activo)
 * y alterna entre el calendario y el celular cada 7 s hasta que el usuario haga clic en alguno.
 * En pantallas `< xl` (mobile/tablet), el celular se abre centrado en un overlay sin necesidad de ir al fondo.
 */
export function ShowcaseColumn({
  tasks,
  onSelectTask,
  items: itemsOverride,
  idleMs = DEFAULT_ALTERNATE_MS,
  onOpenChange,
  externalOpenSignal = 0,
  onHasItemsChange,
}: ShowcaseColumnProps) {
  const { activeFlavor } = useAppStore();
  const containerRef = useRef<HTMLDivElement>(null);
  const railWrapperRef = useRef<HTMLDivElement>(null);
  const phoneSlotRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLDivElement>(null);
  const morphTimerRef = useRef<number | null>(null);
  const rawGooId = useId();
  const gooFilterId = `showcase-goo-${rawGooId.replace(/:/g, "")}`;

  const [fetchedItems, setFetchedItems] = useState<ShowcaseItem[]>([]);
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [queue, setQueue] = useState<ShowcaseItem[]>([]);
  const [isDirty, setIsDirty] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isCompactViewport, setIsCompactViewport] = useState(false);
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

  useEffect(() => {
    onHasItemsChange?.(hasAnyItems);
  }, [hasAnyItems, onHasItemsChange]);

  // Detectar prefers-reduced-motion y viewport mobile/tablet (< xl)
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mqCompact = window.matchMedia("(max-width: 1279px)");
    const sync = () => setReducedMotion(mq.matches);
    const syncCompact = () => setIsCompactViewport(mqCompact.matches);
    sync();
    syncCompact();
    mq.addEventListener("change", sync);
    mqCompact.addEventListener("change", syncCompact);
    return () => {
      mq.removeEventListener("change", sync);
      mqCompact.removeEventListener("change", syncCompact);
    };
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

  // Aplicar `inert` solo en desktop: en mobile el calendario sigue accesible vía el toggle.
  useEffect(() => {
    const el = railWrapperRef.current;
    if (!el) return;
    if (open && !isCompactViewport) {
      el.setAttribute("inert", "");
    } else {
      el.removeAttribute("inert");
    }
  }, [open, isCompactViewport]);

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

  // Abrir desde el botón superior en mobile/tablet
  const lastSignalRef = useRef(externalOpenSignal);
  useEffect(() => {
    if (externalOpenSignal === lastSignalRef.current) return;
    lastSignalRef.current = externalOpenSignal;
    const t = window.setTimeout(() => {
      setPinned(true);
      openShowcase();
    }, 0);
    return () => window.clearTimeout(t);
  }, [externalOpenSignal, openShowcase]);

  // Alternar automáticamente entre calendario y celular cada 7 s solo en desktop (xl+)
  useEffect(() => {
    if (isCompactViewport || pinned || reducedMotion || !hasAnyItems || isDirty) return;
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
    isCompactViewport,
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
      if (toggleRef.current?.contains(target)) {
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
    <div className="min-w-0 w-full">
      {/* Toggle manual calendario / publicaciones (visible en desktop, tablet y mobile) */}
      {shouldShowDashboardShowcaseToggle(open, isCompactViewport, hasAnyItems) && (
        <div ref={toggleRef} className="relative z-30 mb-2 flex items-center justify-end">
          {open ? (
            <button
              type="button"
              onClick={() => {
                setPinned(true);
                closeShowcase();
              }}
              title="Volver al mini-calendario"
              aria-pressed={true}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-canvas-alt)] px-3 py-1 text-[11px] font-bold text-[var(--text-primary)] cursor-pointer transition-colors"
            >
              <CalendarDays className="size-3.5 text-[var(--ui-accent-ink)]" />
              <span>Calendario</span>
            </button>
          ) : (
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
              aria-pressed={false}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-canvas-alt)] px-3 py-1 text-[11px] font-bold text-[var(--text-primary)] cursor-pointer transition-colors"
            >
              <Smartphone className="size-3.5 text-[var(--ui-accent-ink)]" />
              <span>{isTodayFallback ? "Ver recientes" : "Ver publicado hoy"}</span>
            </button>
          )}
        </div>
      )}

      <div
        ref={containerRef}
        className="relative min-w-0 w-full [perspective:1200px]"
      >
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

      {/* Capa de fondo "goo" liquid lens (solo formas planas, solo durante la transición) */}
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
                    scaleX: 1,
                    scaleY: 1,
                    opacity: 0.95,
                  }
                : {
                    x: 16,
                    y: 0,
                    width: "calc(100% - 32px)",
                    height: "min(640px, calc(100dvh - 7.5rem))",
                    borderRadius: 34,
                    scaleX: 0.96,
                    scaleY: 1.03,
                    opacity: 0.9,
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
                    scaleX: 1,
                    scaleY: 1,
                    opacity: 0,
                  }
                : {
                    x: origin.x - origin.size / 2,
                    y: origin.y - origin.size / 2,
                    width: origin.size,
                    height: origin.size,
                    borderRadius: 999,
                    scaleX: 0.85,
                    scaleY: 1.12,
                    opacity: 0,
                  }
            }
            transition={{
              duration: GOO_DURATION_MS / 1000,
              ease: [0.22, 1, 0.36, 1],
              opacity: { duration: 0.24, delay: (GOO_DURATION_MS - 240) / 1000 },
            }}
            className="absolute block bg-[var(--ui-accent-soft)]"
          />
          <motion.span
            initial={
              open
                ? { opacity: 0.85, scaleX: 1, scaleY: 1, y: 0 }
                : { opacity: 0, scaleX: 0.92, scaleY: 0.96, y: 20 }
            }
            animate={
              open
                ? { opacity: 0, scaleX: 0.88, scaleY: 0.94, y: -16 }
                : { opacity: 0, scaleX: 1, scaleY: 1, y: 0 }
            }
            transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-x-0 top-0 h-[300px] rounded-[24px] bg-[var(--bg-surface)]"
          />
        </div>
      )}

      {/* TodayRightRail nunca se desmonta: en desktop se curva y cede; en mobile queda visible debajo del overlay */}
      <motion.div
        ref={railWrapperRef}
        aria-hidden={open && !isCompactViewport}
        onPointerDownCapture={() => {
          if (!open) setPinned(true);
        }}
        animate={
          open && !isCompactViewport
            ? reducedMotion
              ? { opacity: 0 }
              : {
                  opacity: 0,
                  scale: 0.9,
                  scaleX: 0.94,
                  y: -18,
                  rotateY: -14,
                  rotateX: 4,
                  filter: "blur(5px)",
                }
            : reducedMotion
              ? { opacity: 1 }
              : {
                  opacity: 1,
                  scale: 1,
                  scaleX: 1,
                  y: 0,
                  rotateY: 0,
                  rotateX: 0,
                  filter: "blur(0px)",
                }
        }
        transition={
          reducedMotion
            ? { duration: 0.2 }
            : {
                type: "spring",
                stiffness: 185,
                damping: 24,
                mass: 0.95,
                opacity: { duration: open ? 0.32 : 0.44, ease: [0.22, 1, 0.36, 1] },
                filter: { duration: open ? 0.28 : 0.42 },
              }
        }
        style={{ transformStyle: "preserve-3d", transformOrigin: "center top" }}
        className={open && !isCompactViewport ? "pointer-events-none select-none" : undefined}
      >
        <TodayRightRail
          tasks={tasks}
          onSelectTask={onSelectTask}
          onDirtyChange={setIsDirty}
        />
      </motion.div>

      {/* Desktop (xl+): celular superpuesto en la columna con liquid rise + curl + squeeze */}
      {!isCompactViewport && (
        <AnimatePresence>
          {open && queue.length > 0 && (
            <motion.div
              key="showcase-phone"
              initial={
                reducedMotion
                  ? { opacity: 0 }
                  : useGoo && origin
                    ? {
                        opacity: 0,
                        scale: 0.42,
                        scaleX: 0.84,
                        scaleY: 0.92,
                        rotateY: 18,
                        rotateX: -8,
                        y: Math.max(-80, Math.min(200, origin.y - 220)),
                        filter: "blur(6px)",
                      }
                    : {
                        opacity: 0,
                        scale: 0.88,
                        scaleX: 0.92,
                        rotateY: 14,
                        rotateX: -6,
                        y: 44,
                        filter: "blur(5px)",
                      }
              }
              animate={
                reducedMotion
                  ? { opacity: 1 }
                  : {
                      opacity: 1,
                      scale: 1,
                      scaleX: 1,
                      scaleY: 1,
                      rotateY: 0,
                      rotateX: 0,
                      y: 0,
                      filter: "blur(0px)",
                    }
              }
              exit={
                reducedMotion
                  ? { opacity: 0 }
                  : useGoo && origin
                    ? {
                        opacity: 0,
                        scale: 0.44,
                        scaleX: 0.86,
                        rotateY: -16,
                        rotateX: 6,
                        y: Math.max(-80, Math.min(200, origin.y - 220)),
                        filter: "blur(5px)",
                      }
                    : {
                        opacity: 0,
                        scale: 0.9,
                        rotateY: -12,
                        rotateX: 5,
                        y: 32,
                        filter: "blur(4px)",
                      }
              }
              transition={
                reducedMotion
                  ? { duration: 0.22 }
                  : {
                      type: "spring",
                      stiffness: 175,
                      damping: 22,
                      mass: 1.02,
                      opacity: { duration: 0.36, ease: [0.22, 1, 0.36, 1] },
                      filter: { duration: 0.34 },
                    }
              }
              style={{ transformStyle: "preserve-3d", transformOrigin: "center top" }}
              className="absolute inset-x-0 top-0 z-20 flex justify-center"
            >
              <div ref={phoneSlotRef} className="w-full">
                <PhoneFrame>
                  <StoryPlayer
                    items={queue}
                    allItems={items}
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
      )}

      {/* Mobile / Tablet (< xl): overlay centrado en viewport sin bajar al fondo */}
      {isCompactViewport &&
        typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && queue.length > 0 && (
              <motion.div
                key="showcase-phone-mobile-overlay"
                role="dialog"
                aria-modal="true"
                aria-label="Publicaciones recientes"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.24 }}
                className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
              >
                <button
                  type="button"
                  onClick={() => {
                    setPinned(true);
                    closeShowcase();
                  }}
                  title="Volver al mini-calendario"
                  className="pointer-events-auto fixed right-3 top-[max(0.85rem,env(safe-area-inset-top))] z-[75] inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/70 px-3 py-1.5 text-[11px] font-bold text-white shadow-lg backdrop-blur-md cursor-pointer transition hover:bg-black/85"
                >
                  <CalendarDays className="size-3.5" aria-hidden />
                  Calendario
                </button>
                <motion.div
                  ref={phoneSlotRef}
                  initial={
                    reducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, y: 28, scale: 0.92 }
                  }
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={
                    reducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, y: 24, scale: 0.94 }
                  }
                  transition={
                    reducedMotion
                      ? { duration: 0.18 }
                      : { type: "spring", stiffness: 220, damping: 24 }
                  }
                  className="w-full max-w-[330px]"
                >
                  <PhoneFrame className="h-[min(620px,calc(100dvh-3.5rem))] max-h-[calc(100dvh-3.5rem)]">
                    <StoryPlayer
                      items={queue}
                      allItems={items}
                      onClose={() => {
                        setPinned(true);
                        closeShowcase();
                      }}
                      reducedMotion={reducedMotion}
                    />
                  </PhoneFrame>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
      </div>
    </div>
  );
}
