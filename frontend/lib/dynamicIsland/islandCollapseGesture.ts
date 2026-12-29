export const ISLAND_COLLAPSE_DRAG_PX = 40;
export const ISLAND_COLLAPSE_UPWARD_VELOCITY = 360;

/** Colapsar al arrastrar hacia arriba (offset Y negativo) o flick rápido hacia arriba. */
export function shouldCollapseIslandByDrag(offsetY: number, velocityY: number): boolean {
  return (
    offsetY < -ISLAND_COLLAPSE_DRAG_PX || velocityY < -ISLAND_COLLAPSE_UPWARD_VELOCITY
  );
}