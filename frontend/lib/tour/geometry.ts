export type TourRect = { left: number; top: number; width: number; height: number };
export type Size = Pick<TourRect, "width" | "height">;

export function intersect(a: TourRect, b: TourRect): TourRect | null {
  const left = Math.max(a.left, b.left);
  const top = Math.max(a.top, b.top);
  const width = Math.min(a.left + a.width, b.left + b.width) - left;
  const height = Math.min(a.top + a.height, b.top + b.height) - top;
  return width < 8 || height < 8 ? null : { left, top, width, height };
}

export function placeCard(rect: TourRect, viewport: Size, card: Size) {
  const margin = 12;
  const gap = 22;
  const { width, height } = viewport;
  const right = rect.left + rect.width;
  const bottom = rect.top + rect.height;
  const below = height - bottom - gap - margin;
  const above = rect.top - gap - margin;
  const roomRight = width - right - gap - margin;
  const roomLeft = rect.left - gap - margin;
  const centerX = rect.left + (rect.width - card.width) / 2;
  const centerY = rect.top + (rect.height - card.height) / 2;
  const clamp = (v: number, max: number) => Math.max(margin, Math.min(v, max - margin));

  if (Math.max(roomRight, roomLeft) >= card.width &&
      (rect.height > rect.width || Math.max(above, below) < card.height)) {
    return {
      x: roomRight >= roomLeft ? right + gap : rect.left - card.width - gap,
      y: clamp(centerY, height - card.height),
      maxHeight: height - 2 * margin,
    };
  }

  const useBelow = below >= card.height || below >= above;
  const maxHeight = Math.min(height - 2 * margin, Math.max(96, useBelow ? below : above));
  const h = Math.min(maxHeight, card.height);
  return {
    x: clamp(centerX, width - card.width),
    y: clamp(useBelow ? bottom + gap : rect.top - gap - h, height - h),
    maxHeight,
  };
}
