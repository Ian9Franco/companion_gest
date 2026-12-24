"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowUpRight, LayoutGrid, Search, X } from "lucide-react";
import { computeLiveSearchResults } from "@/lib/search/liveSearchResults";
import { SEARCH_PANEL_ID } from "@/lib/dynamicIsland/islandConstants";
import { preloadSectionJs } from "@/lib/sectionPreload";
import type { UseIslandStateReturn } from "@/lib/dynamicIsland/useIslandState";
import { LIST_CONTAINER_VARIANTS, LIST_ITEM_VARIANTS } from "@/lib/motion/presets";
import { IslandExpandedPanel } from "./IslandExpandedPanel";
import type { IslandUi } from "./islandUiClasses";

type Props = {
  ui: IslandUi;
  state: UseIslandStateReturn;
  contentVariants: ReturnType<
    typeof import("@/lib/dynamicIsland/islandContentVariants").islandContentVariants
  >;
};

export function IslandSearchPanel({ ui, state, contentVariants }: Props) {
  const router = useRouter();
  const { textPrimary, muted, faint, inset, ghost, kbd, focusRing } = ui;
  const {
    searchQuery,
    setSearchQuery,
    clients,
    tasks,
    resources,
    messages,
    collapseIsland,
    setMode,
    reducedMotion,
  } = state;

  const liveResults = useMemo(
    () =>
      computeLiveSearchResults({
        query: searchQuery,
        clients,
        tasks,
        resources,
        messages,
      }),
    [searchQuery, clients, tasks, resources, messages],
  );

  const groupedResults = useMemo(() => {
    const groups = new Map<string, typeof liveResults>();
    for (const item of liveResults) {
      const bucket = groups.get(item.group) ?? [];
      bucket.push(item);
      groups.set(item.group, bucket);
    }
    return Array.from(groups.entries());
  }, [liveResults]);

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && liveResults[0]) {
      e.preventDefault();
      const first = liveResults[0];
      collapseIsland();
      preloadSectionJs(first.href);
      router.push(first.href);
    }
  };

  return (
    <IslandExpandedPanel
      id={SEARCH_PANEL_ID}
      panelKey="expanded-search"
      ariaLabel="Buscar"
      ui={ui}
      title="Buscar"
      icon={<Search className="size-4" aria-hidden />}
      subtitle="Clientes, tareas, recursos o mensajes"
      onCollapse={collapseIsland}
      reducedMotion={Boolean(reducedMotion)}
      contentVariants={contentVariants}
      trailing={
        <button
          type="button"
          onClick={() => setMode("menu")}
          aria-label="Volver al menú"
          title="Menú"
          className={`inline-flex size-9 cursor-pointer items-center justify-center rounded-full touch-manipulation lg:hidden ${ghost} ${focusRing}`}
        >
          <LayoutGrid className="size-4" aria-hidden />
        </button>
      }
    >
      <div className={`flex items-center gap-2 rounded-2xl px-3.5 py-2.5 ${inset}`}>
        <Search className={`size-4 shrink-0 ${muted}`} aria-hidden />
        <input
          autoFocus
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={handleSearchKeyDown}
          placeholder="Escribí para buscar…"
          aria-label="Buscar en Companion"
          className={`min-w-0 flex-1 bg-transparent text-sm ${textPrimary} placeholder:text-[var(--text-sidebar-muted)] placeholder:opacity-70 focus:outline-none`}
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
          <div className={`rounded-2xl px-3.5 py-3 text-xs ${inset} ${muted}`}>
            Sin resultados para “{searchQuery.trim()}”.
          </div>
        ) : (
          <motion.div
            variants={LIST_CONTAINER_VARIANTS}
            initial="hidden"
            animate="visible"
            className="space-y-2.5 pr-0.5"
          >
            {groupedResults.map(([groupName, items]) => (
              <div key={groupName} className="space-y-1">
                <p
                  className={`px-1 text-[9.5px] font-extrabold uppercase tracking-wider ${faint}`}
                >
                  {groupName}
                </p>
                <ul className="space-y-1">
                  {items.map((res) => (
                    <motion.li key={res.id} variants={LIST_ITEM_VARIANTS}>
                      <Link
                        href={res.href}
                        onClick={() => {
                          preloadSectionJs(res.href);
                          collapseIsland();
                        }}
                        className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 transition-colors ${inset} ${focusRing}`}
                      >
                        <span className={`block min-w-0 truncate text-xs font-bold ${textPrimary}`}>
                          {res.title}
                        </span>
                        <ArrowUpRight className={`size-3.5 shrink-0 ${muted}`} aria-hidden />
                      </Link>
                    </motion.li>
                  ))}
                </ul>
              </div>
            ))}
          </motion.div>
        )
      ) : (
        <p className={`flex flex-wrap items-center gap-1.5 px-1 py-1 text-xs leading-relaxed ${muted}`}>
          <span>Atajos:</span>
          <kbd className={kbd}>⌘/Ctrl+K</kbd>
          <span>buscar ·</span>
          <kbd className={kbd}>Enter</kbd>
          <span>abrir primero ·</span>
          <kbd className={kbd}>N</kbd>
          <span>nueva tarea</span>
        </p>
      )}
    </IslandExpandedPanel>
  );
}
