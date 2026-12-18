"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight, ChevronUp, Search, X } from "lucide-react";
import { computeLiveSearchResults } from "@/lib/search/liveSearchResults";
import { SEARCH_PANEL_ID } from "@/lib/dynamicIsland/islandConstants";
import type { UseIslandStateReturn } from "@/lib/dynamicIsland/useIslandState";
import type { IslandUi } from "./islandUiClasses";

type Props = {
  ui: IslandUi;
  state: UseIslandStateReturn;
  contentVariants: ReturnType<typeof import("@/lib/dynamicIsland/islandContentVariants").islandContentVariants>;
};

export function IslandSearchPanel({ ui, state, contentVariants }: Props) {
  const { textPrimary, muted, inset, ghost, focusRing, tone } = ui;
  const {
    searchQuery,
    setSearchQuery,
    clients,
    tasks,
    resources,
    messages,
    collapseIsland,
  } = state;

  const liveResults = computeLiveSearchResults({
    query: searchQuery,
    clients,
    tasks,
    resources,
    messages,
  });

  return (
    <motion.div
      key="expanded-search"
      id={SEARCH_PANEL_ID}
      role="dialog"
      aria-label="Buscar"
      variants={contentVariants}
      initial="enter"
      animate="center"
      exit="exit"
      data-dynamic-island-panel
      className="flex max-h-[min(34rem,72dvh)] min-w-0 flex-col gap-2 overflow-y-auto overscroll-contain p-4"
    >
      <div className={`flex items-center gap-2 rounded-full px-3 py-1.5 ${inset}`}>
        <Search className={`size-4 shrink-0 ${muted}`} aria-hidden />
        <input
          autoFocus
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Buscar clientes, tareas, recursos o mensajes…"
          aria-label="Buscar en Companion"
          className={`min-w-0 flex-1 bg-transparent text-sm ${textPrimary} ${tone === "night" ? "placeholder:text-neutral-500" : "placeholder:text-white/50"} focus:outline-none`}
        />
        {searchQuery ? (
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            aria-label="Limpiar búsqueda"
            className={`grid size-7 shrink-0 cursor-pointer place-items-center rounded-full touch-manipulation ${ghost} ${focusRing}`}
          >
            <X className="size-3.5" />
          </button>
        ) : null}
        <button
          type="button"
          onClick={collapseIsland}
          aria-label="Cerrar búsqueda"
          title="Cerrar (Esc)"
          className={`grid size-7 shrink-0 cursor-pointer place-items-center rounded-full touch-manipulation ${ghost} ${focusRing}`}
        >
          <ChevronUp className="size-4" />
        </button>
      </div>

      {searchQuery.trim() ? (
        liveResults.length === 0 ? (
          <p className={`px-1 py-2 text-xs ${muted}`}>
            Sin resultados para “{searchQuery.trim()}”.
          </p>
        ) : (
          <ul className="space-y-1 pr-1">
            {liveResults.map((res) => (
              <li key={res.id}>
                <Link
                  href={res.href}
                  onClick={collapseIsland}
                  className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 ${inset} ${focusRing}`}
                >
                  <span className="min-w-0">
                    <span className={`block text-[9px] font-bold uppercase tracking-wider ${muted}`}>
                      {res.group}
                    </span>
                    <span className={`block truncate text-xs font-bold ${textPrimary}`}>
                      {res.title}
                    </span>
                  </span>
                  <ArrowUpRight className={`size-3.5 shrink-0 ${muted}`} />
                </Link>
              </li>
            ))}
          </ul>
        )
      ) : (
        <p className={`px-1 py-1 text-xs ${muted}`}>
          Buscá clientes, tareas, recursos o mensajes del equipo.
        </p>
      )}
    </motion.div>
  );
}