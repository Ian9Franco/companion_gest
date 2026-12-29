import { describe, expect, it } from "vitest";
import { shouldShowDashboardShowcaseToggle } from "./showcaseViewToggle";

describe("shouldShowDashboardShowcaseToggle", () => {
  it("muestra el toggle en mobile/tablet aunque el showcase esté abierto", () => {
    expect(shouldShowDashboardShowcaseToggle(true, true, true)).toBe(true);
    expect(shouldShowDashboardShowcaseToggle(false, true, true)).toBe(true);
  });

  it("en desktop solo cuando el showcase está cerrado", () => {
    expect(shouldShowDashboardShowcaseToggle(true, false, true)).toBe(false);
    expect(shouldShowDashboardShowcaseToggle(false, false, true)).toBe(true);
  });

  it("oculto sin piezas", () => {
    expect(shouldShowDashboardShowcaseToggle(false, true, false)).toBe(false);
  });
});