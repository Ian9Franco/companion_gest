import { describe, expect, it } from "vitest";
import { detectClientConversionFocus } from "./clientConversionFocus";
import type { Client } from "@/lib/types";

function makeClient(partial: Partial<Client>): Pick<Client, "name" | "industryCategory" | "websiteUrl" | "dossier"> {
  return {
    name: "Cliente",
    industryCategory: "Otros",
    websiteUrl: undefined,
    dossier: {
      activeCampaigns: [],
    } as unknown as Client["dossier"],
    ...partial,
  };
}

describe("detectClientConversionFocus", () => {
  it("identifies ecommerce via Tiendanube integration", () => {
    const focus = detectClientConversionFocus(
      makeClient({
        industryCategory: "Indumentaria",
        dossier: {
          integrations: { tiendanubeStoreId: "12345" },
          activeCampaigns: [],
        } as unknown as Client["dossier"],
      }),
      { purchases: 12, leads: 0, messages: 2, roas: 3.4, purchaseValue: 500000 },
    );
    expect(focus.key).toBe("ecommerce");
  });

  it("identifies leads/formularios when leads dominate", () => {
    const focus = detectClientConversionFocus(
      makeClient({ industryCategory: "Propiedades" }),
      { purchases: 0, leads: 18, messages: 3, roas: null, purchaseValue: 0 },
    );
    expect(focus.key).toBe("leads");
  });

  it("identifies reservas for gastronomy/clubs with messages", () => {
    const focus = detectClientConversionFocus(
      makeClient({ name: "Mamba Club", industryCategory: "Gastronomía" }),
      { purchases: 2, leads: 0, messages: 25, roas: 1.5, purchaseValue: 40000 },
    );
    expect(focus.key).toBe("reservas");
  });

  it("falls back to trafico when no conversions exist", () => {
    const focus = detectClientConversionFocus(
      makeClient({ industryCategory: "Otros" }),
      { purchases: 0, leads: 0, messages: 0, roas: null, purchaseValue: 0 },
    );
    expect(focus.key).toBe("trafico");
  });
});
