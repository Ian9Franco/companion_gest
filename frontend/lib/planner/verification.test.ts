import { describe, expect, it } from "vitest";
import {
  confirmSuggestionPatch,
  dismissSuggestionPatch,
  evaluateAdEntry,
  evaluateOrganicEntry,
  isEligibleForAutoCheck,
  parseVerification,
  plannedTimestampMs,
  verificationPatch,
} from "@/lib/planner/verification";
import { decodeWorkflow, encodeWorkflow } from "@/lib/taskWorkflow";
import type { TaskItem } from "@/lib/types";

function makeTask(overrides: Partial<TaskItem> = {}): TaskItem {
  return {
    id: "t1",
    clientId: "c1",
    itemType: "publication",
    title: "Flyer Verano Mayoristas",
    description: "",
    status: "completada",
    publicationStatus: "programada",
    priority: "media",
    category: "Redes",
    contentType: "Flyer",
    platforms: ["IG"],
    platformStatuses: { IG: "programado" },
    notes: "Aprovechá 20% off en colección verano mayoristas",
    internalNotes: "",
    planYear: 2027,
    planMonth: 0,
    planDay: 3, // Domingo 3 de enero 2027
    dayIndex: 6,
    durationDays: 1,
    startTime: "11:00",
    endTime: "12:00",
    dueDate: "2027-01-03",
    assigneeIds: [],
    createdBy: "u1",
    subtasks: [],
    tags: [],
    ...overrides,
  };
}

describe("Phase 2 — triple-lock planner auto-verification", () => {
  it("auto-verifies Meta Ad only with adSetId + strong name match + active + window", () => {
    const adTask = makeTask({
      contentType: "Anuncio",
      platforms: [],
      platformStatuses: {},
      title: "[Pauta] Flyer Verano Mayoristas",
      adPlan: {
        platforms: { META_ADS: "pendiente" },
        campaignId: "camp-1",
        adSetId: "set-1",
      },
    });
    const createdAt = new Date(plannedTimestampMs(adTask) + 30 * 60_000).toISOString();

    const res = evaluateAdEntry(
      adTask,
      [
        {
          id: "ad-99",
          name: "Flyer Verano Mayoristas",
          campaignId: "camp-1",
          adSetId: "set-1",
          createdTime: createdAt,
          active: true,
        },
      ],
      new Set(),
    );

    expect(res.status).toBe("verified");
    expect(res.matchedExternalId).toBe("ad-99");
    expect(res.score).toBeGreaterThanOrEqual(80);

    const patch = verificationPatch(adTask, res, "2027-01-03T16:00:00.000Z");
    expect(patch.publicationStatus).toBe("publicada");
    expect(patch.adPlan?.platforms?.META_ADS).toBe("publicado");
    expect(patch.verification?.autoChanged).toBe(true);
    expect(patch.publicationChange?.by).toBe("system:auto-check");
  });

  it("downgrades to suggested when two similar ads compete in the same adSet", () => {
    const adTask = makeTask({
      contentType: "Anuncio",
      platforms: [],
      platformStatuses: {},
      title: "[Pauta] Promo Verano",
      adPlan: {
        platforms: { META_ADS: "pendiente" },
        campaignId: "camp-1",
        adSetId: "set-1",
      },
    });
    const createdAt = new Date(plannedTimestampMs(adTask) + 20 * 60_000).toISOString();

    const res = evaluateAdEntry(
      adTask,
      [
        { id: "ad-1", name: "Promo Verano A", campaignId: "camp-1", adSetId: "set-1", createdTime: createdAt, active: true },
        { id: "ad-2", name: "Promo Verano B", campaignId: "camp-1", adSetId: "set-1", createdTime: createdAt, active: true },
      ],
      new Set(),
    );

    expect(res.status).toBe("suggested");
  });

  it("respects 1-to-1 claimed lock so the same ad or post is never reused", () => {
    const adTask = makeTask({
      contentType: "Anuncio",
      platforms: [],
      platformStatuses: {},
      adPlan: { platforms: { META_ADS: "pendiente" }, campaignId: "camp-1", adSetId: "set-1" },
    });
    const res = evaluateAdEntry(
      adTask,
      [
        {
          id: "ad-claimed",
          name: "Flyer Verano Mayoristas",
          campaignId: "camp-1",
          adSetId: "set-1",
          createdTime: new Date(plannedTimestampMs(adTask)).toISOString(),
          active: true,
        },
      ],
      new Set(["ad-claimed"]),
    );
    expect(res.status).toBe("unverified");
  });

  it("never auto-verifies an IG Story without caption/identity signal", () => {
    const storyTask = makeTask({
      contentType: "Historia",
      platforms: ["IH"],
      platformStatuses: { IH: "programado" },
    });
    const res = evaluateOrganicEntry(
      storyTask,
      "story",
      [
        {
          id: "story-1",
          media_type: "STORY",
          timestamp: new Date(plannedTimestampMs(storyTask) + 15 * 60_000).toISOString(),
        },
      ],
      new Set(),
    );
    expect(res.status).toBe("suggested");
    expect(res.score).toBeLessThan(80);
  });

  it("auto-verifies IG Feed with matching format, window and strong copy", () => {
    const feedTask = makeTask({
      contentType: "Flyer",
      platforms: ["IG"],
      platformStatuses: { IG: "programado" },
    });
    const res = evaluateOrganicEntry(
      feedTask,
      "feed",
      [
        {
          id: "post-1",
          media_type: "IMAGE",
          permalink: "https://instagram.com/p/abc123/",
          timestamp: new Date(plannedTimestampMs(feedTask) + 15 * 60_000).toISOString(),
          caption: "Flyer Verano Mayoristas — aprovechá 20% off en colección verano mayoristas",
        },
      ],
      new Set(),
    );
    expect(res.status).toBe("verified");
    expect(res.matchedPermalink).toBe("https://instagram.com/p/abc123/");
  });

  it("supports human confirm/dismiss and persists verification inside _workflow", () => {
    const task = makeTask({
      contentType: "Historia",
      platforms: ["IH"],
      platformStatuses: { IH: "programado" },
      verification: {
        status: "suggested",
        source: "instagram_story",
        score: 55,
        matchedExternalId: "story-9",
      },
    });
    const dismissed = { ...task, ...dismissSuggestionPatch(task) };
    expect(dismissed.verification?.rejectedIds).toContain("story-9");
    expect(dismissed.verification?.status).toBe("unverified");

    const confirmed = { ...task, ...confirmSuggestionPatch(task, "user-1") };
    expect(confirmed.verification?.status).toBe("verified");
    expect(confirmed.verification?.autoChanged).toBe(false);
    expect(confirmed.publicationStatus).toBe("publicada");

    const encoded = encodeWorkflow(confirmed);
    const decoded = decodeWorkflow(encoded);
    expect(decoded.verification?.matchedExternalId).toBe("story-9");
    expect(decoded.verification?.status).toBe("verified");
    expect(parseVerification({ status: "bogus" })).toBeUndefined();
  });

  it("checks eligibility strictly for overdue unverified entries", () => {
    const task = makeTask();
    const planned = plannedTimestampMs(task);
    expect(isEligibleForAutoCheck(task, planned - 1000)).toBe(false);
    expect(isEligibleForAutoCheck(task, planned + 60_000)).toBe(true);
    expect(isEligibleForAutoCheck({ ...task, publicationStatus: "publicada" }, planned + 60_000)).toBe(false);
    expect(
      isEligibleForAutoCheck(
        { ...task, verification: { status: "verified" } },
        planned + 60_000,
      ),
    ).toBe(false);
  });
});
