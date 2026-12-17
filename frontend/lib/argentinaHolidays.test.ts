import { describe, expect, it } from "vitest";
import {
  easterSundayYear,
  getArgentineHoliday,
  isArgentineHoliday,
} from "./argentinaHolidays";

describe("getArgentineHoliday", () => {
  it("returns key 2026 official holidays", () => {
    expect(getArgentineHoliday("2026-01-01")).toMatchObject({
      name: "Año Nuevo",
      kind: "inamovible",
    });
    expect(getArgentineHoliday("2026-02-16")?.name).toBe("Carnaval");
    expect(getArgentineHoliday("2026-03-23")?.kind).toBe("puente");
    expect(getArgentineHoliday("2026-06-15")?.kind).toBe("trasladable");
    expect(getArgentineHoliday("2026-12-25")?.name).toBe("Navidad");
  });

  it("returns key 2027 official holidays", () => {
    expect(getArgentineHoliday("2027-02-08")?.name).toBe("Carnaval");
    expect(getArgentineHoliday("2027-03-26")?.name).toBe("Viernes Santo");
    expect(getArgentineHoliday("2027-06-21")?.kind).toBe("trasladable");
    expect(getArgentineHoliday("2027-08-16")?.name).toContain("San Martín");
  });

  it("returns null on regular workdays", () => {
    expect(getArgentineHoliday("2026-03-10")).toBeNull();
    expect(isArgentineHoliday("2027-07-15")).toBe(false);
  });

  it("accepts Date instances", () => {
    const d = new Date(2026, 4, 25);
    expect(getArgentineHoliday(d)?.name).toBe("Día de la Revolución de Mayo");
  });

  it("computes fallback-year movable holidays from Easter", () => {
    expect(easterSundayYear(2028)).toBe("2028-04-16");
    expect(getArgentineHoliday("2028-04-14")?.name).toBe("Viernes Santo");
    expect(getArgentineHoliday("2028-02-28")?.name).toBe("Carnaval");
    expect(getArgentineHoliday("2028-05-01")?.kind).toBe("inamovible");
    expect(getArgentineHoliday("2028-11-20")?.kind).toBe("trasladable");
  });
});