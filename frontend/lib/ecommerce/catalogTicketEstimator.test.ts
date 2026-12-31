import { describe, expect, it, vi } from "vitest";
import {
  computeAttributionEfficiency,
  computeCatalogPriceStats,
  computeEstimatedRoasBand,
  extractPricesFromHtmlFallback,
  extractPricesFromJsonLd,
  parseMoneyToken,
} from "./ticketStats";
import { estimateCatalogTicket, validatePublicStoreUrl } from "./catalogTicketEstimator";

describe("ticketStats", () => {
  it("parses ARS and USD money tokens accurately", () => {
    expect(parseMoneyToken("$ 45.000")).toBe(45000);
    expect(parseMoneyToken("$45.000,50")).toBe(45000.5);
    expect(parseMoneyToken("1,299.00")).toBe(1299);
    expect(parseMoneyToken("49.99")).toBe(49.99);
    expect(parseMoneyToken("sin precio")).toBeNull();
  });

  it("extracts prices from JSON-LD and fallback HTML skipping cuotas", () => {
    const html = `
      <script type="application/ld+json">
        {"@context":"https://schema.org","@type":"Product","name":"Zapatilla Pro","offers":{"@type":"Offer","price":"89900","priceCurrency":"ARS"}}
      </script>
      <span data-store="product-item-price-1">$ 42.000</span>
      <span data-store="product-item-price-2">$ 58.000</span>
      <span data-store="product-item-price-3">$ 50.000</span>
      <div class="price">6 cuotas sin interés de $ 8.000</div>
    `;
    const ld = extractPricesFromJsonLd(html);
    expect(ld.prices).toEqual([89900]);
    expect(ld.currency).toBe("ARS");
    expect(ld.samples[0]?.name).toBe("Zapatilla Pro");

    const fb = extractPricesFromHtmlFallback(html);
    expect(fb).toEqual([42000, 58000, 50000]);
  });

  it("computes trimmed stats resisting extreme outliers", () => {
    const prices = [1000, 10000, 11000, 12000, 12500, 13000, 13500, 14000, 15000, 16000, 17000, 999999];
    const stats = computeCatalogPriceStats(prices, "ARS");
    expect(stats).not.toBeNull();
    expect(stats?.medianPrice).toBeGreaterThan(12000);
    expect(stats?.medianPrice).toBeLessThan(15000);
    expect(stats?.maxPrice).toBeLessThan(999999);
  });

  it("computes transparent attribution efficiency and ROAS band", () => {
    const eff = computeAttributionEfficiency({
      dossierText: "Tienda con local físico en Palermo y también venden por WhatsApp",
      serviceTypes: ["Meta Ads (IG / FB)", "YouTube + Google Ads"],
    });
    expect(eff.detectedSignals).toEqual(
      expect.arrayContaining(["google_ads", "physical_store", "whatsapp_dm"]),
    );
    expect(eff.efficiencyPct).toBe(57);

    const band = computeEstimatedRoasBand({
      metaSpend: 100_000,
      metaPurchases: 10,
      ticketPrice: 40_000,
      efficiency: eff,
    });
    expect(band.grossEstimatedRevenue).toBe(400_000);
    expect(band.midRoas).toBeCloseTo(2.28, 2);
    expect(band.estimated).toBe(true);
  });
});

describe("catalogTicketEstimator", () => {
  it("blocks localhost and private IPs to prevent SSRF", () => {
    expect(validatePublicStoreUrl("http://localhost:3000")).toBeNull();
    expect(validatePublicStoreUrl("http://127.0.0.1/api")).toBeNull();
    expect(validatePublicStoreUrl("http://169.254.169.254/latest/meta-data")).toBeNull();
    expect(validatePublicStoreUrl("http://192.168.1.10")).toBeNull();
    expect(validatePublicStoreUrl("https://damilan.com.ar")?.origin).toBe("https://damilan.com.ar");
  });

  it("reads WooCommerce Store API public catalog JSON", async () => {
    const fetchImpl = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes("/wp-json/wc/store/v1/products")) {
        return new Response(
          JSON.stringify([
            { name: "Cartera A", prices: { price: "5000000", currency_minor_unit: 2, currency_code: "ARS" } },
            { name: "Cartera B", prices: { price: "7000000", currency_minor_unit: 2, currency_code: "ARS" } },
          ]),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response("", { status: 404 });
    });

    const res = await estimateCatalogTicket("https://tienda-demo.com.ar", { fetchImpl });
    expect(res.ok).toBe(true);
    expect(res.platform).toBe("woocommerce");
    expect(res.stats?.avgPrice).toBe(60000);
    expect(res.stats?.currency).toBe("ARS");
    expect(res.sampleProducts).toHaveLength(2);
  });
});
