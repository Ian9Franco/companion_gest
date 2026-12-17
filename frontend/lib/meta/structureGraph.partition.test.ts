import { describe, expect, it } from "vitest";
import { partitionStructureAds, type MetaAdRow } from "@/lib/meta/structureGraph";

describe("partitionStructureAds", () => {
  it("keeps active ads in structure and routes issues to alerts", () => {
    const rows: MetaAdRow[] = [
      { id: "1", effective_status: "ACTIVE" },
      { id: "2", effective_status: "DISAPPROVED" },
      { id: "3", effective_status: "PAUSED" },
    ];
    const { activeAds, alertAds } = partitionStructureAds(rows);
    expect(activeAds.map((a) => a.id)).toEqual(["1"]);
    expect(alertAds.map((a) => a.id)).toEqual(["2"]);
  });
});