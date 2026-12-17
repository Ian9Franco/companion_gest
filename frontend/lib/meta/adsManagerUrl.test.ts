import { describe, expect, it } from "vitest";
import {
  buildMetaAdAccountCampaignsUrl,
  buildMetaAdsManagerUrl,
  normalizeMetaAdAccountId,
} from "./adsManagerUrl";

describe("normalizeMetaAdAccountId", () => {
  it("strips act_ prefix and non-digits", () => {
    expect(normalizeMetaAdAccountId("act_123456789")).toBe("123456789");
    expect(normalizeMetaAdAccountId("ACT_987654321")).toBe("987654321");
  });

  it("returns null for empty or invalid values", () => {
    expect(normalizeMetaAdAccountId(undefined)).toBeNull();
    expect(normalizeMetaAdAccountId("")).toBeNull();
    expect(normalizeMetaAdAccountId("act_")).toBeNull();
    expect(normalizeMetaAdAccountId("no-digits")).toBeNull();
  });
});

describe("buildMetaAdsManagerUrl", () => {
  const act = "1234567890";

  it("builds campaign URL", () => {
    const url = buildMetaAdsManagerUrl({
      adAccountId: `act_${act}`,
      entityLevel: "campaign",
      entityId: "camp_1",
    });
    expect(url).toBe(
      `https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=${act}&selected_campaign_ids=camp_1`,
    );
  });

  it("builds ad set URL with optional campaign", () => {
    const url = buildMetaAdsManagerUrl({
      adAccountId: act,
      entityLevel: "adset",
      entityId: "adset_9",
      campaignId: "camp_1",
      businessId: "biz_55",
    });
    expect(url).toContain("/adsets?");
    expect(url).toContain(`act=${act}`);
    expect(url).toContain("selected_adset_ids=adset_9");
    expect(url).toContain("selected_campaign_ids=camp_1");
    expect(url).toContain("business_id=biz_55");
  });

  it("builds ad URL with parent ids when known", () => {
    const url = buildMetaAdsManagerUrl({
      adAccountId: act,
      entityLevel: "ad",
      entityId: "ad_42",
      campaignId: "camp_1",
      adsetId: "adset_9",
    });
    expect(url).toBe(
      `https://adsmanager.facebook.com/adsmanager/manage/ads?act=${act}&selected_ad_ids=ad_42&selected_campaign_ids=camp_1&selected_adset_ids=adset_9`,
    );
  });

  it("builds ad account campaigns URL", () => {
    expect(buildMetaAdAccountCampaignsUrl("act_1234567890")).toBe(
      "https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=1234567890",
    );
    expect(buildMetaAdAccountCampaignsUrl(undefined)).toBeNull();
  });

  it("returns null when act or entity id is missing", () => {
    expect(
      buildMetaAdsManagerUrl({
        entityLevel: "ad",
        entityId: "ad_1",
      }),
    ).toBeNull();
    expect(
      buildMetaAdsManagerUrl({
        adAccountId: act,
        entityLevel: "campaign",
        entityId: "",
      }),
    ).toBeNull();
  });
});