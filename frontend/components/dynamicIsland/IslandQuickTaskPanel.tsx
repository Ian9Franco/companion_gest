"use client";

import { NEWTASK_PANEL_ID } from "@/lib/dynamicIsland/islandConstants";
import type { UseIslandStateReturn } from "@/lib/dynamicIsland/useIslandState";
import { IslandExpandedPanel } from "./IslandExpandedPanel";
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
    reducedMotion,
  } = state;

  return (
    <IslandExpandedPanel
      id={NEWTASK_PANEL_ID}
      panelKey="expanded-newtask"
      ariaLabel="Nueva tarea rápida"
      ui={ui}
      title="Nueva tarea rápida"
      subtitle="Queda asignada a vos, para hoy"
      onCollapse={collapseIsland}
      reducedMotion={Boolean(reducedMotion)}
      contentVariants={contentVariants}
    >
      <form onSubmit={handleQuickCreate} className="space-y-3">
        <input
          autoFocus
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          placeholder="¿Qué hay que hacer?"
          aria-label="Título de la tarea"
          className={`w-full rounded-2xl px-3.5 py-3.5 text-sm ${inset} ${textPrimary} ${tone === "night" ? "placeholder:text-neutral-500" : "placeholder:text-white/50"} focus:outline-none`}
        />
        <div className="flex gap-2">
          <button
            type="submit"
            disabled={!quickTitle.trim()}
            className={`ui-accent flex-1 cursor-pointer rounded-xl px-3 py-3 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-45 ${focusRing}`}
          >
            Crear para hoy
          </button>
          <button
            type="button"
            onClick={() => {
              collapseIsland();
              setNewModalOpen(true);
            }}
            className={`cursor-pointer rounded-xl px-3 py-3 text-xs font-bold touch-manipulation ${ghost} ${focusRing}`}
          >
            Formulario completo
          </button>
        </div>
      </form>
      <p className={`text-[11px] leading-relaxed ${muted}`}>
        Después la podés editar en Tareas con todos los campos.
      </p>
    </IslandExpandedPanel>
  );
}