"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Bookmark,
  ChevronDown,
  ChevronUp,
  CircleDot,
  Clapperboard,
  Film,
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

type PhoneTab = "story" | "feed" | "reels" | "grid";

interface StoryPlayerProps {
  /** Cola inicial (hasta 5 piezas) para la pasada automática. */
  items: ShowcaseItem[];
  /** Todas las piezas disponibles por cliente para navegar en feed, grilla, reels e historias. */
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
 * UI móvil estilo Instagram (sin logos de Instagram), con separación real entre:
 * - Historias (`kind === "story"`): reproductor full-bleed con barras de progreso.
 * - Feed (`kind === "post" | "reel"`): bandeja de historias arriba + posts/reels abajo.
 * - Reels (`kind === "reel"`): reproductor vertical full-bleed dedicado a reels.
 * - Grilla 3×3 (`kind === "post" | "reel"`): explorar por cliente con badge de Reel.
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

  const initialStories = useMemo(() => {
    const fromQueue = items.filter((it) => it.kind === "story");
    if (fromQueue.length > 0) return fromQueue;
    return catalog.filter((it) => it.kind === "story");
  }, [catalog, items]);

  // Arranca en Historias SOLO si hay historias reales; si solo hay posts/reels arranca en Feed
  const [mode, setMode] = useState<PhoneTab>(() =>
    initialStories.length > 0 ? "story" : "feed",
  );
  const [storyQueue, setStoryQueue] = useState<ShowcaseItem[]>(initialStories);
  const [selectedClientFilter, setSelectedClientFilter] = useState<string>("all");
  const [index, setIndex] = useState(0);
  const [reelIndex, setReelIndex] = useState(0);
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

  // Separación estricta por tipo de contenido
  const allValidStories = useMemo(
    () => catalog.filter((it) => it.kind === "story" && !failedIds[it.id]),
    [catalog, failedIds],
  );

  const allValidReels = useMemo(
    () => catalog.filter((it) => it.kind === "reel" && !failedIds[it.id]),
    [catalog, failedIds],
  );

  const feedItems = useMemo(() => {
    const nonStories = catalog.filter(
      (it) => (it.kind === "post" || it.kind === "reel") && !failedIds[it.id],
    );
    if (selectedClientFilter === "all") return nonStories;
    return nonStories.filter((it) => it.clientId === selectedClientFilter);
  }, [catalog, failedIds, selectedClientFilter]);

  // Clientes únicos con separación de sus historias vs publicaciones
  const clients = useMemo(() => {
    const map = new Map<
      string,
      {
        clientId: string;
        clientName: string;
        clientInitials: string;
        palette: ShowcaseItem["palette"];
        stories: ShowcaseItem[];
        postsAndReels: ShowcaseItem[];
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
          stories: [],
          postsAndReels: [],
        };
        map.set(item.clientId, group);
      }
      if (item.kind === "story") group.stories.push(item);
      else group.postsAndReels.push(item);
    }
    return Array.from(map.values()).sort(
      (a, b) => Number(b.stories.length > 0) - Number(a.stories.length > 0),
    );
  }, [catalog, failedIds]);

  const storyClients = useMemo(() => clients.filter((c) => c.stories.length > 0), [clients]);

  const activeStories = useMemo(() => {
    const filtered = storyQueue.filter((item) => item.kind === "story" && !failedIds[item.id]);
    return filtered.length > 0 ? filtered : allValidStories;
  }, [storyQueue, failedIds, allValidStories]);

  const safeIndex = activeStories.length > 0 ? Math.min(index, activeStories.length - 1) : 0;
  const currentStory = activeStories[safeIndex] ?? null;

  const safeReelIndex = allValidReels.length > 0 ? Math.min(reelIndex, allValidReels.length - 1) : 0;
  const currentReel = allValidReels[safeReelIndex] ?? null;

  const paused =
    mode !== "story" || !currentStory || hovered || manualPaused || tabHidden || dragOffsetX !== 0;

  // Precargar imágenes
  useEffect(() => {
    const preloaded: HTMLImageElement[] = [];
    for (const item of catalog.slice(0, 12)) {
      const src = item.mediaType === "image" ? item.mediaUrl : item.posterUrl;
      if (!src) continue;
      const img = new Image();
      img.src = src;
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
      const list = catalog.filter(
        (it) => it.clientId === clientId && it.kind === "story" && !failedIds[it.id],
      );
      if (list.length === 0) {
        // Si el cliente no tiene historias activas, filtra su Feed sin mezclar posts como historias
        setSelectedClientFilter(clientId);
        setMode("feed");
        return;
      }
      const startIdx = startItemId
        ? Math.max(
            0,
            list.findIndex((it) => it.id === startItemId),
          )
        : 0;
      setStoryQueue(list);
      setIndex(startIdx);
      setMode("story");
      setManualPaused(false);
      resetTimer();
    },
    [catalog, failedIds, resetTimer],
  );

  const openReelById = useCallback(
    (reelId: string) => {
      const idx = allValidReels.findIndex((r) => r.id === reelId);
      setReelIndex(idx >= 0 ? idx : 0);
      setMode("reels");
    },
    [allValidReels],
  );

  const goNextStory = useCallback(() => {
    resetTimer();
    setIndex((prev) => {
      if (activeStories.length <= 1) {
        setMode("feed");
        return 0;
      }
      if (prev + 1 >= activeStories.length) {
        if (storyClients.length > 1) {
          const curClientIdx = storyClients.findIndex((c) => c.clientId === currentStory?.clientId);
          const nextClient = storyClients[(curClientIdx + 1) % storyClients.length];
          if (nextClient && nextClient.clientId !== currentStory?.clientId) {
            setStoryQueue(nextClient.stories);
            return 0;
          }
        }
        setMode("feed");
        return 0;
      }
      return prev + 1;
    });
  }, [activeStories.length, storyClients, currentStory?.clientId, resetTimer]);

  const goPrevStory = useCallback(() => {
    resetTimer();
    setIndex((prev) => {
      if (prev > 0) return prev - 1;
      if (storyClients.length > 1) {
        const curClientIdx = storyClients.findIndex((c) => c.clientId === currentStory?.clientId);
        const prevClient =
          storyClients[(curClientIdx - 1 + storyClients.length) % storyClients.length];
        if (prevClient && prevClient.clientId !== currentStory?.clientId) {
          setStoryQueue(prevClient.stories);
          return Math.max(0, prevClient.stories.length - 1);
        }
      }
      return 0;
    });
  }, [storyClients, currentStory?.clientId, resetTimer]);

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

  // Reiniciar progreso al cambiar de historia
  useEffect(() => {
    elapsedRef.current = 0;
    lastFrameRef.current = null;
    const t = window.setTimeout(() => setProgress(0), 0);
    return () => window.clearTimeout(t);
  }, [currentStory?.id]);

  // Loop de progreso de Historias
  useEffect(() => {
    if (!currentStory || paused) {
      lastFrameRef.current = null;
      return;
    }

    const tick = (now: number) => {
      if (lastFrameRef.current === null) lastFrameRef.current = now;
      const delta = now - lastFrameRef.current;
      lastFrameRef.current = now;
      elapsedRef.current += delta;

      const pct = Math.min(1, elapsedRef.current / STORY_DURATION_MS);
      setProgress(pct);

      if (pct >= 1) {
        goNextStory();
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
  }, [currentStory, goNextStory, paused]);

  // Drag/swipe horizontal en Historias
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
      if (dx < -46) goNextStory();
      else if (dx > 46) goPrevStory();
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
    if (relX < 0.34) goPrevStory();
    else goNextStory();
  };

  // Bandeja horizontal de historias: aro degradado solo en clientes con historias activas
  const renderStoriesTray = (variant: "dark" | "surface") => {
    const trayClients = variant === "dark" ? storyClients : clients;
    if (trayClients.length === 0) return null;
    return (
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
        {trayClients.map((c) => {
          const pal = CLIENT_PALETTES[c.palette] ?? CLIENT_PALETTES.rose;
          const hasStory = c.stories.length > 0;
          const isCurrent = mode === "story" && currentStory?.clientId === c.clientId;
          const isFiltered = mode === "feed" && selectedClientFilter === c.clientId;
          return (
            <button
              key={c.clientId}
              type="button"
              onClick={() => {
                if (trayDrag.wasDrag()) return;
                if (hasStory) {
                  openClientStory(c.clientId);
                } else {
                  setSelectedClientFilter((cur) => (cur === c.clientId ? "all" : c.clientId));
                  setMode("feed");
                }
              }}
              title={
                hasStory
                  ? `Ver historias de ${c.clientName}`
                  : `Filtrar feed de ${c.clientName} (sin historias activas)`
              }
              className="flex flex-col items-center gap-1 shrink-0 w-[54px] cursor-pointer focus:outline-none group"
            >
              <span
                className={`p-[2px] rounded-full transition-transform duration-200 group-hover:scale-105 ${
                  isCurrent
                    ? "bg-gradient-to-tr from-[#f59e0b] via-[#ec4899] to-[#8b5cf6]"
                    : hasStory
                      ? "bg-gradient-to-tr from-[#f59e0b] via-[#e11d48] to-[#7c3aed] opacity-90"
                      : isFiltered
                        ? "bg-[var(--text-primary)]"
                        : variant === "dark"
                          ? "bg-white/25"
                          : "bg-[var(--border-strong)] opacity-60"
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
  };

  // Barra inferior estilo app móvil: Feed · Historias · Reels · Grilla
  const renderBottomNav = (dark = false) => (
    <nav
      aria-label="Navegación del celular"
      className={`shrink-0 grid grid-cols-4 items-center border-t py-1.5 px-2 ${
        dark
          ? "border-white/12 bg-black/85 text-white backdrop-blur-xs"
          : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 text-[var(--text-primary)] backdrop-blur-xs"
      }`}
    >
      <button
        type="button"
        onClick={() => {
          setSelectedClientFilter("all");
          setMode("feed");
        }}
        className={`flex flex-col items-center gap-0.5 py-0.5 cursor-pointer transition-colors ${
          mode === "feed"
            ? dark
              ? "text-white"
              : "text-[var(--text-primary)]"
            : dark
              ? "text-white/55 hover:text-white"
              : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        }`}
      >
        <Home className="size-4" strokeWidth={mode === "feed" ? 2.4 : 1.8} />
        <span className="text-[8.5px] font-bold">Feed</span>
      </button>

      <button
        type="button"
        onClick={() => setMode("story")}
        className={`relative flex flex-col items-center gap-0.5 py-0.5 cursor-pointer transition-colors ${
          mode === "story"
            ? dark
              ? "text-white"
              : "text-[var(--text-primary)]"
            : dark
              ? "text-white/55 hover:text-white"
              : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        }`}
      >
        <CircleDot className="size-4" strokeWidth={mode === "story" ? 2.4 : 1.8} />
        <span className="text-[8.5px] font-bold">Historias</span>
        {allValidStories.length > 0 && (
          <span className="absolute top-0.5 right-3.5 size-1.5 rounded-full bg-rose-500" />
        )}
      </button>

      <button
        type="button"
        onClick={() => setMode("reels")}
        className={`relative flex flex-col items-center gap-0.5 py-0.5 cursor-pointer transition-colors ${
          mode === "reels"
            ? dark
              ? "text-white"
              : "text-[var(--text-primary)]"
            : dark
              ? "text-white/55 hover:text-white"
              : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        }`}
      >
        <Clapperboard className="size-4" strokeWidth={mode === "reels" ? 2.4 : 1.8} />
        <span className="text-[8.5px] font-bold">Reels</span>
      </button>

      <button
        type="button"
        onClick={() => setMode("grid")}
        className={`flex flex-col items-center gap-0.5 py-0.5 cursor-pointer transition-colors ${
          mode === "grid"
            ? dark
              ? "text-white"
              : "text-[var(--text-primary)]"
            : dark
              ? "text-white/55 hover:text-white"
              : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        }`}
      >
        <Grid3X3 className="size-4" strokeWidth={mode === "grid" ? 2.4 : 1.8} />
        <span className="text-[8.5px] font-bold">Grilla</span>
      </button>
    </nav>
  );

  // =========================================================================
  // MODO GRILLA 3x3 (Posts y Reels — sin historias)
  // =========================================================================
  if (mode === "grid") {
    return (
      <div className="relative h-full w-full flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] select-none">
        <StatusBar />
        <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-editorial text-[13px] font-bold tracking-tight truncate">
              Explorar feed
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
          {clients
            .filter((c) => c.postsAndReels.length > 0)
            .map((c) => (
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

        {/* Grilla 3x3 */}
        <div
          onPointerDown={gridDrag.onPointerDown}
          onPointerMove={gridDrag.onPointerMove}
          onPointerUp={gridDrag.onPointerUp}
          onPointerLeave={gridDrag.onPointerLeave}
          onPointerCancel={gridDrag.onPointerCancel}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-[2px] cursor-grab active:cursor-grabbing [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {feedItems.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 p-6 text-center">
              <p className="text-xs font-bold text-[var(--text-secondary)]">
                Sin publicaciones en el feed
              </p>
              {allValidStories.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMode("story")}
                  className="rounded-full bg-[var(--text-primary)] text-[var(--bg-surface)] px-3 py-1 text-[10px] font-bold cursor-pointer"
                >
                  Ver historias ({allValidStories.length})
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-[2px]">
              {feedItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (gridDrag.wasDrag()) return;
                    if (item.kind === "reel") {
                      openReelById(item.id);
                    } else {
                      setSelectedClientFilter(item.clientId);
                      setMode("feed");
                    }
                  }}
                  className="relative aspect-square overflow-hidden bg-[#181614] cursor-pointer group"
                >
                  {item.mediaType === "video" ? (
                    <video
                      src={item.mediaUrl}
                      poster={item.posterUrl}
                      muted
                      playsInline
                      preload="metadata"
                      onError={() => handleMediaError(item.id)}
                      className="h-full w-full object-cover pointer-events-none"
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.mediaUrl}
                      alt={item.clientName}
                      loading="lazy"
                      decoding="async"
                      onError={() => handleMediaError(item.id)}
                      draggable={false}
                      className="h-full w-full object-cover pointer-events-none transition-transform duration-300 group-hover:scale-105"
                    />
                  )}
                  {item.kind === "reel" && (
                    <span
                      aria-label="Reel"
                      className="absolute top-1 right-1 rounded-full bg-black/60 p-1 text-white"
                    >
                      <Film className="size-2.5" />
                    </span>
                  )}
                  <span className="absolute bottom-1 left-1 rounded bg-black/55 px-1 py-0.5 text-[8px] font-bold text-white truncate max-w-[90%]">
                    {item.clientInitials}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {renderBottomNav()}
      </div>
    );
  }

  // =========================================================================
  // MODO REELS (solo `kind === "reel"`, full-bleed vertical)
  // =========================================================================
  if (mode === "reels") {
    if (!currentReel) {
      return (
        <div className="relative h-full w-full flex flex-col bg-[#141210] text-white select-none">
          <StatusBar dark />
          <div className="shrink-0 flex items-center justify-between px-3 py-1.5 border-b border-white/10">
            <span className="font-editorial text-[13px] font-bold tracking-tight">Reels</span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="size-6 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
            >
              <X className="size-3.5" />
            </button>
          </div>
          <div className="flex-1 flex flex-col items-center justify-center gap-2.5 px-6 text-center">
            <Clapperboard className="size-8 text-white/45" />
            <p className="text-xs font-bold text-white/90">Sin reels recientes</p>
            <p className="text-[10.5px] text-white/60">
              No hay reels cargados en caché todavía.
            </p>
            <button
              type="button"
              onClick={() => setMode("feed")}
              className="mt-1 rounded-full bg-white text-[#141413] px-3.5 py-1.5 text-[10.5px] font-bold cursor-pointer"
            >
              Ir al Feed
            </button>
          </div>
          {renderBottomNav(true)}
        </div>
      );
    }

    const reelPal = CLIENT_PALETTES[currentReel.palette] ?? CLIENT_PALETTES.rose;
    const isReelLiked = Boolean(likedIds[currentReel.id]);
    const reelLikes =
      currentReel.likeCount !== undefined
        ? currentReel.likeCount + (isReelLiked ? 1 : 0)
        : isReelLiked
          ? 1
          : undefined;

    return (
      <div className="relative h-full w-full flex flex-col bg-[#141210] text-white select-none overflow-hidden">
        <div className="relative flex-1 min-h-0 overflow-hidden">
          {/* Top bar Reels */}
          <div className="absolute top-0 inset-x-0 z-30 flex items-center justify-between px-3 pt-2.5 pb-6 bg-gradient-to-b from-black/70 to-transparent">
            <div className="flex items-center gap-1.5">
              <Clapperboard className="size-3.5 text-white/90" />
              <span className="text-[12px] font-extrabold tracking-tight drop-shadow-sm">
                Reels
              </span>
              <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[9px] font-bold tabular-nums backdrop-blur-xs">
                {safeReelIndex + 1}/{allValidReels.length}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="size-6 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center cursor-pointer backdrop-blur-xs"
            >
              <X className="size-3.5" />
            </button>
          </div>

          {/* Media Reel */}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={currentReel.id}
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -18 }}
              transition={{ duration: reducedMotion ? 0.14 : 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="absolute inset-0"
            >
              {currentReel.mediaType === "video" ? (
                <video
                  src={currentReel.mediaUrl}
                  poster={currentReel.posterUrl}
                  muted
                  playsInline
                  autoPlay
                  loop
                  onError={() => handleMediaError(currentReel.id)}
                  className="h-full w-full object-cover"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={currentReel.mediaUrl}
                  alt={currentReel.clientName}
                  onError={() => handleMediaError(currentReel.id)}
                  className="h-full w-full object-cover"
                />
              )}
            </motion.div>
          </AnimatePresence>

          {/* Columna lateral de acciones + navegación prev/next */}
          <div className="absolute right-2.5 bottom-4 z-30 flex flex-col items-center gap-2.5">
            {allValidReels.length > 1 && (
              <div className="flex flex-col gap-1 mb-1">
                <button
                  type="button"
                  onClick={() =>
                    setReelIndex((i) => (i - 1 + allValidReels.length) % allValidReels.length)
                  }
                  aria-label="Reel anterior"
                  className="size-7 rounded-full bg-black/45 hover:bg-black/70 text-white flex items-center justify-center cursor-pointer backdrop-blur-xs"
                >
                  <ChevronUp className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setReelIndex((i) => (i + 1) % allValidReels.length)}
                  aria-label="Siguiente reel"
                  className="size-7 rounded-full bg-black/45 hover:bg-black/70 text-white flex items-center justify-center cursor-pointer backdrop-blur-xs"
                >
                  <ChevronDown className="size-3.5" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => toggleLike(currentReel.id)}
              aria-label="Me gusta"
              className="flex flex-col items-center gap-0.5 cursor-pointer"
            >
              <Heart
                className={`size-5 drop-shadow ${isReelLiked ? "fill-rose-500 text-rose-500" : "text-white"}`}
              />
              {reelLikes !== undefined && (
                <span className="text-[9px] font-bold tabular-nums">
                  {reelLikes.toLocaleString("es-AR")}
                </span>
              )}
            </button>

            {currentReel.commentsCount !== undefined && (
              <span className="flex flex-col items-center gap-0.5">
                <MessageCircle className="size-5 text-white drop-shadow" />
                <span className="text-[9px] font-bold tabular-nums">
                  {currentReel.commentsCount.toLocaleString("es-AR")}
                </span>
              </span>
            )}

            <Link
              href={currentReel.href}
              aria-label={`Abrir ficha de ${currentReel.clientName}`}
              className="flex flex-col items-center gap-0.5 text-white hover:opacity-80"
            >
              <Send className="size-4 drop-shadow" />
              <span className="text-[8.5px] font-bold">Ficha</span>
            </Link>
          </div>

          {/* Info inferior izquierda del Reel */}
          <div className="absolute bottom-0 inset-x-0 z-20 pt-14 pb-3 pl-3 pr-14 bg-gradient-to-t from-black/90 via-black/55 to-transparent space-y-1.5">
            <div className="flex items-center gap-2">
              <span
                className="keep-light size-7 rounded-full flex items-center justify-center text-[10px] font-extrabold text-[#141413] border border-white/60 shrink-0"
                style={{ backgroundColor: reelPal.bg }}
              >
                {currentReel.clientInitials}
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-white truncate leading-tight">
                  {currentReel.clientName}
                </p>
                <p className="text-[9px] text-white/80 truncate leading-tight">
                  {currentReel.publishedLabel} · Reel
                </p>
              </div>
            </div>

            {currentReel.caption &&
              (() => {
                const isExpanded = Boolean(expandedCaptions[currentReel.id]);
                const isLong = currentReel.caption.length > 76;
                return (
                  <div className="text-[10.5px] leading-snug text-white/95">
                    <p
                      className={
                        isExpanded
                          ? "max-h-24 overflow-y-auto whitespace-pre-wrap pr-1"
                          : "line-clamp-2"
                      }
                    >
                      {currentReel.caption}
                    </p>
                    {isLong && (
                      <button
                        type="button"
                        onClick={() => toggleCaption(currentReel.id)}
                        className="mt-0.5 text-[10px] font-bold text-white/80 hover:text-white cursor-pointer"
                      >
                        {isExpanded ? "ver menos" : "más"}
                      </button>
                    )}
                  </div>
                );
              })()}
          </div>
        </div>

        {renderBottomNav(true)}
      </div>
    );
  }

  // =========================================================================
  // MODO FEED (Posts y Reels — bandeja de Historias arriba, nunca stories en el feed)
  // =========================================================================
  if (mode === "feed") {
    return (
      <div className="relative h-full w-full flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] select-none">
        <StatusBar />
        {/* App bar */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-editorial text-[14px] font-bold tracking-tight truncate">
              Feed
            </span>
            <span className="rounded-full bg-[var(--bg-muted)] px-1.5 py-0.5 text-[9px] font-bold text-[var(--text-secondary)] tabular-nums">
              {feedItems.length}
            </span>
            {selectedClientFilter !== "all" && (
              <button
                type="button"
                onClick={() => setSelectedClientFilter("all")}
                className="rounded-full bg-[var(--text-primary)] text-[var(--bg-surface)] px-2 py-0.5 text-[8.5px] font-bold cursor-pointer"
              >
                Ver todos ×
              </button>
            )}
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

        {/* Feed vertical (Posts & Reels) */}
        <div
          onPointerDown={feedDrag.onPointerDown}
          onPointerMove={feedDrag.onPointerMove}
          onPointerUp={feedDrag.onPointerUp}
          onPointerLeave={feedDrag.onPointerLeave}
          onPointerCancel={feedDrag.onPointerCancel}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain pb-8 divide-y divide-[var(--border-subtle)] cursor-grab active:cursor-grabbing [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {feedItems.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 p-6 text-center">
              <p className="text-xs font-bold text-[var(--text-secondary)]">
                Sin publicaciones en el feed
              </p>
              {allValidStories.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMode("story")}
                  className="rounded-full bg-[var(--text-primary)] text-[var(--bg-surface)] px-3 py-1 text-[10px] font-bold cursor-pointer"
                >
                  Ver historias ({allValidStories.length})
                </button>
              )}
            </div>
          ) : (
            feedItems.map((item) => {
              const pal = CLIENT_PALETTES[item.palette] ?? CLIENT_PALETTES.rose;
              const isLiked = Boolean(likedIds[item.id]);
              const isReel = item.kind === "reel";
              const displayedLikes =
                item.likeCount !== undefined
                  ? item.likeCount + (isLiked ? 1 : 0)
                  : isLiked
                    ? 1
                    : undefined;
              const clientHasStory = storyClients.some((c) => c.clientId === item.clientId);

              return (
                <article key={item.id} className="bg-[var(--bg-surface)]">
                  {/* Post header */}
                  <div className="flex items-center justify-between gap-2 px-3 py-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (feedDrag.wasDrag()) return;
                        if (clientHasStory) {
                          openClientStory(item.clientId);
                        } else {
                          setSelectedClientFilter((cur) =>
                            cur === item.clientId ? "all" : item.clientId,
                          );
                        }
                      }}
                      className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
                    >
                      <span
                        className={`p-[1.5px] rounded-full shrink-0 ${
                          clientHasStory
                            ? "bg-gradient-to-tr from-[#f59e0b] via-[#ec4899] to-[#8b5cf6]"
                            : "bg-[var(--border-strong)]"
                        }`}
                      >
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
                    <button
                      type="button"
                      onClick={() => {
                        if (isReel) openReelById(item.id);
                      }}
                      className={`inline-flex items-center gap-1 rounded-full bg-[var(--bg-muted)] px-2 py-0.5 text-[8.5px] font-bold text-[var(--text-secondary)] shrink-0 ${
                        isReel ? "cursor-pointer hover:bg-[var(--border-subtle)]" : "cursor-default"
                      }`}
                    >
                      {isReel && <Film className="size-2.5" />}
                      <span>{isReel ? "Reel" : "Post"}</span>
                    </button>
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
                        if (isReel) openReelById(item.id);
                      }
                    }}
                    className="relative block w-full aspect-[4/5] overflow-hidden bg-[#181614] cursor-pointer"
                  >
                    {item.mediaType === "video" ? (
                      <video
                        src={item.mediaUrl}
                        poster={item.posterUrl}
                        muted
                        playsInline
                        loop
                        preload="metadata"
                        onError={() => handleMediaError(item.id)}
                        className="h-full w-full object-cover pointer-events-none"
                      />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.mediaUrl}
                        alt={`${item.clientName} — ${item.caption ?? item.publishedLabel}`}
                        loading="lazy"
                        decoding="async"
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
                        onClick={() => {
                          if (isReel) openReelById(item.id);
                        }}
                        aria-label="Comentarios"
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

                  {/* Descripción con "más" / "ver menos" */}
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
            })
          )}
        </div>

        {renderBottomNav()}
      </div>
    );
  }

  // =========================================================================
  // MODO HISTORIAS (exclusivamente `kind === "story"`)
  // =========================================================================
  if (!currentStory) {
    return (
      <div className="relative h-full w-full flex flex-col bg-[#141210] text-white select-none">
        <StatusBar dark />
        <div className="shrink-0 flex items-center justify-between px-3 py-1.5 border-b border-white/10">
          <span className="font-editorial text-[13px] font-bold tracking-tight">Historias</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="size-6 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <X className="size-3.5" />
          </button>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center gap-2.5 px-6 text-center">
          <CircleDot className="size-8 text-white/45" />
          <p className="text-xs font-bold text-white/90">Sin historias activas</p>
          <p className="text-[10.5px] text-white/60">
            Las publicaciones de feed y reels están separadas en sus pestañas.
          </p>
          <button
            type="button"
            onClick={() => setMode("feed")}
            className="mt-1 rounded-full bg-white text-[#141413] px-3.5 py-1.5 text-[10.5px] font-bold cursor-pointer"
          >
            Ver Feed
          </button>
        </div>
        {renderBottomNav(true)}
      </div>
    );
  }

  const palette = CLIENT_PALETTES[currentStory.palette] ?? CLIENT_PALETTES.rose;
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
        {activeStories.map((item, i) => {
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
              {currentStory.clientInitials}
            </span>
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-white truncate drop-shadow-sm">
              {currentStory.clientName}
            </p>
            <p className="text-[9px] font-medium text-white/85 truncate drop-shadow-sm">
              {currentStory.publishedLabel} · Historia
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

      {/* Área media con flex 3D + squeeze */}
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
            key={currentStory.id}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, rotateY: 8 }}
            animate={{
              opacity: 1,
              scale: liquidScale,
              rotateY: liquidRotateY,
              x: dragOffsetX,
            }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, rotateY: -8 }}
            transition={{
              duration: dragOffsetX ? 0 : reducedMotion ? 0.16 : 0.34,
              ease: [0.22, 1, 0.36, 1],
            }}
            style={{ transformStyle: "preserve-3d" }}
            className="absolute inset-0 overflow-hidden"
          >
            {currentStory.mediaType === "video" ? (
              <video
                src={currentStory.mediaUrl}
                poster={currentStory.posterUrl}
                muted
                playsInline
                autoPlay
                onError={() => handleMediaError(currentStory.id)}
                className="h-full w-full object-cover pointer-events-none"
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={currentStory.mediaUrl}
                alt={`${currentStory.clientName} — ${currentStory.caption ?? currentStory.publishedLabel}`}
                onError={() => handleMediaError(currentStory.id)}
                draggable={false}
                className="h-full w-full object-cover pointer-events-none"
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Footer de Historias */}
      <div className="absolute bottom-0 inset-x-0 z-30 pt-10 bg-gradient-to-t from-black/90 via-black/60 to-transparent">
        <div className="px-3 pb-1.5 space-y-1.5">
          {currentStory.caption &&
            (() => {
              const isExpanded = Boolean(expandedCaptions[currentStory.id]);
              const isLong = currentStory.caption.length > 82;
              return (
                <div className="text-[10.5px] leading-snug text-white/95">
                  <p
                    className={
                      isExpanded
                        ? "max-h-28 overflow-y-auto whitespace-pre-wrap pr-1"
                        : "line-clamp-2"
                    }
                  >
                    {currentStory.caption}
                  </p>
                  {isLong && (
                    <button
                      type="button"
                      onClick={() => toggleCaption(currentStory.id)}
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
              <span className="tabular-nums">
                {String(activeStories.length).padStart(2, "0")}
              </span>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMode("feed")}
                className="rounded-full bg-white/20 hover:bg-white/30 text-white px-2.5 py-1 text-[10px] font-semibold cursor-pointer backdrop-blur-xs"
              >
                Feed
              </button>
              {allValidReels.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMode("reels")}
                  className="rounded-full bg-white/20 hover:bg-white/30 text-white px-2.5 py-1 text-[10px] font-semibold cursor-pointer backdrop-blur-xs"
                >
                  Reels
                </button>
              )}
              <Link
                href={currentStory.href}
                className="inline-flex items-center gap-1 rounded-full bg-white text-[#141413] hover:bg-white/90 px-2.5 py-1 text-[10px] font-bold transition-colors"
              >
                <span>Ficha</span>
                <ArrowUpRight className="size-2.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* Bandeja rápida solo de clientes con historias activas */}
        {storyClients.length > 1 && renderStoriesTray("dark")}
      </div>
    </div>
  );
}
