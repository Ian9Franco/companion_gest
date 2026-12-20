import { describe, expect, it, vi } from "vitest";
import {
  AllProvidersFailedError,
  InstagramProviderManager,
} from "@/lib/instagram-providers/manager";
import { mapBrightDataPostRow } from "@/lib/instagram-providers/providers/brightData";
import { mapInstaGapiPostRow } from "@/lib/instagram-providers/providers/instagapi";
import {
  isAlertThresholdReached,
  nextCircuitOpenUntil,
  type ProviderUsageStore,
} from "@/lib/instagram-providers/quota";
import { deduplicatePostsById } from "@/lib/instagram-providers/syncCompetitor";
import type {
  InstagramProvider,
  InstagramProviderName,
  NormalizedInstagramPost,
  ProviderUnitType,
  ProviderUsageState,
} from "@/lib/instagram-providers/types";

function makeUsageStore(initial: Partial<Record<InstagramProviderName, Partial<ProviderUsageState>>> = {}) {
  const states = new Map<InstagramProviderName, ProviderUsageState>();
  const logs: { provider: InstagramProviderName; status: string }[] = [];

  const store: ProviderUsageStore = {
    async getUsage(provider, defaults) {
      const existing = states.get(provider);
      if (existing) return existing;
      const overrides = initial[provider] ?? {};
      const state: ProviderUsageState = {
        provider,
        periodMonth: defaults.periodMonth,
        unitType: defaults.unitType,
        usedUnits: 0,
        quotaLimit: defaults.quotaLimit,
        alertThresholdPct: 80,
        alertTriggeredAt: null,
        consecutiveFailures: 0,
        circuitOpenUntil: null,
        lastError: null,
        lastSuccessAt: null,
        ...overrides,
      };
      states.set(provider, state);
      return state;
    },
    async recordSuccess(state, unitsConsumed) {
      const usedUnits = state.usedUnits + unitsConsumed;
      const crossed = isAlertThresholdReached(usedUnits, state.quotaLimit, state.alertThresholdPct);
      const alertJustTriggered = crossed && !state.alertTriggeredAt;
      const next: ProviderUsageState = {
        ...state,
        usedUnits,
        alertTriggeredAt: state.alertTriggeredAt ?? (crossed ? new Date().toISOString() : null),
        consecutiveFailures: 0,
        circuitOpenUntil: null,
      };
      states.set(state.provider, next);
      return { alertJustTriggered, state: next };
    },
    async recordFailure(state, errorMessage) {
      const consecutiveFailures = state.consecutiveFailures + 1;
      const next: ProviderUsageState = {
        ...state,
        consecutiveFailures,
        circuitOpenUntil: nextCircuitOpenUntil(consecutiveFailures),
        lastError: errorMessage,
      };
      states.set(state.provider, next);
      return next;
    },
    async logRun(run) {
      logs.push({ provider: run.provider, status: run.status });
    },
  };

  return { store, states, logs };
}

function makeFakeProvider(
  name: InstagramProviderName,
  impl: {
    configured?: boolean;
    posts?: NormalizedInstagramPost[];
    error?: Error;
    units?: number;
  },
): InstagramProvider {
  const unitType: ProviderUnitType =
    name === "bright_data" ? "records" : name === "instagapi" ? "requests" : "usd_micros";
  return {
    name,
    unitType,
    defaultMonthlyQuota: name === "bright_data" ? 5000 : name === "instagapi" ? 30 : 5_000_000,
    isConfigured: () => impl.configured ?? true,
    getProfile: vi.fn(),
    getPosts: vi.fn(async () => {
      if (impl.error) throw impl.error;
      const data = impl.posts ?? [];
      return {
        data,
        unitsConsumed: impl.units ?? data.length,
        unitType,
        itemsReturned: data.length,
      };
    }),
  };
}

describe("InstagramProviderManager", () => {
  it("falls back from bright_data to apify on error (reserving instagapi for stories)", async () => {
    const bd = makeFakeProvider("bright_data", { error: new Error("timeout") });
    const apify = makeFakeProvider("apify", {
      posts: [{ platformPostId: "ap-1", mediaType: "IMAGE", sourceProvider: "apify" }],
      units: 20_000,
    });
    const { store, logs } = makeUsageStore();

    const manager = new InstagramProviderManager([bd, apify], {
      usageStore: store,
      retriesPerProvider: 0,
    });

    const outcome = await manager.getPosts("acme", { limit: 4 }, { flavorId: "palo-alto" });
    expect(outcome.provider).toBe("apify");
    expect(outcome.data[0]?.platformPostId).toBe("ap-1");
    expect(logs).toEqual([
      { provider: "bright_data", status: "error" },
      { provider: "apify", status: "success" },
    ]);
  });

  it("skips exhausted quota and open circuit breaker to reach apify fallback", async () => {
    const bd = makeFakeProvider("bright_data", { posts: [] });
    const ig = makeFakeProvider("instagapi", { posts: [] });
    const apify = makeFakeProvider("apify", {
      posts: [{ platformPostId: "ap-1", mediaType: "VIDEO", sourceProvider: "apify" }],
      units: 20_000,
    });
    const { store, logs } = makeUsageStore({
      bright_data: { usedUnits: 5000, quotaLimit: 5000 },
      instagapi: { circuitOpenUntil: new Date(Date.now() + 60_000).toISOString() },
    });

    const manager = new InstagramProviderManager([bd, ig, apify], {
      priorityOrder: ["bright_data", "instagapi", "apify"],
      usageStore: store,
      retriesPerProvider: 0,
    });

    const outcome = await manager.getPosts("acme", { limit: 4 }, { flavorId: "palo-alto" });
    expect(outcome.provider).toBe("apify");
    expect(bd.getPosts).not.toHaveBeenCalled();
    expect(ig.getPosts).not.toHaveBeenCalled();
    expect(logs.map((l) => l.status)).toEqual([
      "skipped_quota",
      "skipped_circuit",
      "success",
    ]);
  });

  it("triggers quota alert when crossing 80% threshold", async () => {
    const alertSpy = vi.fn();
    const bd = makeFakeProvider("bright_data", {
      posts: [{ platformPostId: "bd-1", mediaType: "IMAGE", sourceProvider: "bright_data" }],
      units: 10,
    });
    const { store } = makeUsageStore({
      bright_data: { usedUnits: 3995, quotaLimit: 5000 },
    });

    const manager = new InstagramProviderManager([bd], {
      usageStore: store,
      onQuotaAlert: alertSpy,
    });

    const outcome = await manager.getPosts("acme", { limit: 1 }, { flavorId: "palo-alto" });
    expect(outcome.alertTriggered).toBe(true);
    expect(alertSpy).toHaveBeenCalledWith(
      expect.objectContaining({ provider: "bright_data", usedUnits: 4005, quotaLimit: 5000 }),
    );
  });

  it("throws AllProvidersFailedError when every provider fails", async () => {
    const bd = makeFakeProvider("bright_data", { error: new Error("500") });
    const manager = new InstagramProviderManager([bd], { retriesPerProvider: 0 });
    await expect(manager.getPosts("acme")).rejects.toBeInstanceOf(AllProvidersFailedError);
  });
});

describe("provider row normalizers & dedupe", () => {
  it("normalizes Bright Data post rows", () => {
    const post = mapBrightDataPostRow({
      post_id: "12345",
      content_type: "Reel",
      url: "https://www.instagram.com/reel/XYZ/",
      thumbnail: "https://cdn.example/t.jpg",
      likes: 42,
      num_comments: 5,
      date_posted: "2026-12-01T12:00:00Z",
      description: "Promo",
    });
    expect(post).toMatchObject({
      platformPostId: "12345",
      mediaType: "REEL",
      likesCount: 42,
      commentsCount: 5,
      sourceProvider: "bright_data",
    });
  });

  it("normalizes InstaGapi post rows", () => {
    const post = mapInstaGapiPostRow({
      pk: "999",
      code: "ABC",
      media_type: 1,
      product_type: "feed",
      caption_text: "Hola",
      like_count: 10,
      comment_count: 2,
      ig_play_count: 500,
      taken_at: "2026-12-16T13:30:37Z",
    });
    expect(post).toMatchObject({
      platformPostId: "999",
      mediaType: "IMAGE",
      permalink: "https://www.instagram.com/p/ABC/",
      caption: "Hola",
      likesCount: 10,
      commentsCount: 2,
      viewsCount: 500,
      sourceProvider: "instagapi",
    });
  });

  it("deduplicates posts by platformPostId", () => {
    const deduped = deduplicatePostsById([
      { platformPostId: "a", mediaType: "IMAGE", sourceProvider: "bright_data" },
      { platformPostId: "a", mediaType: "IMAGE", sourceProvider: "instagapi" },
      { platformPostId: "b", mediaType: "VIDEO", sourceProvider: "bright_data" },
    ]);
    expect(deduped.map((p) => p.platformPostId)).toEqual(["a", "b"]);
  });
});
