"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import {
  ArrowLeftRight,
  BrainCircuit,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Search,
  Smartphone,
  Sparkles,
  X,
} from "lucide-react";
import { PhoneFrame } from "@/components/dashboard/PhoneFrame";
import { StoryPlayer } from "@/components/dashboard/StoryPlayer";
import { edgeLightProps } from "@/components/ui/EdgeLight";
import {
  openAiAgentDrawer,
  openAiPromptDrawer,
} from "@/lib/ai/aiDrawerEvents";
import type { ShowcaseItem } from "@/lib/dashboard/showcaseMocks";
import { useSurfaceMotion } from "@/lib/motion/presets";
import { useAppStore } from "@/lib/store";

const DOCK_OPEN_KEY = "companion:right-dock-open:v1";
const DOCK_SIDE_KEY = "companion:right-dock-side:v1";

type DockSide = "left" | "right";

const SIDE_WINDOW_LINKS = [
  { id: "chatgpt", label: "ChatGPT", url: "https://chatgpt.com/" },
  { id: "claude", label: "Claude", url: "https://claude.ai/new" },
  { id: "gemini", label: "Gemini", url: "https://gemini.google.com/app" },
  { id: "google", label: "Google", url: "https://www.google.com/" },
] as const;

function openDockedSideWindow(url: string) {
  if (typeof window === "undefined") return;
  const w = 440;
  const h = Math.min(880, Math.max(620, window.screen.availHeight - 48));
  const left = Math.max(0, window.screen.availWidth - w - 12);
  window.open(
    url,
    "companion_side_ai_window",
    `popup=yes,width=${w},height=${h},left=${left},top=24,resizable=yes,scrollbars=yes`,
  );
}

/**
 * Dock lateral persistente y contraíble en todas las rutas del dashboard.
 * Permite anclar el dock y el mini celular a la izquierda o derecha (default)
 * con animación squishy, preservando el estado exacto del celular al contraerlo.
 */
export function GlobalRightDock() {
  const { activeFlavor } = useAppStore();
  const surfaceMotion = useSurfaceMotion();
  const [expanded, setExpanded] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);
  // Se monta una sola vez al abrir por primera vez para no perder tab, scroll ni caché al ocultar
  const [phoneMounted, setPhoneMounted] = useState(false);
  const [side, setSide] = useState<DockSide>("right");
  const [squishKey, setSquishKey] = useState(0);
  const [items, setItems] = useState<ShowcaseItem[]>([]);
  const [loadedFlavor, setLoadedFlavor] = useState<string | null>(null);
  const phoneContainerRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const savedOpen = window.localStorage.getItem(DOCK_OPEN_KEY);
      const savedSide = window.localStorage.getItem(DOCK_SIDE_KEY);
      const timer = window.setTimeout(() => {
        if (savedOpen === "1") setExpanded(true);
        if (savedSide === "left" || savedSide === "right") setSide(savedSide);
      }, 0);
      return () => window.clearTimeout(timer);
    } catch {
      return undefined;
    }
  }, []);

  const persistSide = (next: DockSide) => {
    setSide(next);
    setSquishKey((k) => k + 1);
    try {
      window.localStorage.setItem(DOCK_SIDE_KEY, next);
    } catch {
      /* ignore */
    }
  };

  const toggleExpanded = () => {
    setExpanded((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(DOCK_OPEN_KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const togglePhone = () => {
    setPhoneOpen((prev) => {
      const next = !prev;
      if (next && !phoneMounted) setPhoneMounted(true);
      return next;
    });
  };

  useEffect(() => {
    if (!phoneMounted || loadedFlavor === activeFlavor.id) return;
    let cancelled = false;
    void fetch("/api/dashboard/showcase", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { items?: ShowcaseItem[] } | null) => {
        if (cancelled) return;
        if (Array.isArray(data?.items)) setItems(data.items);
        setLoadedFlavor(activeFlavor.id);
      })
      .catch(() => {
        if (!cancelled) setLoadedFlavor(activeFlavor.id);
      });
    return () => {
      cancelled = true;
    };
  }, [phoneMounted, loadedFlavor, activeFlavor.id]);

  // Aplica `inert` cuando el mini celular está oculto para que no capture foco ni clics
  useEffect(() => {
    const el = phoneContainerRef.current;
    if (!el) return;
    if (!phoneOpen) el.setAttribute("inert", "");
    else el.removeAttribute("inert");
  }, [phoneOpen, phoneMounted]);

  const handlePhoneDragEnd = (_ev: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const rect = phoneContainerRef.current?.getBoundingClientRect();
    const centerX = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
    const projectedX = centerX + info.velocity.x * 0.18;
    const nextSide: DockSide = projectedX < window.innerWidth / 2 ? "left" : "right";
    if (nextSide !== side) persistSide(nextSide);
    else setSquishKey((k) => k + 1);
  };

  // Contrae el mini menú al clickear afuera (sin cerrar el mini celular si está abierto).
  useEffect(() => {
    if (!expanded) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (dockRef.current?.contains(target)) return;
      setExpanded(false);
      try {
        window.localStorage.setItem(DOCK_OPEN_KEY, "0");
      } catch {
        /* ignore */
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [expanded]);

  const isLeft = side === "left";

  return (
    <>
      {/* Handle + panel lateral contraíble (se ancla a izq o der) */}
      <motion.div
        ref={dockRef}
        layout
        transition={surfaceMotion.layout}
        className={`pointer-events-none fixed top-1/2 z-[65] hidden -translate-y-1/2 items-center md:flex ${
          isLeft ? "left-0 flex-row-reverse" : "right-0 flex-row"
        }`}
      >
        <AnimatePresence initial={false}>
          {expanded ? (
            <motion.aside
              key="dock-panel"
              initial={
                surfaceMotion.isReduced
                  ? { opacity: 0 }
                  : { x: isLeft ? -22 : 22, opacity: 0, scale: surfaceMotion.isLiquid ? 0.96 : 0.98 }
              }
              animate={
                surfaceMotion.isReduced
                  ? { opacity: 1 }
                  : { x: 0, opacity: 1, scale: 1 }
              }
              exit={
                surfaceMotion.isReduced
                  ? { opacity: 0 }
                  : { x: isLeft ? -18 : 18, opacity: 0, scale: surfaceMotion.isLiquid ? 0.96 : 0.98 }
              }
              transition={surfaceMotion.panel}
              aria-label="Barra lateral rápida"
              className={`right-dock-surface pointer-events-auto flex flex-col gap-1.5 rounded-2xl border border-[var(--border-subtle)] p-2 shadow-[0_16px_42px_-12px_rgba(0,0,0,0.35)] ${
                isLeft ? "ml-0.5" : "mr-0.5"
              }`}
            >
              <button
                type="button"
                onClick={togglePhone}
                aria-pressed={phoneOpen}
                title={phoneOpen ? "Ocultar mini celular (mantiene tu sesión)" : "Abrir mini celular (Feed y Stories)"}
                {...edgeLightProps<HTMLButtonElement>()}
                className={`ui-edge-light flex h-9 cursor-pointer items-center gap-2 rounded-xl px-2.5 text-[11px] font-bold transition-colors ${
                  phoneOpen
                    ? "bg-[var(--ui-accent-soft)] text-[var(--ui-accent-ink)]"
                    : "text-[var(--text-primary)] hover:bg-[var(--bg-canvas)]"
                }`}
              >
                <Smartphone className="size-3.5 shrink-0" />
                <span>Celular</span>
              </button>

              <button
                type="button"
                onClick={() => openAiPromptDrawer()}
                title="Abrir Centro IA"
                {...edgeLightProps<HTMLButtonElement>()}
                className="ui-edge-light flex h-9 cursor-pointer items-center gap-2 rounded-xl px-2.5 text-[11px] font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-canvas)]"
              >
                <BrainCircuit className="size-3.5 shrink-0 text-[var(--ui-accent-ink)]" />
                <span>Centro IA</span>
              </button>

              <button
                type="button"
                onClick={() => openAiAgentDrawer({ autoSend: false })}
                title="Abrir Chat IA integrado"
                {...edgeLightProps<HTMLButtonElement>()}
                className="ui-edge-light flex h-9 cursor-pointer items-center gap-2 rounded-xl px-2.5 text-[11px] font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-canvas)]"
              >
                <Sparkles className="size-3.5 shrink-0 text-[var(--ui-accent-ink)]" />
                <span>Chat IA</span>
              </button>

              <button
                type="button"
                onClick={() => persistSide(isLeft ? "right" : "left")}
                title={`Mover dock a la ${isLeft ? "derecha" : "izquierda"}`}
                className="flex h-7 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 px-2 text-[10px] font-bold text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
              >
                <ArrowLeftRight className="size-2.5 shrink-0" />
                <span>{isLeft ? "Pasar a derecha" : "Pasar a izquierda"}</span>
              </button>

              <div className="my-0.5 h-px bg-[var(--border-subtle)]" />

              <span className="px-2 text-[9px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Ventana lateral
              </span>
              <div className="grid grid-cols-2 gap-1">
                {SIDE_WINDOW_LINKS.map((link) => (
                  <button
                    key={link.id}
                    type="button"
                    onClick={() => openDockedSideWindow(link.url)}
                    title={`Abrir ${link.label} en ventana lateral acoplada`}
                    className="inline-flex h-7 cursor-pointer items-center justify-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-2 text-[10px] font-bold text-[var(--text-secondary)] transition-colors hover:border-[var(--ui-accent)]/50 hover:text-[var(--text-primary)]"
                  >
                    {link.id === "google" ? (
                      <Search className="size-2.5 shrink-0" />
                    ) : (
                      <ExternalLink className="size-2.5 shrink-0" />
                    )}
                    <span>{link.label}</span>
                  </button>
                ))}
              </div>
            </motion.aside>
          ) : null}
        </AnimatePresence>

        <button
          type="button"
          onClick={toggleExpanded}
          aria-expanded={expanded}
          aria-label={expanded ? "Contraer dock lateral" : "Expandir dock lateral"}
          title={expanded ? "Contraer dock lateral" : "Atajos: Celular, IA y ventana lateral"}
          className={`right-dock-handle pointer-events-auto flex h-16 w-6 cursor-pointer flex-col items-center justify-center gap-1 border border-[var(--border-subtle)] text-[var(--text-secondary)] shadow-md transition-colors hover:text-[var(--text-primary)] ${
            isLeft
              ? "rounded-r-xl border-l-0"
              : "rounded-l-xl border-r-0"
          }`}
        >
          {expanded ? (
            isLeft ? <ChevronLeft className="size-3.5" /> : <ChevronRight className="size-3.5" />
          ) : (
            isLeft ? <ChevronRight className="size-3.5" /> : <ChevronLeft className="size-3.5" />
          )}
          <Smartphone className="size-3 opacity-80" />
        </button>
      </motion.div>

      {/* Mini celular flotante persistente: NUNCA se desmonta al ocultar (mantiene tab, scroll y orden) */}
      {phoneMounted ? (
        <motion.div
          ref={phoneContainerRef}
          layout
          drag="x"
          dragSnapToOrigin
          dragElastic={0.18}
          dragMomentum={false}
          onDragEnd={handlePhoneDragEnd}
          initial={false}
          animate={
            phoneOpen
              ? {
                  opacity: 1,
                  scale: 1,
                  x: 0,
                  pointerEvents: "auto" as const,
                }
              : {
                  opacity: 0,
                  scale: 0.9,
                  x: isLeft ? -36 : 36,
                  pointerEvents: "none" as const,
                }
          }
          transition={surfaceMotion.layout}
          aria-hidden={!phoneOpen}
          className={`fixed bottom-4 z-[64] hidden w-[300px] sm:block ${
            isLeft ? "left-10" : "right-10"
          }`}
          style={{
            visibility: phoneOpen ? "visible" : "hidden",
            transformOrigin: isLeft ? "bottom left" : "bottom right",
          }}
        >
          <motion.div
            key={squishKey}
            initial={
              !surfaceMotion.isReduced && squishKey > 0
                ? surfaceMotion.isLiquid
                  ? { scale: 0.96 }
                  : { scaleX: 1.045, scaleY: 0.96 }
                : false
            }
            animate={{ scale: 1, scaleX: 1, scaleY: 1 }}
            transition={surfaceMotion.spring}
          >
            <div className="mb-1.5 flex cursor-grab items-center justify-between gap-1.5 px-1 active:cursor-grabbing">
              <button
                type="button"
                onClick={() => persistSide(isLeft ? "right" : "left")}
                title={`Mover celular a la ${isLeft ? "derecha" : "izquierda"} (también podés arrastrarlo)`}
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 text-[10px] font-bold text-[var(--text-primary)] shadow-sm backdrop-blur-xl hover:border-[var(--ui-accent)]/50"
                style={{
                  backgroundColor:
                    "color-mix(in srgb, var(--bg-surface) 92%, transparent)",
                }}
              >
                <ArrowLeftRight className="size-3" />
                {isLeft ? "Der" : "Izq"}
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openDockedSideWindow("https://www.google.com/")}
                  title="Abrir Google en ventana lateral acoplada"
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 text-[10px] font-bold text-[var(--text-primary)] shadow-sm backdrop-blur-xl hover:border-[var(--ui-accent)]/50"
                  style={{
                    backgroundColor:
                      "color-mix(in srgb, var(--bg-surface) 92%, transparent)",
                  }}
                >
                  <Search className="size-3" />
                  Google
                </button>
                <button
                  type="button"
                  onClick={() => setPhoneOpen(false)}
                  aria-label="Ocultar mini celular"
                  title="Ocultar (mantiene el estado donde estabas)"
                  className="grid size-7 cursor-pointer place-items-center rounded-full border border-[var(--border-subtle)] text-[var(--text-secondary)] shadow-sm backdrop-blur-xl hover:text-[var(--text-primary)]"
                  style={{
                    backgroundColor:
                      "color-mix(in srgb, var(--bg-surface) 92%, transparent)",
                  }}
                >
                  <X className="size-3.5" />
                </button>
              </div>
            </div>
            <PhoneFrame className="mx-auto w-full shadow-2xl">
              <StoryPlayer
                items={items}
                allItems={items}
                onClose={() => setPhoneOpen(false)}
              />
            </PhoneFrame>
          </motion.div>
        </motion.div>
      ) : null}
    </>
  );
}
