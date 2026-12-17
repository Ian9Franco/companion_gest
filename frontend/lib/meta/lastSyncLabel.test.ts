import { describe, expect, it } from "vitest";
import { formatMetaTeamLastSyncLabel } from "./lastSyncLabel";

describe("formatMetaTeamLastSyncLabel", () => {
  const now = new Date("2026-12-17T17:05:00.000Z");

  it("handles missing iso", () => {
    expect(formatMetaTeamLastSyncLabel(null, now)).toBe("Sin sync reciente");
  });

  it("shows minutes ago", () => {
    const iso = new Date("2026-12-17T16:53:00.000Z").toISOString();
    expect(formatMetaTeamLastSyncLabel(iso, now)).toBe("Último sync: hace 12 min (16:53)");
  });
});