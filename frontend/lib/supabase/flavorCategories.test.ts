import { describe, expect, it } from "vitest";
import {
  localFlavorCategoriesToMigrate,
  mergeFlavorCategoryRows,
  normalizeCategoryNameKey,
} from "./workspace";
import { INDUSTRY_CATEGORIES, RESOURCE_CATEGORIES } from "@/lib/types";

describe("normalizeCategoryNameKey", () => {
  it("trims and lowercases", () => {
    expect(normalizeCategoryNameKey("  Meta Ads ")).toBe("meta ads");
  });
});

describe("mergeFlavorCategoryRows", () => {
  it("includes defaults plus remote custom rows", () => {
    const merged = mergeFlavorCategoryRows([
      { kind: "industry", name: "Gastronomía" },
      { kind: "industry", name: "Rubro Custom" },
      { kind: "resource", name: "Tips" },
    ]);
    expect(merged.industry).toContain("Gastronomía");
    expect(merged.industry).toContain("Rubro Custom");
    expect(merged.resource).toEqual(expect.arrayContaining([...RESOURCE_CATEGORIES]));
  });
});

describe("localFlavorCategoriesToMigrate", () => {
  it("skips defaults and names already on the server", () => {
    const remote = [...INDUSTRY_CATEGORIES, "Rubro Remoto"];
    const local = [...INDUSTRY_CATEGORIES, " Rubro Remoto ", "Nuevo Rubro", "gastronomía"];
    const pending = localFlavorCategoriesToMigrate(local, remote, INDUSTRY_CATEGORIES);
    expect(pending).toEqual(["Nuevo Rubro"]);
  });
});