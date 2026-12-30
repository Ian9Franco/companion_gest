import { describe, expect, it } from "vitest";
import { shouldShowDashboardShowcaseToggle } from "./showcaseViewToggle";

describe("shouldShowDashboardShowcaseToggle", () => {
  it("muestra el toggle en mobile/tablet aunque el showcase esté abierto", () => {
    expect(shouldShowDashboardShowcaseToggle(true, true, true)).toBe(true);
    expect(shouldShowDashboardShowcaseToggle(false, true, true)).toBe(true);
  });

  it("en desktop también permanece visible cuando el showcase está abierto", () => {
    expect(shouldShowDashboardShowcaseToggle(true, false, true)).toBe(true);
    expect(shouldShowDashboardShowcaseToggle(false, false, true)).toBe(true);
  });

  it("oculto sin piezas", () => {
    expect(shouldShowDashboardShowcaseToggle(false, true, false)).toBe(false);
    expect(shouldShowDashboardShowcaseToggle(true, false, false)).toBe(false);
  });
});