"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  CircleCheck,
  CircleMinus,
  CloudOff,
  Plus,
  RefreshCw,
  Search,
  BrainCircuit,
  X,
} from "lucide-react";
import { openAiAgentDrawer, openAiPromptDrawer } from "@/lib/ai/aiDrawerEvents";
import { useAiConnectionStatus } from "@/lib/ai/useAiConnectionStatus";
import { AiProviderLogo } from "@/components/ui/AiProviderLogo";
import { edgeLightProps } from "@/components/ui/EdgeLight";
import { useAppStore } from "@/lib/store";
import { EXPAND_PANEL_VARIANTS, MOTION_SPRINGS } from "@/lib/motion/presets";
import type { SeasonPicker } from "./SeasonPicker";
import { NotificationCenter } from "./NotificationCenter";
import { ActivityHistoryDrawer } from "./ActivityHistoryDrawer";
import { HeaderMentionToast } from "./HeaderMentionToast";
import {
  TodayDynamicIsland,
  ISLAND_OPEN_NEWTASK_EVENT,
  ISLAND_OPEN_SEARCH_EVENT,
} from "@/components/dashboard/TodayDynamicIsland";
import { computeLiveSearchResults } from "@/lib/search/liveSearchResults";
import {
  hasOpenExternalModal,
  isEditableKeyboardTarget,
  isNewTaskShortcutEvent,
} from "@/lib/dynamicIsland/islandKeyboard";

/**
 * Topbar global:
 * - Mobile (<lg): solo la Dynamic Island flotante (absorbe buscador, tema, temporada,
 *   estado, historial, notificaciones, nueva tarea y salir dentro de su Menú / compacto).
 * - Desktop (>=lg): buscador a la izquierda, Dynamic Island al centro, y a la derecha
 *   Disponible (con badge de mutaciones pendientes), Sync ahora, Notificaciones y Nueva tarea
 *   (Tema e Historial viven en el Menú de la isla).
 */
export function GlobalTopbar({ paused, onPause }: React.ComponentProps<typeof SeasonPicker>) {
  const {
    clients,
    tasks,
    resources,
    messages,
    searchQuery,
    setSearchQuery,
    isOffline,
    isBusy,
    toggleBusy,
    pendingMutations,
    syncNow,
    isNewModalOpen,
    setNewModalOpen,
    selectedFlavorId,
  } = useAppStore();
  const aiConn = useAiConnectionStatus(selectedFlavorId);

  const [focused, setFocused] = useState(false);
  const desktopSearchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const editable =
        isEditableKeyboardTarget(e.target) ||
        isEditableKeyboardTarget(document.activeElement);

      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "k") {
        if (editable) return;
        e.preventDefault();
        const isMobile = window.matchMedia("(max-width: 1023.98px)").matches;
        if (isMobile) {
          window.dispatchEvent(new Event(ISLAND_OPEN_SEARCH_EVENT));
        } else {
          desktopSearchRef.current?.focus();
        }
        return;
      }

      if (
        isNewTaskShortcutEvent({
          key: e.key,
          metaKey: e.metaKey,
          ctrlKey: e.ctrlKey,
          altKey: e.altKey,
          repeat: e.repeat,
          defaultPrevented: e.defaultPrevented,
          editableTarget: editable,
          externalModalOpen: isNewModalOpen || hasOpenExternalModal(),
        })
      ) {
        e.preventDefault();
        window.dispatchEvent(new Event(ISLAND_OPEN_NEWTASK_EVENT));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isNewModalOpen]);

  const liveResults = useMemo(
    () => computeLiveSearchResults({ query: searchQuery, clients, tasks, resources, messages }),
    [searchQuery, clients, tasks, resources, messages],
  );

  return (
    <>
      <HeaderMentionToast />
      <header className="global-topbar-bar relative z-50 flex min-w-0 flex-col gap-1.5 border-b-0 pb-0 max-lg:pointer-events-none lg:pointer-events-auto lg:flex-row lg:flex-wrap lg:items-center lg:gap-3 lg:border-b lg:border-[var(--border-subtle)] lg:pb-4">
        <AnimatePresence>
          {isOffline && (
            <motion.div
              key="offline-banner"
              variants={EXPAND_PANEL_VARIANTS}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="pointer-events-auto flex w-full items-center justify-between gap-2 rounded-2xl bg-[#FAD4C0] px-3 py-2 text-xs font-semibold text-[#4A1E05]"
            >
              <span className="inline-flex items-center gap-2">
                <CloudOff className="h-3.5 w-3.5 shrink-0" />
                Conexión inestable detectada — podés seguir enviando y guardando normalmente.
              </span>
            </motion.div>
          )}
          {isBusy && !isOffline && (
            <motion.div
              key="busy-banner"
              variants={EXPAND_PANEL_VARIANTS}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="pointer-events-auto hidden w-full items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-xs font-semibold ui-accent-soft lg:flex"
            >
              <span className="inline-flex items-center gap-2">
                <CircleMinus className="h-3.5 w-3.5 shrink-0 text-[var(--ui-accent-ink)]" />
                Modo Ocupado / En llamada activo · Avisos silenciados y estado visible al equipo.
              </span>
              <motion.button
                type="button"
                transition={MOTION_SPRINGS.snappy}
                onClick={toggleBusy}
                className="min-h-8 shrink-0 cursor-pointer rounded-full bg-[#141413] px-3 text-[11px] font-bold text-white"
              >
                Salir
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Buscador desktop */}
        <div className="relative order-1 hidden w-full min-w-0 lg:block lg:min-w-[200px] lg:max-w-md lg:flex-1">
          <div className="season-search ui-field flex min-h-10 items-center gap-2 rounded-full px-4 py-1.5 transition-colors focus-within:border-[var(--ui-focus)]">
            <span className="flex size-7 shrink-0 items-center justify-center text-[var(--text-muted)]">
              <Search className="h-4 w-4" />
            </span>
            <input
              ref={desktopSearchRef}
              type="text"
              value={searchQuery}
              onFocus={() => setFocused(true)}
              onBlur={() => setTimeout(() => setFocused(false), 180)}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar clientes, tareas, recursos o mensajes..."
              className="season-search-input min-w-0 flex-1 bg-transparent text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:outline-none sm:text-sm"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="cursor-pointer text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <kbd className="hidden items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas-alt)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--text-muted)] xl:inline-flex">
                ⌘K
              </kbd>
            )}
          </div>

          <AnimatePresence>
            {focused && searchQuery.trim().length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={MOTION_SPRINGS.snappy}
                className="global-topbar-search-results absolute left-0 right-0 z-50 mt-2 space-y-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 shadow-[var(--shadow-float)]"
              >
                {liveResults.length === 0 ? (
                  <p className="px-3 py-2.5 text-xs text-[var(--text-muted)]">
                    Sin resultados para &quot;{searchQuery}&quot;
                  </p>
                ) : (
                  liveResults.map((res) => (
                    <Link
                      key={res.id}
                      href={res.href}
                      onClick={() => setFocused(false)}
                      className="flex items-center justify-between gap-3 rounded-xl px-3 py-2 transition-colors hover:bg-[var(--bg-canvas-alt)]"
                    >
                      <span className="truncate text-xs font-bold text-[var(--text-primary)]">
                        {res.title}
                      </span>
                      <span className="ui-accent-soft shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold">
                        {res.group}
                      </span>
                    </Link>
                  ))
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Dynamic Island — en mobile es el único chrome superior; en desktop queda centrada */}
        <div className="pointer-events-auto order-2 flex h-11 w-full max-w-full min-w-0 shrink-0 items-center justify-center overflow-visible lg:min-w-[10rem] lg:flex-1">
          <TodayDynamicIsland seasonPaused={paused} onSeasonPause={onPause} />
        </div>

        {!paused && (
          <div
            aria-hidden="true"
            className="season-ribbon pointer-events-none absolute inset-x-0 bottom-0 hidden h-5 overflow-hidden"
          >
            {[8, 22, 41, 64, 79, 93].map((left, i) => (
              <i key={left} style={{ left: left + "%", animationDelay: -i * 1.7 + "s" }} />
            ))}
          </div>
        )}

        {/* Controles derechos desktop — en mobile permanecen montados en hidden solo para portales de Historial y Avisos */}
        <div className="topbar-action-strip order-3 hidden min-w-0 items-center gap-2 lg:ml-auto lg:flex lg:w-auto lg:flex-wrap lg:justify-end lg:overflow-visible">
          <div className="flex shrink-0 items-center gap-2">
            <motion.button
              type="button"
              transition={MOTION_SPRINGS.snappy}
              onClick={toggleBusy}
              title={
                isBusy
                  ? "Salir de Modo Ocupado / En llamada"
                  : "Activar Modo Ocupado / En llamada (silencia avisos)"
              }
              className={`relative inline-flex min-h-10 min-w-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition-colors ${
                isBusy
                  ? "ui-accent-soft"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
              }`}
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={isBusy ? "busy" : "free"}
                  initial={{ scale: 0.7, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.7, opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="inline-flex items-center justify-center"
                >
                  {isBusy ? (
                    <CircleMinus className="h-3.5 w-3.5 text-[var(--ui-accent-ink)]" />
                  ) : (
                    <CircleCheck className="h-3.5 w-3.5 text-[#22C55E]" />
                  )}
                </motion.span>
              </AnimatePresence>
              <span className="hidden sm:inline">{isBusy ? "En llamada" : "Disponible"}</span>
              {pendingMutations > 0 && (
                <span className="pointer-events-none absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#141413] px-1 text-[10px] font-bold text-white tabular-nums">
                  {pendingMutations > 9 ? "9+" : pendingMutations}
                </span>
              )}
            </motion.button>

            {pendingMutations > 0 && (
              <motion.button
                type="button"
                transition={MOTION_SPRINGS.snappy}
                onClick={syncNow}
                title="Sincronizar ahora"
                className="flex h-10 min-h-10 w-10 min-w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-canvas-alt)]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </motion.button>
            )}

            <Suspense fallback={null}>
              <ActivityHistoryDrawer triggerClassName="hidden" />
            </Suspense>

            <NotificationCenter />

            {aiConn.connected && (
              <motion.button
                type="button"
                transition={MOTION_SPRINGS.snappy}
                onClick={() =>
                  openAiAgentDrawer({
                    credentialId: aiConn.credentialId ?? undefined,
                    provider: aiConn.provider ?? undefined,
                    modelId: aiConn.modelId ?? undefined,
                    usageLabel: aiConn.usageLabel,
                    autoSend: false,
                  })
                }
                {...edgeLightProps<HTMLButtonElement>()}
                title={`Abrir chat directo con ${aiConn.provider ?? "IA"} (${aiConn.modelId ?? ""})`}
                aria-label="Abrir chat directo de IA"
                className="ai-metal-btn inline-flex min-h-10 min-w-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)]"
              >
                <AiProviderLogo provider={aiConn.provider} className="h-4 w-4" />
                <span className="hidden xl:inline">Chat IA</span>
              </motion.button>
            )}

            <motion.button
              type="button"
              transition={MOTION_SPRINGS.snappy}
              onClick={() => openAiPromptDrawer()}
              {...edgeLightProps<HTMLButtonElement>()}
              title="Abrir Estudio de Prompts IA (cliente actual o cartera)"
              aria-label="Abrir Estudio de Prompts IA"
              className="ui-edge-light inline-flex min-h-10 min-w-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--ui-accent-border)] hover:text-[var(--text-primary)]"
            >
              <BrainCircuit className="h-3.5 w-3.5" style={{ color: "var(--ui-accent-ink)" }} />
              <span className="hidden xl:inline">IA</span>
            </motion.button>
          </div>

          <motion.button data-tour="create"
            type="button"
            transition={MOTION_SPRINGS.snappy}
            onClick={() => setNewModalOpen(true)}
            title="Nueva tarea (atajo: N para tarea rápida)"
            className="season-create ui-action relative inline-flex min-h-10 min-w-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 overflow-hidden rounded-xl border px-3 py-2 text-xs font-semibold"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Nueva tarea</span>
            <kbd className="hidden items-center rounded bg-black/15 px-1 py-0.2 font-mono text-[9.5px] font-bold opacity-85 xl:inline-flex">
              N
            </kbd>
          </motion.button>
        </div>
      </header>
    </>
  );
}
