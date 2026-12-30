"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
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
import { useAppStore } from "@/lib/store";

const DOCK_OPEN_KEY = "companion:right-dock-open:v1";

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
 * Dock lateral derecho persistente y contraíble en todas las rutas del dashboard.
 * Permite tener siempre a mano el mini celular (Feed/Stories), Estudio IA, Chat IA
 * y un lanzador de ventana lateral acoplada para ChatGPT / Claude / Gemini / Google
 * (con la sesión real del navegador del usuario).
 */
export function GlobalRightDock() {
  const { activeFlavor } = useAppStore();
  const [expanded, setExpanded] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [items, setItems] = useState<ShowcaseItem[]>([]);
  const [loadedFlavor, setLoadedFlavor] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(DOCK_OPEN_KEY);
      if (raw === "1") {
        const t = window.setTimeout(() => setExpanded(true), 0);
        return () => window.clearTimeout(t);
      }
    } catch {
      /* ignore */
    }
    return undefined;
  }, []);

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

  useEffect(() => {
    if (!phoneOpen || loadedFlavor === activeFlavor.id) return;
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
  }, [phoneOpen, loadedFlavor, activeFlavor.id]);

  return (
    <>
      {/* Handle + panel lateral contraíble (visible en desktop/tablet) */}
      <div className="pointer-events-none fixed right-0 top-1/2 z-[65] hidden -translate-y-1/2 items-center md:flex">
        <AnimatePresence initial={false}>
          {expanded ? (
            <motion.aside
              key="dock-panel"
              initial={{ x: 24, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 24, opacity: 0 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              aria-label="Barra lateral rápida"
              className="pointer-events-auto mr-0.5 flex flex-col gap-1.5 rounded-2xl border border-[var(--border-subtle)] p-2 shadow-[0_16px_42px_-12px_rgba(0,0,0,0.35)] backdrop-blur-2xl"
              style={{
                backgroundColor:
                  "color-mix(in srgb, var(--bg-surface) 90%, transparent)",
              }}
            >
              <button
                type="button"
                onClick={() => setPhoneOpen((v) => !v)}
                aria-pressed={phoneOpen}
                title="Abrir mini celular (Feed y Stories)"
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
                title="Abrir Estudio de Prompts IA"
                {...edgeLightProps<HTMLButtonElement>()}
                className="ui-edge-light flex h-9 cursor-pointer items-center gap-2 rounded-xl px-2.5 text-[11px] font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-canvas)]"
              >
                <BrainCircuit className="size-3.5 shrink-0 text-[var(--ui-accent-ink)]" />
                <span>Prompts</span>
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
          className="pointer-events-auto flex h-16 w-6 cursor-pointer flex-col items-center justify-center gap-1 rounded-l-xl border border-r-0 border-[var(--border-subtle)] text-[var(--text-secondary)] shadow-md backdrop-blur-xl transition-colors hover:text-[var(--text-primary)]"
          style={{
            backgroundColor:
              "color-mix(in srgb, var(--bg-surface) 88%, transparent)",
          }}
        >
          {expanded ? (
            <ChevronRight className="size-3.5" />
          ) : (
            <ChevronLeft className="size-3.5" />
          )}
          <Smartphone className="size-3 opacity-80" />
        </button>
      </div>

      {/* Mini celular flotante persistente entre rutas */}
      <AnimatePresence>
        {phoneOpen ? (
          <motion.div
            key="persistent-mini-phone"
            initial={{ x: 40, opacity: 0, scale: 0.96 }}
            animate={{ x: 0, opacity: 1, scale: 1 }}
            exit={{ x: 40, opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="fixed bottom-4 right-10 z-[64] hidden w-[300px] sm:block"
          >
            <div className="mb-1.5 flex items-center justify-end gap-1.5 pr-1">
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
                aria-label="Cerrar mini celular"
                className="grid size-7 cursor-pointer place-items-center rounded-full border border-[var(--border-subtle)] text-[var(--text-secondary)] shadow-sm backdrop-blur-xl hover:text-[var(--text-primary)]"
                style={{
                  backgroundColor:
                    "color-mix(in srgb, var(--bg-surface) 92%, transparent)",
                }}
              >
                <X className="size-3.5" />
              </button>
            </div>
            <PhoneFrame className="mx-auto w-full shadow-2xl">
              <StoryPlayer
                items={items}
                allItems={items}
                onClose={() => setPhoneOpen(false)}
              />
            </PhoneFrame>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
