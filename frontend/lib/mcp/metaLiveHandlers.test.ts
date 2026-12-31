import { describe, expect, it } from "vitest";
import {
  describeDisableReason,
  formatAccountHealthSnapshot,
  parseMetaMinorUnits,
} from "./metaLiveHandlers";

describe("mcp metaLiveHandlers helpers", () => {
  it("converts Meta minor currency units to decimal safely", () => {
    expect(parseMetaMinorUnits("15000158")).toBe(150001.58);
    expect(parseMetaMinorUnits("0")).toBe(0);
    expect(parseMetaMinorUnits(undefined)).toBeNull();
    expect(parseMetaMinorUnits("abc")).toBeNull();
  });

  it("formats account health including billing status, spend cap, and funding display", () => {
    const active = formatAccountHealthSnapshot({
      account_status: 1,
      disable_reason: 0,
      balance: "2500050",
      amount_spent: "15000158",
      spend_cap: "0",
      currency: "ars",
      funding_source_details: { display_string: "Saldo prepago: $40.000,00" },
      synced_at: "2026-12-31T06:00:00Z",
    });

    expect(active?.accountStatusLabel).toBe("Activa");
    expect(active?.isActive).toBe(true);
    expect(active?.hasDebtOrBillingIssue).toBe(false);
    expect(active?.balance).toBe(25000.5);
    expect(active?.amountSpent).toBe(150001.58);
    expect(active?.spendCap).toBeNull();
    expect(active?.currency).toBe("ARS");
    expect(active?.fundingDisplay).toBe("Saldo prepago: $40.000,00");

    const debt = formatAccountHealthSnapshot({
      account_status: 3,
      disable_reason: 3,
      balance: "900000",
      currency: "ARS",
    });
    expect(debt?.accountStatusLabel).toBe("Deuda / sin liquidar");
    expect(debt?.hasDebtOrBillingIssue).toBe(true);
    expect(describeDisableReason(debt?.disableReason ?? null)).toBe(
      "Revisión de pago / riesgo de facturación",
    );
  });
});
