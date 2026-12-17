"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  CircleCheck,
  CircleMinus,
  CloudOff,
  LogOut,
  Moon,
  Plus,
  Megaphone,
  RefreshCw,
  Search,
  Sun,
  Sunset,
  X,
} from "lucide-react";
import { useMetaSyncOptional } from "@/components/meta/MetaSyncProvider";
import { ThemePreference, useAppStore } from "@/lib/store";
import { EXPAND_PANEL_VARIANTS, MOTION_SPRINGS } from "@/lib/motion/presets";
import { SeasonPicker } from "./SeasonPicker";
import { NotificationCenter } from "./NotificationCenter";
import { ActivityHistoryDrawer } from "./ActivityHistoryDrawer";
import { HeaderMentionToast } from "./HeaderMentionToast";
import { TodayDynamicIsland } from "@/components/dashboard/TodayDynamicIsland";

/**
 * Topbar global limpia: solo el buscador (sin barra de tabs extra)
 * + tema horario, modo ocupado/en llamada, historial por sección, notificaciones y "+ Nueva tarea".
 */
export function GlobalTopbar({ paused, onPause }: React.ComponentProps<typeof SeasonPicker>) {
  const {
    clients,
    tasks,
    resources,
    messages,
    searchQuery,
    setSearchQuery,
    themePreference,
    resolvedTheme,
    setThemePreference,
    isOffline,
    isBusy,
    toggleBusy,
    pendingMutations,
    syncNow,
    setNewModalOpen,
    logout,
  } = useAppStore();

  const [focused, setFocused] = useState(false);
  const pathname = usePathname();
  const metaSync = useMetaSyncOptional();
  const metaSyncRunning = metaSync?.displayProgress.status === "running";
  const metaSyncDisabled =
    metaSyncRunning || Boolean(metaSync?.teamSyncBlocked) || metaSync?.loadingLinks;
  const showMetaGlobalSync = (metaSync?.linkedCount ?? 0) > 0;

  const cycleTheme = () => {
    const order: ThemePreference[] = ["auto", "morning", "afternoon", "night"];
    const next = order[(order.indexOf(themePreference) + 1) % order.length];
    setThemePreference(next);
  };

  const ThemeIcon =
    resolvedTheme === "night"
      ? Moon
      : resolvedTheme === "afternoon"
      ? Sunset
      : Sun;

  const liveResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];

    const results: { id: string; group: string; title: string; href: string }[] =
      [];

    const archivedIds = new Set(clients.filter((client) => client.archivedAt).map((client) => client.id));
    clients
      .filter(
        (c) =>
          !c.archivedAt &&
          (c.name.toLowerCase().includes(q) ||
          c.industryCategory.toLowerCase().includes(q))
      )
      .slice(0, 4)
      .forEach((c) =>
        results.push({
          id: `c-${c.id}`,
          group: "Cliente",
          title: `${c.name} · ${c.industryCategory}`,
          href: `/clients/${c.id}`,
        })
      );

    tasks
      .filter(
        (t) =>
          t.status !== "finalizada" &&
          !archivedIds.has(t.clientId) &&
          (t.title.toLowerCase().includes(q) ||
          t.contentType.toLowerCase().includes(q))
      )
      .slice(0, 4)
      .forEach((t) =>
        results.push({
          id: `t-${t.id}`,
          group: "Tarea",
          title: `${t.title} (${t.contentType})`,
          href: `/tasks?task=${encodeURIComponent(t.id)}`,
        })
      );

    resources
      .filter(
        (r) =>
          (!r.clientId || !archivedIds.has(r.clientId)) &&
          (r.title.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q))
      )
      .slice(0, 3)
      .forEach((r) =>
        results.push({
          id: `r-${r.id}`,
          group: "Recurso",
          title: r.title,
          href: "/resources",
        })
      );

    messages
      .filter((m) => m.content.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((m) =>
        results.push({
          id: `m-${m.id}`,
          group: "Mensaje",
          title: m.content,
          href: "/team",
        })
      );

    return results;
  }, [searchQuery, clients, tasks, resources, messages]);

  return (
    <>
      <HeaderMentionToast />
      <header className="relative z-50 flex flex-col gap-2 pb-4 border-b border-[var(--border-subtle)] lg:flex-row lg:flex-wrap lg:items-center lg:gap-3 min-w-0">
      <AnimatePresence>
        {isOffline && (
          <motion.div
            key="offline-banner"
            variants={EXPAND_PANEL_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="w-full flex items-center justify-between gap-2 rounded-2xl bg-[#FAD4C0] px-3 py-2 text-xs font-semibold text-[#4A1E05]"
          >
            <span className="inline-flex items-center gap-2">
              <CloudOff className="w-3.5 h-3.5 shrink-0" />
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
            className="w-full flex items-center justify-between gap-2 rounded-2xl ui-accent-soft border px-3 py-2 text-xs font-semibold"
          >
            <span className="inline-flex items-center gap-2">
              <CircleMinus className="w-3.5 h-3.5 shrink-0 text-[var(--ui-accent-ink)]" />
              Modo Ocupado / En llamada activo · Avisos silenciados y estado visible al equipo.
            </span>
            <motion.button
              type="button"
              transition={MOTION_SPRINGS.snappy}
              onClick={toggleBusy}
              className="min-h-8 shrink-0 rounded-full bg-[#141413] text-white px-3 text-[11px] font-bold cursor-pointer"
            >
              Salir
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Buscador — fila superior en móvil */}
      <div className="relative order-1 w-full min-w-0 lg:flex-1 lg:min-w-[200px] lg:max-w-md">
        <div className="season-search ui-field flex min-h-10 items-center gap-2 rounded-2xl px-3 py-1.5 focus-within:border-[var(--ui-focus)] transition-colors">
          <span className="w-7 h-7 rounded-lg ui-accent flex items-center justify-center shrink-0">
            <Search className="w-3.5 h-3.5" />
          </span>
          <input
            type="text"
            value={searchQuery}
            onFocus={() => setFocused(true)}
            onBlur={() => setTimeout(() => setFocused(false), 180)}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar clientes, tareas, recursos o mensajes..."
            className="flex-1 min-w-0 bg-transparent text-base sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <AnimatePresence>
          {focused && searchQuery.trim().length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              transition={MOTION_SPRINGS.snappy}
              className="absolute left-0 right-0 mt-2 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-2 shadow-[var(--shadow-float)] z-50 space-y-1"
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
                    className="flex items-center justify-between gap-3 rounded-xl px-3 py-2 hover:bg-[var(--bg-canvas-alt)] transition-colors"
                  >
                    <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                      {res.title}
                    </span>
                    <span className="rounded-md ui-accent-soft px-2 py-0.5 text-[10px] font-bold shrink-0">
                      {res.group}
                    </span>
                  </Link>
                ))
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Dynamic Island — visible en móvil y desktop */}
      <div className="order-2 flex w-full min-w-0 max-w-full justify-center overflow-visible lg:flex-1 lg:min-w-[10rem]">
        <TodayDynamicIsland key={pathname ?? "/"} />
      </div>

      {!paused && (
        <div aria-hidden="true" className="season-ribbon pointer-events-none absolute inset-x-0 bottom-0 hidden h-5 overflow-hidden">
          {[8, 22, 41, 64, 79, 93].map((left, i) => (
            <i key={left} style={{ left: left + "%", animationDelay: -i * 1.7 + "s" }} />
          ))}
        </div>
      )}
      {/* Controles derechos — en móvil: fila equilibrada; en sm+: alineación clásica a la derecha */}
      <div className="topbar-action-strip order-3 flex w-full min-w-0 flex-nowrap items-center justify-evenly gap-1 overflow-x-auto [scrollbar-width:none] lg:order-3 lg:w-auto lg:ml-auto lg:flex-wrap lg:justify-end lg:gap-2 lg:overflow-visible">
        {showMetaGlobalSync && metaSync && (
          <motion.button
            type="button"
            transition={MOTION_SPRINGS.snappy}
            onClick={() => void metaSync.syncAllLinked()}
            disabled={metaSyncDisabled}
            title={
              metaSync?.teamSyncBlockedMessage ||
              "Sincronizar todas las cuentas Meta del flavor"
            }
            aria-label="Sincronizar Meta"
            className="shrink-0 inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--ui-accent-border)] hover:text-[var(--ui-accent-ink)] transition-colors cursor-pointer disabled:opacity-45"
          >
            <Megaphone className={`w-3.5 h-3.5 ${metaSyncRunning ? "animate-pulse" : ""}`} />
          </motion.button>
        )}

        <SeasonPicker paused={paused} onPause={onPause} />
        <motion.button
          type="button"
          transition={MOTION_SPRINGS.snappy}
          onClick={cycleTheme}
          title={`Tema: ${themePreference === "auto" ? `Automático (${resolvedTheme})` : themePreference}`}
          className="shrink-0 inline-flex min-h-10 min-w-10 items-center justify-center gap-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2.5 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={resolvedTheme}
              initial={{ rotate: -40, opacity: 0, scale: 0.7 }}
              animate={{ rotate: 0, opacity: 1, scale: 1 }}
              exit={{ rotate: 40, opacity: 0, scale: 0.7 }}
              transition={{ duration: 0.18 }}
              className="inline-flex items-center justify-center"
            >
              <ThemeIcon className="w-3.5 h-3.5 text-[var(--ui-accent-ink)]" />
            </motion.span>
          </AnimatePresence>
          <span className="hidden xl:inline capitalize">
            {themePreference === "auto"
              ? resolvedTheme === "morning"
                ? "Auto · Mañana"
                : resolvedTheme === "afternoon"
                ? "Auto · Tarde"
                : "Auto · Noche"
              : themePreference === "morning"
              ? "Mañana"
              : themePreference === "afternoon"
              ? "Tarde"
              : "Noche"}
          </span>
        </motion.button>

        <motion.button
          type="button"
          initial="rest"
          whileHover="hover"
          whileTap="tap"
          variants={{
            rest: { scale: 1 },
            hover: { scale: 1.06 },
            tap: { scale: 0.92 },
          }}
          transition={MOTION_SPRINGS.snappy}
          onClick={logout}
          title="Cerrar sesión"
          aria-label="Cerrar sesión"
          className="lg:hidden shrink-0 inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2.5 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:border-[#EF4444]/50 hover:bg-[#EF4444]/10 hover:text-[#EF4444] transition-colors cursor-pointer overflow-hidden"
        >
          <motion.span
            variants={{
              rest: { x: 0 },
              hover: { x: 2 },
              tap: { x: 3 },
            }}
            transition={MOTION_SPRINGS.snappy}
            className="inline-flex items-center justify-center"
          >
            <LogOut className="w-3.5 h-3.5" />
          </motion.span>
        </motion.button>

        <motion.button
          type="button"
          transition={MOTION_SPRINGS.snappy}
          onClick={toggleBusy}
          title={
            isBusy
              ? "Salir de Modo Ocupado / En llamada"
              : "Activar Modo Ocupado / En llamada (silencia avisos)"
          }
          className={`relative shrink-0 inline-flex min-h-10 min-w-10 items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold border transition-colors cursor-pointer ${
            isBusy
              ? "ui-accent-soft"
              : "bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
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
                <CircleMinus className="w-3.5 h-3.5 text-[var(--ui-accent-ink)]" />
              ) : (
                <CircleCheck className="w-3.5 h-3.5 text-[#22C55E]" />
              )}
            </motion.span>
          </AnimatePresence>
          <span className="hidden sm:inline">
            {isBusy ? "En llamada" : "Disponible"}
          </span>
          {pendingMutations > 0 && (
            <span className="absolute -top-1 -right-1 min-w-4 h-4 rounded-full bg-[#141413] text-white px-1 text-[10px] font-bold flex items-center justify-center tabular-nums pointer-events-none">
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
            className="shrink-0 min-w-10 min-h-10 w-10 h-10 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-canvas-alt)] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </motion.button>
        )}

        <Suspense fallback={<div className="w-9 h-9" />}>
          <ActivityHistoryDrawer />
        </Suspense>

        <NotificationCenter />

        <motion.button
          type="button"
          transition={MOTION_SPRINGS.snappy}
          onClick={() => setNewModalOpen(true)}
          className="season-create relative shrink-0 inline-flex min-h-10 min-w-10 items-center justify-center gap-1.5 ui-action rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer overflow-hidden"
        >
          <Plus className="w-3.5 h-3.5" />
          <span className="max-[440px]:sr-only">Nueva tarea</span>
        </motion.button>
      </div>
    </header>
    </>
  );
}
