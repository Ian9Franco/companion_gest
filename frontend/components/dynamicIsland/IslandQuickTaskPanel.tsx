"use client";

import { ClipboardPlus, LayoutGrid } from "lucide-react";
import { NEWTASK_PANEL_ID } from "@/lib/dynamicIsland/islandConstants";
import type { UseIslandStateReturn } from "@/lib/dynamicIsland/useIslandState";
import { IslandExpandedPanel } from "./IslandExpandedPanel";
import type { IslandUi } from "./islandUiClasses";

type Props = {
  ui: IslandUi;
  state: UseIslandStateReturn;
  contentVariants: ReturnType<
    typeof import("@/lib/dynamicIsland/islandContentVariants").islandContentVariants
  >;
};

export function IslandQuickTaskPanel({ ui, state, contentVariants }: Props) {
  const { textPrimary, muted, inset, ghost, kbd, focusRing } = ui;
  const {
    quickTitle,
    setQuickTitle,
    collapseIsland,
    setMode,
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
      icon={<ClipboardPlus className="size-4" aria-hidden />}
      subtitle="Queda asignada a vos, para hoy"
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
      <form onSubmit={handleQuickCreate} className="space-y-3">
        <input
          autoFocus
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          placeholder="¿Qué hay que hacer?"
          aria-label="Título de la tarea"
          className={`w-full rounded-2xl px-3.5 py-3.5 text-sm ${inset} ${textPrimary} placeholder:text-[var(--text-sidebar-muted)] placeholder:opacity-70 focus:outline-none`}
        />
        <div className="flex gap-2">
          <button
            type="submit"
            disabled={!quickTitle.trim()}
            className={`ui-accent min-h-11 flex-1 cursor-pointer rounded-xl px-3 py-2.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-45 ${focusRing}`}
          >
            Crear para hoy
          </button>
          <button
            type="button"
            onClick={() => {
              collapseIsland();
              setNewModalOpen(true);
            }}
            className={`min-h-11 cursor-pointer rounded-xl px-3 py-2.5 text-xs font-bold touch-manipulation ${ghost} ${focusRing}`}
          >
            Formulario completo
          </button>
        </div>
      </form>
      <p className={`flex flex-wrap items-center gap-1.5 text-[11px] leading-relaxed ${muted}`}>
        <span>Tocá</span>
        <kbd className={kbd}>Enter</kbd>
        <span>para guardar rápido o</span>
        <kbd className={kbd}>N</kbd>
        <span>en desktop para abrir desde cualquier vista.</span>
      </p>
    </IslandExpandedPanel>
  );
}
