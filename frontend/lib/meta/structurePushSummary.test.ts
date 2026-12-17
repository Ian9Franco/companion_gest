import { describe, expect, it } from "vitest";
import { buildMetaStructurePushSummary } from "./structurePushSummary";

describe("buildMetaStructurePushSummary", () => {
  it("formats a single change", () => {
    expect(
      buildMetaStructurePushSummary(1, [
        { entity_name: "Campaña verano", change_kind: "changed" },
      ])
    ).toBe("1 cambio: Modificado · Campaña verano");
  });

  it("formats multiple changes", () => {
    expect(
      buildMetaStructurePushSummary(3, [
        { entity_name: "A", change_kind: "added" },
        { entity_name: "B", change_kind: "added" },
      ])
    ).toBe("3 cambios nuevos en Meta Ads");
  });
});