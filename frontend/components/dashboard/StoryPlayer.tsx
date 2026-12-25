"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Bookmark,
  Clapperboard,
  Grid3X3,
  Heart,
  Home,
  MessageCircle,
  Pause,
  Play,
  Send,
  Wifi,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { CLIENT_PALETTES } from "@/lib/types";
import type { ShowcaseItem } from "@/lib/dashboard/showcaseMocks";

const STORY_DURATION_MS = 5000;
const POST_DURATION_MS = 6000;

type PhoneTab = "story" | "feed" | "grid";

interface StoryPlayerProps {
  /** Cola inicial (hasta 5 piezas) para la pasada automática. */
  items: ShowcaseItem[];
  /** Todas las piezas disponibles por cliente para navegar en feed, grilla e historias. */
  allItems?: ShowcaseItem[];
  onClose: () => void;
  reducedMotion?: boolean;
}

/**
 * Contador con dígitos rodantes estilo FlexCarousel.
 */
function RollingDigits({ value }: { value: number }) {
  const digits = String(value).padStart(2, "0").split("");
  return (
    <span className="inline-flex tabular-nums">
      {digits.map((digit, i) => (
        <span key={i} className="inline-block h-[1em] overflow-hidden leading-none">
          <span
            className="flex flex-col transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ transform: `translateY(${-Number(digit) * 10}%)` }}
          >
            {"0123456789".split("").map((n) => (
              <span key={n} className="h-[1em] leading-none">
                {n}
              </span>
            ))}
          </span>
        </span>
      ))}
    </span>
  );
}

/**
 * Drag-to-scroll con mouse en desktop sin interferir con el touch scroll nativo en mobile.
 */
function useDragScroll(axis: "x" | "y") {
  const stateRef = useRef({
    active: false,
    startPos: 0,
    startScroll: 0,
    moved: false,
  });

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    const el = e.currentTarget;
    stateRef.current = {
      active: true,
      startPos: axis === "x" ? e.clientX : e.clientY,
      startScroll: axis === "x" ? el.scrollLeft : el.scrollTop,
      moved: false,
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = stateRef.current;
    if (!s.active) return;
    const el = e.currentTarget;
    const current = axis === "x" ? e.clientX : e.clientY;
    const delta = current - s.startPos;
    if (Math.abs(delta) > 5) s.moved = true;
    if (axis === "x") el.scrollLeft = s.startScroll - delta;
    else el.scrollTop = s.startScroll - delta;
  };

  const end = () => {
    stateRef.current.active = false;
  };

  const wasDrag = () => {
    const moved = stateRef.current.moved;
    stateRef.current.moved = false;
    return moved;
  };

  return {
    wasDrag,
    onPointerDown,
    onPointerMove,
    onPointerUp: end,
    onPointerLeave: end,
    onPointerCancel: end,
  };
}

function StatusBar({ dark = false }: { dark?: boolean }) {
  const [timeStr, setTimeStr] = useState("19:45");

  useEffect(() => {
    const update = () => {
      const now = new Date();
      setTimeStr(
        `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`,
      );
    };
    update();
    const id = window.setInterval(update, 30_000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div
      className={`shrink-0 flex items-center justify-between px-4 pt-1.5 pb-1 text-[10px] font-bold tabular-nums select-none ${
        dark ? "text-white/90" : "text-[var(--text-primary)]"
      }`}
    >
      <span>{timeStr}</span>
      <div className="flex items-center gap-1.5 opacity-85" aria-hidden="true">
        <span className="flex items-end gap-[1.5px] h-2">
          <span className="w-[2px] h-1 rounded-xs bg-current" />
          <span className="w-[2px] h-1.5 rounded-xs bg-current" />
          <span className="w-[2px] h-2 rounded-xs bg-current" />
        </span>
        <Wifi className="size-2.5" />
        <span className="inline-flex items-center w-4 h-2 rounded-[2.5px] border border-current p-[1px]">
          <span className="w-full h-full rounded-[1px] bg-current" />
        </span>
      </div>
    </div>
  );
}

/**
 * UI móvil inspirada en app social de historias y feed (sin logos de Instagram):
 * - Historias full-bleed con squeeze + flex 3D estilo FlexCarousel y contador rodante.
 * - Feed vertical auténtico con bandeja de historias, barra de acciones, doble tap y "Ver más".
 * - Explorar / Grilla 3×3 por cliente.
 * - Barra de navegación inferior móvil.
 */
export function StoryPlayer({
  items,
  allItems,
  onClose,
  reducedMotion = false,
}: StoryPlayerProps) {
  const catalog = useMemo(
    () => (allItems && allItems.length > 0 ? allItems : items),
    [allItems, items],
  );

  const [mode, setMode] = useState<PhoneTab>("story");
  const [activeQueue, setActiveQueue] = useState<ShowcaseItem[]>(items);
  const [selectedClientFilter, setSelectedClientFilter] = useState<string>("all");
  const [index, setIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [manualPaused, setManualPaused] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);
  const [failedIds, setFailedIds] = useState<Record<string, true>>({});
  const [expandedCaptions, setExpandedCaptions] = useState<Record<string, boolean>>({});
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [heartBurstId, setHeartBurstId] = useState<string | null>(null);
  const [dragOffsetX, setDragOffsetX] = useState(0);

  const toggleCaption = (id: string) =>
    setExpandedCaptions((prev) => ({ ...prev, [id]: !prev[id] }));

  const toggleLike = (id: string, forceLike = false) => {
    setLikedIds((prev) => ({ ...prev, [id]: forceLike ? true : !prev[id] }));
    if (forceLike) {
      setHeartBurstId(id);
      window.setTimeout(() => setHeartBurstId((cur) => (cur === id ? null : cur)), 650);
    }
  };

  const elapsedRef = useRef(0);
  const lastFrameRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ id: string; at: number }>({ id: "", at: 0 });
  const swipeStartRef = useRef<{ x: number; y: number; active: boolean; moved: boolean }>({
    x: 0,
    y: 0,
    active: false,
    moved: false,
  });

  const trayDrag = useDragScroll("x");
  const feedDrag = useDragScroll("y");
  const gridDrag = useDragScroll("y");

  // Clientes únicos para la bandeja de historias
  const clients = useMemo(() => {
    const map = new Map<
      string,
      {
        clientId: string;
        clientName: string;
        clientInitials: string;
        palette: ShowcaseItem["palette"];
        hasStory: boolean;
        items: ShowcaseItem[];
      }
    >();
    for (const item of catalog) {
      if (failedIds[item.id]) continue;
      let group = map.get(item.clientId);
      if (!group) {
        group = {
          clientId: item.clientId,
          clientName: item.clientName,
          clientInitials: item.clientInitials,
          palette: item.palette,
          hasStory: false,
          items: [],
        };
        map.set(item.clientId, group);
      }
      if (item.kind === "story") group.hasStory = true;
      group.items.push(item);
    }
    return Array.from(map.values());
  }, [catalog, failedIds]);

  const activeItems = useMemo(
    () => activeQueue.filter((item) => !failedIds[item.id]),
    [activeQueue, failedIds],
  );
  const safeIndex = activeItems.length > 0 ? Math.min(index, activeItems.length - 1) : 0;
  const current = activeItems[safeIndex] ?? null;
  const durationMs = current?.kind === "post" ? POST_DURATION_MS : STORY_DURATION_MS;
  const paused = mode !== "story" || hovered || manualPaused || tabHidden || dragOffsetX !== 0;

  // Precargar imágenes
  useEffect(() => {
    const preloaded: HTMLImageElement[] = [];
    for (const item of catalog.slice(0, 12)) {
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
  }, [catalog]);

  // Pausar si la pestaña no está visible
  useEffect(() => {
    const onVisibility = () => setTabHidden(document.hidden);
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const resetTimer = useCallback(() => {
    elapsedRef.current = 0;
    lastFrameRef.current = null;
    setProgress(0);
  }, []);

  const openClientStory = useCallback(
    (clientId: string, startItemId?: string) => {
      const list = catalog.filter((it) => it.clientId === clientId && !failedIds[it.id]);
      if (list.length === 0) return;
      const startIdx = startItemId
        ? Math.max(0, list.findIndex((it) => it.id === startItemId))
        : 0;
      setActiveQueue(list);
      setIndex(startIdx);
      setMode("story");
      setManualPaused(false);
      resetTimer();
    },
    [catalog, failedIds, resetTimer],
  );

  const goNext = useCallback(() => {
    resetTimer();
    setIndex((prev) => {
      if (activeItems.length <= 1) {
        setMode("feed");
        return 0;
      }
      if (prev + 1 >= activeItems.length) {
        if (clients.length > 1) {
          const curClientIdx = clients.findIndex((c) => c.clientId === current?.clientId);
          const nextClient = clients[(curClientIdx + 1) % clients.length];
          if (nextClient && nextClient.clientId !== current?.clientId) {
            setActiveQueue(nextClient.items);
            return 0;
          }
        }
        setMode("feed");
        return 0;
      }
      return prev + 1;
    });
  }, [activeItems.length, clients, current?.clientId, resetTimer]);

  const goPrev = useCallback(() => {
    resetTimer();
    setIndex((prev) => {
      if (prev > 0) return prev - 1;
      if (clients.length > 1) {
        const curClientIdx = clients.findIndex((c) => c.clientId === current?.clientId);
        const prevClient = clients[(curClientIdx - 1 + clients.length) % clients.length];
        if (prevClient && prevClient.clientId !== current?.clientId) {
          setActiveQueue(prevClient.items);
          return Math.max(0, prevClient.items.length - 1);
        }
      }
      return 0;
    });
  }, [clients, current?.clientId, resetTimer]);

  const handleMediaError = useCallback(
    (failedId: string) => {
      resetTimer();
      setFailedIds((prev) => {
        const next = { ...prev, [failedId]: true as const };
        const remaining = catalog.filter((it) => !next[it.id]);
        if (remaining.length === 0) {
          window.setTimeout(() => onClose(), 0);
        }
        return next;
      });
    },
    [catalog, onClose, resetTimer],
  );

  // Reiniciar progreso al cambiar de pieza
  useEffect(() => {
    elapsedRef.current = 0;
    lastFrameRef.current = null;
    const t = window.setTimeout(() => setProgress(0), 0);
    return () => window.clearTimeout(t);
  }, [current?.id]);

  // Loop de progreso
  useEffect(() => {
    if (!current || paused) {
      lastFrameRef.current = null;
      return;
    }

    const tick = (now: number) => {
      if (lastFrameRef.current === null) lastFrameRef.current = now;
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

  // Drag/swipe horizontal con liquid squeeze + flex 3D estilo FlexCarousel
  const onStoryPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, a")) return;
    swipeStartRef.current = { x: e.clientX, y: e.clientY, active: true, moved: false };
    setDragOffsetX(0);
  };

  const onStoryPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = swipeStartRef.current;
    if (!s.active) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
      s.moved = true;
      setDragOffsetX(Math.max(-150, Math.min(150, dx)));
    }
  };

  const onStoryPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = swipeStartRef.current;
    if (!s.active) return;
    s.active = false;
    const dx = e.clientX - s.x;
    setDragOffsetX(0);

    if (s.moved) {
      if (dx < -46) goNext();
      else if (dx > 46) goPrev();
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
    if (relX < 0.34) goPrev();
    else goNext();
  };

  const feedItems = useMemo(() => {
    const valid = catalog.filter((it) => !failedIds[it.id]);
    if (selectedClientFilter === "all") return valid;
    return valid.filter((it) => it.clientId === selectedClientFilter);
  }, [catalog, failedIds, selectedClientFilter]);

  // Bandeja horizontal de historias por cliente
  const renderStoriesTray = (variant: "dark" | "surface") => (
    <div
      onPointerDown={trayDrag.onPointerDown}
      onPointerMove={trayDrag.onPointerMove}
      onPointerUp={trayDrag.onPointerUp}
      onPointerLeave={trayDrag.onPointerLeave}
      onPointerCancel={trayDrag.onPointerCancel}
      className={`flex items-center gap-2.5 overflow-x-auto px-3 py-2 select-none cursor-grab active:cursor-grabbing [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
        variant === "dark" ? "" : "border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]"
      }`}
    >
      {clients.map((c) => {
        const pal = CLIENT_PALETTES[c.palette] ?? CLIENT_PALETTES.rose;
        const isCurrent = mode === "story" && current?.clientId === c.clientId;
        return (
          <button
            key={c.clientId}
            type="button"
            onClick={() => {
              if (trayDrag.wasDrag()) return;
              openClientStory(c.clientId);
            }}
            className="flex flex-col items-center gap-1 shrink-0 w-[54px] cursor-pointer focus:outline-none group"
          >
            <span
              className={`p-[2px] rounded-full transition-transform duration-200 group-hover:scale-105 ${
                isCurrent
                  ? "bg-gradient-to-tr from-[#f59e0b] via-[#ec4899] to-[#8b5cf6]"
                  : c.hasStory
                    ? "bg-gradient-to-tr from-[#f59e0b] via-[#e11d48] to-[#7c3aed] opacity-85"
                    : variant === "dark"
                      ? "bg-white/35"
                      : "bg-[var(--border-strong)]"
              }`}
            >
              <span
                className={`keep-light size-11 rounded-full flex items-center justify-center text-[11px] font-extrabold text-[#141413] border-2 ${
                  variant === "dark" ? "border-[#141210]" : "border-[var(--bg-surface)]"
                }`}
                style={{ backgroundColor: pal.bg }}
              >
                {c.clientInitials}
              </span>
            </span>
            <span
              className={`text-[9px] font-semibold truncate w-full text-center leading-tight ${
                variant === "dark" ? "text-white/90" : "text-[var(--text-secondary)]"
              }`}
            >
              {c.clientName}
            </span>
          </button>
        );
      })}
    </div>
  );

  // Barra inferior estilo app móvil
  const renderBottomNav = () => (
    <nav
      aria-label="Navegación del celular"
      className="shrink-0 grid grid-cols-4 items-center border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-xs py-1.5 px-2"
    >
      <button
        type="button"
        onClick={() => {
          setSelectedClientFilter("all");
          setMode("feed");
        }}
        className={`flex flex-col items-center gap-0.5 py-0.5 cursor-pointer transition-colors ${
          mode === "feed" ? "text-[var(--text-primary)]" : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        }`}
      >
        <Home className="size-4" strokeWidth={mode === "feed" ? 2.4 : 1.8} />
        <span className="text-[8.5px] font-bold">Feed</span>
      </button>
      <button
        type="button"
        onClick={() => setMode("story")}
        className={`flex flex-col items-center gap-0.5 py-0.5 cursor-pointer transition-colors ${
          mode === "story" ? "text-[var(--text-primary)]" : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        }`}
      >
        <Clapperboard className="size-4" strokeWidth={mode === "story" ? 2.4 : 1.8} />
        <span className="text-[8.5px] font-bold">Historias</span>
      </button>
      <button
        type="button"
        onClick={() => setMode("grid")}
        className={`flex flex-col items-center gap-0.5 py-0.5 cursor-pointer transition-colors ${
          mode === "grid" ? "text-[var(--text-primary)]" : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        }`}
      >
        <Grid3X3 className="size-4" strokeWidth={mode === "grid" ? 2.4 : 1.8} />
        <span className="text-[8.5px] font-bold">Grilla</span>
      </button>
      <button
        type="button"
        onClick={onClose}
        aria-label="Volver al calendario"
        className="flex flex-col items-center gap-0.5 py-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
      >
        <X className="size-4" strokeWidth={2} />
        <span className="text-[8.5px] font-bold">Cerrar</span>
      </button>
    </nav>
  );

  // MODO GRILLA 3x3 (Explorar / Clientes)
  if (mode === "grid") {
    return (
      <div className="relative h-full w-full flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] select-none">
        <StatusBar />
        <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <span className="font-editorial text-[13px] font-bold tracking-tight">
            Explorar clientes
          </span>
          <span className="rounded-full bg-[var(--bg-muted)] px-2 py-0.5 text-[9px] font-bold text-[var(--text-secondary)] tabular-nums">
            {feedItems.length} piezas
          </span>
        </div>

        {/* Filtro horizontal de clientes */}
        <div className="shrink-0 flex items-center gap-1.5 overflow-x-auto px-3 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={() => setSelectedClientFilter("all")}
            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[9.5px] font-bold cursor-pointer transition-colors ${
              selectedClientFilter === "all"
                ? "bg-[var(--text-primary)] text-[var(--bg-surface)]"
                : "bg-[var(--bg-muted)] text-[var(--text-secondary)]"
            }`}
          >
            Todos
          </button>
          {clients.map((c) => (
            <button
              key={c.clientId}
              type="button"
              onClick={() => setSelectedClientFilter(c.clientId)}
              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[9.5px] font-bold cursor-pointer transition-colors ${
                selectedClientFilter === c.clientId
                  ? "bg-[var(--text-primary)] text-[var(--bg-surface)]"
                  : "bg-[var(--bg-muted)] text-[var(--text-secondary)]"
              }`}
            >
              {c.clientName}
            </button>
          ))}
        </div>

        {/* Grilla 3x3 con drag desktop + touch */}
        <div
          onPointerDown={gridDrag.onPointerDown}
          onPointerMove={gridDrag.onPointerMove}
          onPointerUp={gridDrag.onPointerUp}
          onPointerLeave={gridDrag.onPointerLeave}
          onPointerCancel={gridDrag.onPointerCancel}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-[2px] cursor-grab active:cursor-grabbing [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <div className="grid grid-cols-3 gap-[2px]">
            {feedItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (gridDrag.wasDrag()) return;
                  openClientStory(item.clientId, item.id);
                }}
                className="relative aspect-square overflow-hidden bg-[#181614] cursor-pointer group"
              >
                {item.mediaType === "video" ? (
                  <video
                    src={item.mediaUrl}
                    muted
                    playsInline
                    onError={() => handleMediaError(item.id)}
                    className="h-full w-full object-cover pointer-events-none"
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.mediaUrl}
                    alt={item.clientName}
                    onError={() => handleMediaError(item.id)}
                    draggable={false}
                    className="h-full w-full object-cover pointer-events-none transition-transform duration-300 group-hover:scale-105"
                  />
                )}
                <span className="absolute bottom-1 left-1 rounded bg-black/55 px-1 py-0.5 text-[8px] font-bold text-white truncate max-w-[90%]">
                  {item.clientInitials}
                </span>
              </button>
            ))}
          </div>
        </div>

        {renderBottomNav()}
      </div>
    );
  }

  // MODO FEED (estilo feed móvil social, drag desktop + touch mobile)
  if (mode === "feed") {
    return (
      <div className="relative h-full w-full flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] select-none">
        <StatusBar />
        {/* App bar */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-editorial text-[14px] font-bold tracking-tight truncate">
              Hoy en redes
            </span>
            <span className="rounded-full bg-[var(--bg-muted)] px-1.5 py-0.5 text-[9px] font-bold text-[var(--text-secondary)] tabular-nums">
              {feedItems.length}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="size-6 rounded-full hover:bg-[var(--bg-muted)] flex items-center justify-center cursor-pointer"
          >
            <X className="size-3.5" />
          </button>
        </div>

        {/* Bandeja de historias */}
        <div className="shrink-0">{renderStoriesTray("surface")}</div>

        {/* Feed vertical scrolleable por drag desktop + touch mobile */}
        <div
          onPointerDown={feedDrag.onPointerDown}
          onPointerMove={feedDrag.onPointerMove}
          onPointerUp={feedDrag.onPointerUp}
          onPointerLeave={feedDrag.onPointerLeave}
          onPointerCancel={feedDrag.onPointerCancel}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain pb-8 divide-y divide-[var(--border-subtle)] cursor-grab active:cursor-grabbing [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {feedItems.map((item) => {
            const pal = CLIENT_PALETTES[item.palette] ?? CLIENT_PALETTES.rose;
            const isLiked = Boolean(likedIds[item.id]);
            const displayedLikes =
              item.likeCount !== undefined ? item.likeCount + (isLiked ? 1 : 0) : isLiked ? 1 : undefined;

            return (
              <article key={item.id} className="bg-[var(--bg-surface)]">
                {/* Post header */}
                <div className="flex items-center justify-between gap-2 px-3 py-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (feedDrag.wasDrag()) return;
                      openClientStory(item.clientId, item.id);
                    }}
                    className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
                  >
                    <span className="p-[1.5px] rounded-full bg-gradient-to-tr from-[#f59e0b] via-[#ec4899] to-[#8b5cf6] shrink-0">
                      <span
                        className="keep-light size-7 rounded-full flex items-center justify-center text-[10px] font-extrabold text-[#141413] border border-[var(--bg-surface)]"
                        style={{ backgroundColor: pal.bg }}
                      >
                        {item.clientInitials}
                      </span>
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold truncate leading-tight">
                        {item.clientName}
                      </p>
                      <p className="text-[9px] text-[var(--text-muted)] truncate leading-tight">
                        {item.publishedLabel}
                      </p>
                    </div>
                  </button>
                  <span className="rounded-full bg-[var(--bg-muted)] px-2 py-0.5 text-[8.5px] font-bold text-[var(--text-secondary)] shrink-0">
                    {item.kind === "story" ? "Historia" : "Post"}
                  </span>
                </div>

                {/* Media con soporte doble tap para corazón */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    if (feedDrag.wasDrag()) return;
                    const now = Date.now();
                    if (lastTapRef.current.id === item.id && now - lastTapRef.current.at < 300) {
                      toggleLike(item.id, true);
                      lastTapRef.current = { id: "", at: 0 };
                    } else {
                      lastTapRef.current = { id: item.id, at: now };
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openClientStory(item.clientId, item.id);
                    }
                  }}
                  className="relative block w-full aspect-[4/5] overflow-hidden bg-[#181614] cursor-pointer"
                >
                  {item.mediaType === "video" ? (
                    <video
                      src={item.mediaUrl}
                      muted
                      playsInline
                      loop
                      onError={() => handleMediaError(item.id)}
                      className="h-full w-full object-cover pointer-events-none"
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.mediaUrl}
                      alt={`${item.clientName} — ${item.caption ?? item.publishedLabel}`}
                      onError={() => handleMediaError(item.id)}
                      draggable={false}
                      className="h-full w-full object-cover pointer-events-none"
                    />
                  )}

                  <AnimatePresence>
                    {heartBurstId === item.id && (
                      <motion.span
                        initial={{ opacity: 0, scale: 0.4 }}
                        animate={{ opacity: 1, scale: 1.15 }}
                        exit={{ opacity: 0, scale: 1.35 }}
                        transition={{ duration: 0.28 }}
                        className="pointer-events-none absolute inset-0 flex items-center justify-center"
                      >
                        <Heart className="size-16 fill-white text-white drop-shadow-lg" />
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>

                {/* Barra de acciones estilo IG mobile */}
                <div className="flex items-center justify-between gap-2 px-3 pt-2 pb-1">
                  <div className="flex items-center gap-3 text-[var(--text-primary)]">
                    <button
                      type="button"
                      onClick={() => toggleLike(item.id)}
                      aria-label="Me gusta"
                      className="inline-flex items-center gap-1 cursor-pointer active:scale-90 transition-transform"
                    >
                      <Heart
                        className={`size-4 ${isLiked ? "fill-rose-500 text-rose-500" : ""}`}
                      />
                      {displayedLikes !== undefined && (
                        <span className="text-[10px] font-bold tabular-nums">
                          {displayedLikes.toLocaleString("es-AR")}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => openClientStory(item.clientId, item.id)}
                      aria-label="Ver publicación"
                      className="inline-flex items-center gap-1 cursor-pointer"
                    >
                      <MessageCircle className="size-4" />
                      {item.commentsCount !== undefined && (
                        <span className="text-[10px] font-bold tabular-nums">
                          {item.commentsCount.toLocaleString("es-AR")}
                        </span>
                      )}
                    </button>
                    <Link
                      href={item.href}
                      aria-label={`Abrir ficha de ${item.clientName}`}
                      className="inline-flex items-center gap-1 hover:opacity-75"
                    >
                      <Send className="size-3.5" />
                      {item.sharesCount !== undefined && (
                        <span className="text-[10px] font-bold tabular-nums">
                          {item.sharesCount.toLocaleString("es-AR")}
                        </span>
                      )}
                    </Link>
                  </div>

                  <Link
                    href={item.href}
                    className="inline-flex items-center gap-1 text-[10px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <Bookmark className="size-3.5" />
                    <span>Ficha</span>
                    <ArrowUpRight className="size-2.5" />
                  </Link>
                </div>

                {/* Descripción con "más" / "menos" */}
                {item.caption &&
                  (() => {
                    const isExpanded = Boolean(expandedCaptions[item.id]);
                    const isLong = item.caption.length > 82;
                    return (
                      <div className="px-3 pb-2.5 pt-0.5 text-[10.5px] leading-snug text-[var(--text-secondary)]">
                        <p className={isExpanded ? "whitespace-pre-wrap" : "line-clamp-2"}>
                          <span className="font-bold text-[var(--text-primary)] mr-1.5">
                            {item.clientName}
                          </span>
                          {item.caption}
                        </p>
                        {isLong && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleCaption(item.id);
                            }}
                            className="mt-0.5 text-[10px] font-bold text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            {isExpanded ? "ver menos" : "más"}
                          </button>
                        )}
                      </div>
                    );
                  })()}
              </article>
            );
          })}
        </div>

        {renderBottomNav()}
      </div>
    );
  }

  // MODO HISTORIA (full-bleed con flex 3D + squeeze estilo FlexCarousel y dígitos rodantes)
  if (!current) return null;
  const palette = CLIENT_PALETTES[current.palette] ?? CLIENT_PALETTES.rose;
  const dragRatio = Math.min(1, Math.abs(dragOffsetX) / 140);
  const liquidScale = reducedMotion ? 1 : 1 - dragRatio * 0.08;
  const liquidRotateY = reducedMotion ? 0 : (dragOffsetX / 140) * 11;

  return (
    <div
      className="relative h-full w-full flex flex-col select-none bg-[#141210] overflow-hidden"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Barras de progreso superiores */}
      <div className="absolute top-0 inset-x-0 z-30 px-2.5 pt-2 flex items-center gap-1">
        {activeItems.map((item, i) => {
          const fill = i < safeIndex ? 1 : i === safeIndex ? progress : 0;
          return (
            <div key={item.id} className="h-[2.5px] flex-1 rounded-full bg-white/30 overflow-hidden">
              <div className="h-full bg-white rounded-full" style={{ width: `${fill * 100}%` }} />
            </div>
          );
        })}
      </div>

      {/* Header */}
      <div className="absolute top-4 inset-x-0 z-30 px-2.5 pt-0.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="p-[1.5px] rounded-full bg-gradient-to-tr from-[#f59e0b] via-[#ec4899] to-[#8b5cf6] shrink-0">
            <span
              className="keep-light size-7 rounded-full flex items-center justify-center text-[10px] font-extrabold text-[#141413] border border-[#141210]"
              style={{ backgroundColor: palette.bg }}
            >
              {current.clientInitials}
            </span>
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-white truncate drop-shadow-sm">
              {current.clientName}
            </p>
            <p className="text-[9px] font-medium text-white/85 truncate drop-shadow-sm">
              {current.publishedLabel} · {current.kind === "story" ? "Historia" : "Post"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setManualPaused((p) => !p)}
            aria-label={manualPaused ? "Reanudar" : "Pausar"}
            className="size-6 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center cursor-pointer backdrop-blur-xs"
          >
            {manualPaused ? <Play className="size-3" /> : <Pause className="size-3" />}
          </button>
          <button
            type="button"
            onClick={() => setMode("feed")}
            aria-label="Ir al feed"
            title="Ir al feed"
            className="size-6 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center cursor-pointer backdrop-blur-xs"
          >
            <Home className="size-3" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar vista de publicaciones"
            className="size-6 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center cursor-pointer backdrop-blur-xs"
          >
            <X className="size-3" />
          </button>
        </div>
      </div>

      {/* Gradiente superior */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 inset-x-0 h-20 z-20 bg-gradient-to-b from-black/65 to-transparent"
      />

      {/* Área media con flex 3D + squeeze estilo FlexCarousel */}
      <div
        onPointerDown={onStoryPointerDown}
        onPointerMove={onStoryPointerMove}
        onPointerUp={onStoryPointerUp}
        onPointerCancel={() => {
          swipeStartRef.current.active = false;
          setDragOffsetX(0);
        }}
        className="relative flex-1 min-h-0 w-full overflow-hidden cursor-grab active:cursor-grabbing touch-pan-y [perspective:900px]"
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={current.id}
            initial={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.94, rotateY: 8 }
            }
            animate={{
              opacity: 1,
              scale: liquidScale,
              rotateY: liquidRotateY,
              x: dragOffsetX,
            }}
            exit={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.95, rotateY: -8 }
            }
            transition={{
              duration: dragOffsetX ? 0 : reducedMotion ? 0.16 : 0.34,
              ease: [0.22, 1, 0.36, 1],
            }}
            style={{ transformStyle: "preserve-3d" }}
            className="absolute inset-0 overflow-hidden"
          >
            {current.mediaType === "video" ? (
              <video
                src={current.mediaUrl}
                muted
                playsInline
                autoPlay
                onError={() => handleMediaError(current.id)}
                className="h-full w-full object-cover pointer-events-none"
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={current.mediaUrl}
                alt={`${current.clientName} — ${current.caption ?? current.publishedLabel}`}
                onError={() => handleMediaError(current.id)}
                draggable={false}
                className="h-full w-full object-cover pointer-events-none"
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Footer: métricas + descripción + dígitos rodantes + Abrir ficha + bandeja */}
      <div className="absolute bottom-0 inset-x-0 z-30 pt-10 bg-gradient-to-t from-black/90 via-black/60 to-transparent">
        <div className="px-3 pb-1.5 space-y-1.5">
          {(current.likeCount !== undefined ||
            current.commentsCount !== undefined ||
            current.sharesCount !== undefined) && (
            <div className="flex items-center gap-3 text-[10px] font-bold text-white/90 tabular-nums">
              {current.likeCount !== undefined && (
                <span className="inline-flex items-center gap-1">
                  <Heart className="size-3" />
                  {current.likeCount.toLocaleString("es-AR")}
                </span>
              )}
              {current.commentsCount !== undefined && (
                <span className="inline-flex items-center gap-1">
                  <MessageCircle className="size-3" />
                  {current.commentsCount.toLocaleString("es-AR")}
                </span>
              )}
              {current.sharesCount !== undefined && (
                <span className="inline-flex items-center gap-1">
                  <Send className="size-3" />
                  {current.sharesCount.toLocaleString("es-AR")}
                </span>
              )}
            </div>
          )}

          {current.caption &&
            (() => {
              const isExpanded = Boolean(expandedCaptions[current.id]);
              const isLong = current.caption.length > 82;
              return (
                <div className="text-[10.5px] leading-snug text-white/95">
                  <p
                    className={
                      isExpanded
                        ? "max-h-28 overflow-y-auto whitespace-pre-wrap pr-1"
                        : "line-clamp-2"
                    }
                  >
                    {current.caption}
                  </p>
                  {isLong && (
                    <button
                      type="button"
                      onClick={() => toggleCaption(current.id)}
                      className="mt-0.5 text-[10px] font-bold text-white/80 hover:text-white cursor-pointer"
                    >
                      {isExpanded ? "ver menos" : "más"}
                    </button>
                  )}
                </div>
              );
            })()}

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-white/75">
              <RollingDigits value={safeIndex + 1} />
              <span className="opacity-60">/</span>
              <span className="tabular-nums">{String(activeItems.length).padStart(2, "0")}</span>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMode("feed")}
                className="rounded-full bg-white/20 hover:bg-white/30 text-white px-2.5 py-1 text-[10px] font-semibold cursor-pointer backdrop-blur-xs"
              >
                Feed
              </button>
              <button
                type="button"
                onClick={() => setMode("grid")}
                className="rounded-full bg-white/20 hover:bg-white/30 text-white px-2 py-1 text-[10px] font-semibold cursor-pointer backdrop-blur-xs"
              >
                Grilla
              </button>
              <Link
                href={current.href}
                className="inline-flex items-center gap-1 rounded-full bg-white text-[#141413] hover:bg-white/90 px-2.5 py-1 text-[10px] font-bold transition-colors"
              >
                <span>Ficha</span>
                <ArrowUpRight className="size-2.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* Bandeja rápida de clientes con drag/touch */}
        {clients.length > 1 && renderStoriesTray("dark")}
      </div>
    </div>
  );
}
