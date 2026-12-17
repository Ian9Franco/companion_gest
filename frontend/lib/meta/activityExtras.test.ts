import { describe, expect, it } from "vitest";
import { fieldDiffsFromActivityExtra } from "./activityExtras";

describe("fieldDiffsFromActivityExtra", () => {
  it("parses JSON extra_data status transition", () => {
    const diffs = fieldDiffsFromActivityExtra(
      JSON.stringify({ type: "status", old_value: "PENDING_REVIEW", new_value: "ACTIVE" }),
      "status",
    );
    expect(diffs).toEqual([
      { field: "status", before: "borrador", after: "activo" },
    ]);
  });
});