import { describe, expect, it } from "vitest";
import { matchPlannedPieceToOrganic } from "@/lib/planner/matchOrganicPost";

describe("matchPlannedPieceToOrganic", () => {
  it("auto-verifies on exact permalink match", () => {
    const res = matchPlannedPieceToOrganic(
      {
        id: "p1",
        matchedPermalink: "https://www.instagram.com/p/ABC123/",
      },
      [
        {
          id: "ig-1",
          media_type: "IMAGE",
          permalink: "https://instagram.com/p/ABC123",
        },
      ],
    );
    expect(res.status).toBe("verified");
    expect(res.score).toBe(100);
    expect(res.matchedItem?.id).toBe("ig-1");
  });

  it("suggests (manual confirm) a reel when format, date window, and caption match strongly without exact ID", () => {
    const res = matchPlannedPieceToOrganic(
      {
        id: "p2",
        format: "Reel",
        plannedDate: "2026-12-20T12:00:00Z",
        caption: "Hay regalos que te gustan y otros que te emocionan",
      },
      [
        {
          id: "ig-2",
          media_type: "VIDEO",
          timestamp: "2026-12-20T18:00:00Z",
          caption: "Hay regalos que te gustan. Y otros que te emocionan. Descubrí Ciervo Negro.",
        },
      ],
    );
    expect(res.status).toBe("suggested");
    expect(res.score).toBeGreaterThanOrEqual(80);
  });

  it("suggests (does not auto-verify) a story matching date and format", () => {
    const res = matchPlannedPieceToOrganic(
      {
        id: "p3",
        format: "Historia",
        plannedDate: "2026-12-20T12:00:00Z",
      },
      [
        {
          id: "st-1",
          media_type: "STORY",
          timestamp: "2026-12-20T15:00:00Z",
        },
      ],
    );
    expect(res.status).toBe("suggested");
    expect(res.score).toBe(55);
  });

  it("returns unverified when nothing matches", () => {
    const res = matchPlannedPieceToOrganic(
      {
        id: "p4",
        format: "Carrusel",
        plannedDate: "2026-12-01T12:00:00Z",
        caption: "Lanzamiento de invierno",
      },
      [
        {
          id: "ig-4",
          media_type: "VIDEO",
          timestamp: "2026-12-20T12:00:00Z",
          caption: "Promo navidad 20% OFF",
        },
      ],
    );
    expect(res.status).toBe("unverified");
  });
});
