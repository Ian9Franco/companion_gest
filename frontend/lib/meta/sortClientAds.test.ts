import { describe, expect, it } from "vitest";
import { sortClientAdsByCreatedTime } from "./sortClientAds";
import type { ClientAd } from "@/lib/types";

function ad(id: string, createdTime?: string): ClientAd {
  return {
    id,
    name: id,
    format: "Imagen",
    primaryText: "",
    headline: "",
    cta: "",
    url: "",
    utmParams: "",
    status: "activo",
    createdTime,
  };
}

describe("sortClientAdsByCreatedTime", () => {
  it("orders newest first", () => {
    const sorted = sortClientAdsByCreatedTime(
      [
        ad("old", "2024-01-01T12:00:00+0000"),
        ad("new", "2025-06-01T12:00:00+0000"),
        ad("mid", "2024-06-01T12:00:00+0000"),
      ],
      "newest_first",
    );
    expect(sorted.map((x) => x.id)).toEqual(["new", "mid", "old"]);
  });

  it("puts ads without date last when newest first", () => {
    const sorted = sortClientAdsByCreatedTime([ad("dated", "2025-01-01T00:00:00+0000"), ad("nodate")]);
    expect(sorted[0].id).toBe("dated");
    expect(sorted[1].id).toBe("nodate");
  });
});