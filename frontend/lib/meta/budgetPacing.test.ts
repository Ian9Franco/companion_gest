import { describe, expect, it } from "vitest";
import {
  computeBudgetPacing,
  parseMarketingBudgetText,
} from "@/lib/meta/budgetPacing";

describe("parseMarketingBudgetText", () => {
  it("parses ARS amounts with punctuation", () => {
    expect(parseMarketingBudgetText("$450.000 ARS / mes")).toEqual({
      amount: 450000,
      currency: "ARS",
    });
  });

  it("parses USD", () => {
    expect(parseMarketingBudgetText("USD 1.500 / mes")).toEqual({
      amount: 1500,
      currency: "USD",
    });
  });

  it("parses multi-channel budget prioritizing META and M/K suffixes", () => {
    expect(parseMarketingBudgetText("META: $1M - TT: $100K")).toEqual({
      amount: 1000000,
      currency: "ARS",
    });
    expect(parseMarketingBudgetText("Meta $1.5M / TikTok $200k")).toEqual({
      amount: 1500000,
      currency: "ARS",
    });
    expect(parseMarketingBudgetText("$500K ARS")).toEqual({
      amount: 500000,
      currency: "ARS",
    });
  });

  it("returns null for empty", () => {
    expect(parseMarketingBudgetText("")).toBeNull();
  });
});

describe("computeBudgetPacing", () => {
  it("flags overspending when ahead of calendar pace", () => {
    const now = new Date(Date.UTC(2026, 11, 20, 12));
    const pacing = computeBudgetPacing(
      { amount: 100000, currency: "ARS" },
      90000,
      "ARS",
      now,
    );
    expect(pacing.status).toBe("overspending");
    expect(pacing.spendPctOfBudget).toBeGreaterThan(pacing.monthElapsedPct);
  });
});