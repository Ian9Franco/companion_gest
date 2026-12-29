"use client";

import { islandDragHandle } from "@/lib/dynamicIsland/islandGlass";
import type { IslandGlassTone } from "@/lib/dynamicIsland/islandGlass";
import type { DragControls } from "framer-motion";

type Props = {
  tone: IslandGlassTone;
  reducedMotion: boolean;
  dragControls: DragControls;
  onCollapse: () => void;
};

/**
 * Mango inferior para contraer la isla (arrastrar hacia arriba o toque).
 * Inicia el drag del shell vía `dragControls` — no arrastra el panel desde arriba.
 */
export function IslandCollapseHandle({
  tone,
  reducedMotion,
  dragControls,
  onCollapse,
}: Props) {
  const handleClass = islandDragHandle(tone);

  return (
    <button
      type="button"
      aria-label="Contraer"
      title="Deslizá hacia arriba o tocá para contraer"
      style={{ touchAction: "none" }}
      className="mt-auto flex w-full shrink-0 cursor-pointer flex-col items-center px-3.5 pb-2.5 pt-1.5 touch-manipulation"
      onPointerDown={(e) => {
        if (reducedMotion || e.button !== 0) return;
        e.preventDefault();
        dragControls.start(e);
      }}
      onClick={() => onCollapse()}
    >
      <span
        className={`h-1 w-9 rounded-full transition-[width] duration-200 hover:w-11 ${handleClass}`}
        aria-hidden
      />
    </button>
  );
}