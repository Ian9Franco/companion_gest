import { describe, expect, it } from "vitest";
import {
  buildCommissionCsv,
  buildCommissionPrintHtml,
  buildCommissionSummaryText,
  slugifyFilename,
  type CommissionExportPayload,
} from "./exportCommissions";
import type { Client } from "@/lib/types";

const samplePayload: CommissionExportPayload = {
  agencyName: "Fanger",
  memberName: "Ian Franco",
  periodLabel: "Diciembre 2026",
  rates: { pub: 10000, dis: 15000, vid: 25000 },
  lines: [
    { id: "pub", label: "Publicaciones", qty: 4, unitRate: 10000, subtotal: 40000, core: true },
    { id: "dis", label: "Diseño", qty: 2, unitRate: 15000, subtotal: 30000, core: true },
    { id: "vid", label: "Video", qty: 1, unitRate: 25000, subtotal: 25000, core: true },
    { id: "otro", label: "Otros trabajos", qty: 0, unitRate: 0, subtotal: 0, core: false },
  ],
  servicesCount: 0,
  servicesSum: 0,
  commissionsTotal: 95000,
  extras: [
    {
      id: "e1",
      userId: "u1",
      clientId: "c1",
      periodYear: 2026,
      periodMonth: 11,
      title: 'Banner "Navidad"; XL',
      amount: 12000,
      notes: "Entrega urgente",
      createdAt: "2026-12-30T10:00:00Z",
    },
  ],
  extrasSum: 12000,
  grandTotal: 107000,
  matrix: [
    {
      client: { id: "c1", name: "Ciervo Negro" } as Client,
      pub: 4,
      dis: 2,
      flyer: 0,
      carrusel: 0,
      vid: 1,
      mailing: 0,
      webDev: 0,
      otro: 0,
      servicesCount: 0,
      servicesAmount: 0,
      workSubtotal: 95000,
      subtotal: 95000,
    },
  ],
  clientsById: new Map([["c1", "Ciervo Negro"]]),
};

describe("exportCommissions", () => {
  it("builds clean text summary with core unit math and extras", () => {
    const text = buildCommissionSummaryText(samplePayload);
    expect(text).toContain("Publicaciones: 4 ×");
    expect(text).toContain("Diseño: 2 ×");
    expect(text).toContain("Video: 1 ×");
    expect(text).not.toContain("Otros trabajos");
    expect(text).toContain('Banner "Navidad"; XL (Ciervo Negro)');
    expect(text).toContain("TOTAL HONORARIOS:");
  });

  it("builds UTF-8 BOM CSV with semicolon escaping", () => {
    const csv = buildCommissionCsv(samplePayload);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("Publicaciones;4;10000;40000");
    expect(csv).toContain('"Banner ""Navidad""; XL"');
    expect(csv).toContain("Ciervo Negro;4;2;0;0;1;0;0;0;0;0;95000");
  });

  it("escapes HTML in print sheet and slugifies filenames", () => {
    const html = buildCommissionPrintHtml({
      ...samplePayload,
      memberName: "<script>alert(1)</script>",
    });
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(slugifyFilename("Diciembre 2026 · Ñ")).toBe("diciembre-2026-n");
  });
});
