import { describe, expect, it } from "vitest";
import {
  initialMetaSyncProgress,
  metaSyncPercent,
  reduceMetaSyncProgress,
} from "./metaSyncState";

describe("metaSyncPercent", () => {
  it("returns 0..100", () => {
    expect(metaSyncPercent(0, 8)).toBe(0);
    expect(metaSyncPercent(3, 8)).toBe(38);
    expect(metaSyncPercent(8, 8)).toBe(100);
  });
});

describe("reduceMetaSyncProgress", () => {
  it("tracks a batch through completion", () => {
    let s = initialMetaSyncProgress();
    s = reduceMetaSyncProgress(s, { type: "start_batch", total: 2 });
    expect(s.status).toBe("running");

    s = reduceMetaSyncProgress(s, {
      type: "client_start",
      clientName: "Urbano",
      index: 0,
      total: 2,
    });
    expect(s.currentClientName).toBe("Urbano");

    s = reduceMetaSyncProgress(s, { type: "client_result", ok: true });
    expect(s.completed).toBe(1);
    expect(s.succeededCount).toBe(1);

    s = reduceMetaSyncProgress(s, {
      type: "client_start",
      clientName: "Otro",
      index: 1,
      total: 2,
    });
    s = reduceMetaSyncProgress(s, { type: "client_result", ok: false, cooldown: true });
    expect(s.failedCount).toBe(1);
    expect(s.errorSummary).toMatch(/cooldown/i);

    s = reduceMetaSyncProgress(s, { type: "finish" });
    expect(s.status).toBe("done");
    expect(s.percent).toBe(100);
    expect(s.doneShownAt).toBeTypeOf("number");
  });
});