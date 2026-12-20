import { describe, expect, it } from "vitest";
import { argentinaSeasonAt, resolveActiveSeasonAt } from "@/lib/seasonal/calendar";

describe("Argentina seasons calendar", () => {
  it("maps Southern Hemisphere seasons accurately", () => {
    expect(argentinaSeasonAt(new Date(2026, 0, 15))).toBe("summer");
    expect(argentinaSeasonAt(new Date(2026, 3, 15))).toBe("autumn");
    expect(argentinaSeasonAt(new Date(2026, 6, 15))).toBe("winter");
    expect(argentinaSeasonAt(new Date(2026, 9, 15))).toBe("spring");
    expect(argentinaSeasonAt(new Date(2026, 11, 21))).toBe("summer");
  });

  it("prioritizes special holiday events over regular seasons", () => {
    expect(resolveActiveSeasonAt(new Date(2026, 11, 25))).toBe("doomsday-christmas");
    expect(resolveActiveSeasonAt(new Date(2027, 0, 1))).toBe("new-year");
    expect(resolveActiveSeasonAt(new Date(2026, 7, 10))).toBe("winter");
  });
});
