import { describe, expect, it } from "vitest";
import { intersect, placeCard } from "./geometry";
import { COMPANION_TOUR_STEPS } from "./tourSteps";

describe("Tour guiado", () => {
  it("identifica cada paso una sola vez", () => {
    const ids = COMPANION_TOUR_STEPS.map(step => step.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("recorta el foco al área visible sin inventar un objetivo fuera de pantalla", () => {
    const viewport = { left: 0, top: 0, width: 320, height: 568 };
    expect(intersect({ left: -20, top: 540, width: 90, height: 50 }, viewport))
      .toEqual({ left: 0, top: 540, width: 70, height: 28 });
    expect(intersect({ ...viewport, top: 600 }, viewport)).toBeNull();
  });

  it.each([
    [320, 568, 10, 492, 300, 58],
    [390, 844, 15, 16, 360, 48],
    [1366, 768, 20, 100, 68, 480],
    [1366, 768, 1130, 100, 216, 480],
    [768, 360, 60, 145, 650, 44],
    [390, 640, 12, 310, 366, 40],
  ])("ubica la tarjeta sin tapar el control en %i × %i, x=%i", (w, h, left, top, width, height) => {
    const rect = { left, top, width, height };
    const card = { width: Math.min(w - 24, 360), height: 272 };
    const { x, y, maxHeight } = placeCard(rect, { width: w, height: h }, card);
    const bottom = y + Math.min(card.height, maxHeight);
    expect(x).toBeGreaterThanOrEqual(12);
    expect(y).toBeGreaterThanOrEqual(12);
    expect(x + card.width).toBeLessThanOrEqual(w - 12);
    expect(bottom).toBeLessThanOrEqual(h - 12);
    expect(bottom < top || y > top + height || x + card.width < left || x > left + width).toBe(true);
  });
});
