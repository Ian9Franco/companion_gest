"use client";

import { motion } from "framer-motion";
import { ChevronUp } from "lucide-react";
import { NEWTASK_PANEL_ID } from "@/lib/dynamicIsland/islandConstants";
import type { UseIslandStateReturn } from "@/lib/dynamicIsland/useIslandState";
import type { IslandUi } from "./islandUiClasses";

type Props = {
  ui: IslandUi;
  state: UseIslandStateReturn;
  contentVariants: ReturnType<typeof import("@/lib/dynamicIsland/islandContentVariants").islandContentVariants>;
};

export function IslandQuickTaskPanel({ ui, state, contentVariants }: Props) {
  const { textPrimary, muted, inset, ghost, focusRing, tone } = ui;
  const {
    quickTitle,
    setQuickTitle,
    collapseIsland,
    setNewModalOpen,
    handleQuickCreate,
  } = state;

  return (
    <motion.div
      key="expanded-newtask"
      id={NEWTASK_PANEL_ID}
      role="dialog"
      aria-label="Nueva tarea rápida"
      variants={contentVariants}
      initial="enter"
      animate="center"
      exit="exit"
      data-dynamic-island-panel
      className="flex max-h-[min(34rem,72dvh)] min-w-0 flex-col gap-3 overflow-y-auto overscroll-contain p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <p className={`text-sm font-extrabold ${textPrimary}`}>Nueva tarea rápida</p>
        <button
          type="button"
          onClick={collapseIsland}
          aria-label="Cerrar"
          title="Cerrar (Esc)"
          className={`grid size-8 shrink-0 cursor-pointer place-items-center rounded-full touch-manipulation ${ghost} ${focusRing}`}
        >
          <ChevronUp className="size-4" />
        </button>
      </div>
      <form onSubmit={handleQuickCreate} className="space-y-2">
        <input
          autoFocus
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          placeholder="¿Qué hay que hacer?"
          aria-label="Título de la tarea"
          className={`w-full rounded-2xl px-3.5 py-3 text-sm ${inset} ${textPrimary} ${tone === "night" ? "placeholder:text-neutral-500" : "placeholder:text-white/50"} focus:outline-none`}
        />
        <div className="flex gap-2">
          <button
            type="submit"
            disabled={!quickTitle.trim()}
            className={`ui-accent flex-1 cursor-pointer rounded-xl px-3 py-2.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-45 ${focusRing}`}
          >
            Crear para hoy
          </button>
          <button
            type="button"
            onClick={() => {
              collapseIsland();
              setNewModalOpen(true);
            }}
            className={`cursor-pointer rounded-xl px-3 py-2.5 text-xs font-bold touch-manipulation ${ghost} ${focusRing}`}
          >
            Formulario completo
          </button>
        </div>
      </form>
      <p className={`text-[11px] ${muted}`}>
        Queda asignada a vos, para hoy. Después la editás en Tareas.
      </p>
    </motion.div>
  );
}