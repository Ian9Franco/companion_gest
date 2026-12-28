import { describe, expect, it } from "vitest";
import {
  parseActionsSummary,
  parseCanonicalPurchaseCount,
  parseMessagingConversations,
  parsePurchaseValueFromActionValues,
} from "./graph";

describe("parseCanonicalPurchaseCount", () => {
  it("picks one canonical purchase action instead of summing aliases", () => {
    const actions = [
      { action_type: "purchase", value: "5" },
      { action_type: "omni_purchase", value: "5" },
      { action_type: "offsite_conversion.fb_pixel_purchase", value: "5" },
      { action_type: "onsite_web_purchase", value: "2" },
    ];
    expect(parseCanonicalPurchaseCount(actions)).toBe(5);
  });
});

describe("parsePurchaseValueFromActionValues", () => {
  it("uses purchase priority without summing partial matches", () => {
    const values = [
      { action_type: "omni_purchase", value: "120.5" },
      { action_type: "purchase", value: "400" },
      { action_type: "onsite_web_app_purchase", value: "800" },
    ];
    expect(parsePurchaseValueFromActionValues(values)).toBe(120.5);
  });
});

describe("parseActionsSummary", () => {
  it("ignores offsite_search_add_meta_leads and prefers messaging conversations", () => {
    const actions = [
      { action_type: "offsite_search_add_meta_leads", value: "12" },
      { action_type: "onsite_conversion.messaging_conversation_started_7d", value: "7" },
      { action_type: "purchase", value: "3" },
      { action_type: "omni_purchase", value: "3" },
    ];
    const summary = parseActionsSummary(actions);
    expect(summary.leads).toBe(0);
    expect(summary.messages).toBe(7);
    expect(summary.purchases).toBe(3);
    expect(summary.conversions).toBe(3);
    expect(summary.results).toBe(3);
  });

  it("counts exact lead types only", () => {
    const actions = [
      { action_type: "offsite_search_add_meta_leads", value: "9" },
      { action_type: "lead", value: "4" },
    ];
    const summary = parseActionsSummary(actions);
    expect(summary.leads).toBe(4);
    expect(summary.results).toBe(4);
  });

  it("does not mix leads into conversions and parses link_click / landing_page_view", () => {
    const actions = [
      { action_type: "purchase", value: "1" },
      { action_type: "lead", value: "1" },
      { action_type: "link_click", value: "54" },
      { action_type: "landing_page_view", value: "32" },
    ];
    const summary = parseActionsSummary(actions);
    expect(summary.purchases).toBe(1);
    expect(summary.leads).toBe(1);
    expect(summary.conversions).toBe(1);
    expect(summary.linkClicks).toBe(54);
    expect(summary.landingPageViews).toBe(32);
  });

  it("does not fall back to link_click as results when only clicks exist", () => {
    const actions = [
      { action_type: "link_click", value: "54" },
      { action_type: "landing_page_view", value: "20" },
    ];
    const summary = parseActionsSummary(actions);
    expect(summary.results).toBe(0);
    expect(summary.linkClicks).toBe(54);
    expect(summary.landingPageViews).toBe(20);
  });

  it("prefers messaging as results for messaging-only rows", () => {
    const actions = [
      { action_type: "onsite_conversion.messaging_conversation_started_7d", value: "11" },
    ];
    const summary = parseActionsSummary(actions);
    expect(summary.messages).toBe(11);
    expect(summary.results).toBe(11);
  });
});

describe("parseMessagingConversations", () => {
  it("falls back through messaging action priority", () => {
    expect(
      parseMessagingConversations([
        { action_type: "onsite_conversion.total_messaging_connection", value: "2" },
      ]),
    ).toBe(2);
  });
});