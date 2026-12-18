"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight, Search, X } from "lucide-react";
import { computeLiveSearchResults } from "@/lib/search/liveSearchResults";
import { SEARCH_PANEL_ID } from "@/lib/dynamicIsland/islandConstants";
import type { UseIslandStateReturn } from "@/lib/dynamicIsland/useIslandState";
import { LIST_CONTAINER_VARIANTS, LIST_ITEM_VARIANTS } from "@/lib/motion/presets";
import { IslandExpandedPanel } from "./IslandExpandedPanel";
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
    reducedMotion,
  } = state;

  const liveResults = computeLiveSearchResults({
    query: searchQuery,
    clients,
    tasks,
    resources,
    messages,
  });

  return (
    <IslandExpandedPanel
      id={SEARCH_PANEL_ID}
      panelKey="expanded-search"
      ariaLabel="Buscar"
      ui={ui}
      title="Buscar"
      subtitle="Clientes, tareas, recursos o mensajes"
      onCollapse={collapseIsland}
      reducedMotion={Boolean(reducedMotion)}
      contentVariants={contentVariants}
    >
      <div className={`flex items-center gap-2 rounded-2xl px-3.5 py-2 ${inset}`}>
        <Search className={`size-4 shrink-0 ${muted}`} aria-hidden />
        <input
          autoFocus
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Escribí para buscar…"
          aria-label="Buscar en Companion"
          className={`min-w-0 flex-1 bg-transparent text-sm ${textPrimary} ${tone === "night" ? "placeholder:text-neutral-500" : "placeholder:text-white/50"} focus:outline-none`}
        />
        {searchQuery ? (
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            aria-label="Limpiar búsqueda"
            className={`grid size-8 shrink-0 cursor-pointer place-items-center rounded-full touch-manipulation ${ghost} ${focusRing}`}
          >
            <X className="size-3.5" />
          </button>
        ) : null}
      </div>

      {searchQuery.trim() ? (
        liveResults.length === 0 ? (
          <p className={`px-1 py-2 text-xs ${muted}`}>
            Sin resultados para “{searchQuery.trim()}”.
          </p>
        ) : (
          <motion.ul
            variants={LIST_CONTAINER_VARIANTS}
            initial="hidden"
            animate="visible"
            className="space-y-1 pr-0.5"
          >
            {liveResults.map((res) => (
              <motion.li key={res.id} variants={LIST_ITEM_VARIANTS}>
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
              </motion.li>
            ))}
          </motion.ul>
        )
      ) : (
        <p className={`px-1 py-1 text-xs leading-relaxed ${muted}`}>
          Tip: <kbd className="font-mono text-[10px] opacity-80">Ctrl+K</kbd> en desktop o el ícono de
          lupa en mobile.
        </p>
      )}
    </IslandExpandedPanel>
  );
}