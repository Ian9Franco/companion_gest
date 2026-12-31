import { describe, expect, it } from "vitest";
import {
  classifyVisualDistance,
  computeDHashFromGrayscale,
  evaluateVisualCandidates,
  hammingDistanceHex,
  isValidDHash,
} from "./visualHash";
import {
  buildVerificationNotificationCopy,
  dispatchVerificationNotifications,
} from "./verificationNotifications";
import { parseVerification } from "./verification";

function gradientPixels(offset = 0): number[] {
  const arr: number[] = [];
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 9; col += 1) {
      arr.push((col * 25 + row * 3 + offset) % 256);
    }
  }
  return arr;
}

describe("visualHash (dHash 64-bit perceptual matching)", () => {
  it("computes deterministic 16-char hex hashes and exact Hamming distance", () => {
    const h1 = computeDHashFromGrayscale(gradientPixels(0));
    const h2 = computeDHashFromGrayscale(gradientPixels(0));
    expect(isValidDHash(h1)).toBe(true);
    expect(h1).toBe(h2);
    expect(hammingDistanceHex(h1, h2)).toBe(0);
    expect(hammingDistanceHex("0000000000000000", "000000000000000f")).toBe(4);
    expect(classifyVisualDistance(0)).toBe("match");
    expect(classifyVisualDistance(8)).toBe("match");
    expect(classifyVisualDistance(9)).toBe("ambiguous");
    expect(classifyVisualDistance(18)).toBe("ambiguous");
    expect(classifyVisualDistance(19)).toBe("different");
  });

  it("auto-matches only a single clear winner and sends close template ties to tiebreak_needed", () => {
    const ref = "0000000000000000";
    // Clear unique winner (2 bits vs 12 bits)
    const clear = evaluateVisualCandidates(ref, [
      { id: "s1", hash: "0000000000000003" }, // dist 2
      { id: "s2", hash: "0000000000000fff" }, // dist 12
    ]);
    expect(clear).toEqual({ kind: "match", candidateId: "s1", distance: 2, unique: true });

    // 3 flyers from the same client with identical template (close distances: 6, 7, 9 bits)
    const tie = evaluateVisualCandidates(ref, [
      { id: "f1", hash: "000000000000003f" }, // dist 6
      { id: "f2", hash: "000000000000007f" }, // dist 7
      { id: "f3", hash: "00000000000001ff" }, // dist 9
    ]);
    expect(tie.kind).toBe("tiebreak_needed");
    if (tie.kind === "tiebreak_needed") {
      expect(tie.reason).toBe("close_candidates");
      expect(tie.candidates.map((c) => c.id)).toEqual(["f1", "f2", "f3"]);
    }

    // Claimed candidate is ignored
    const afterClaim = evaluateVisualCandidates(
      ref,
      [{ id: "s1", hash: "0000000000000001" }],
      new Set(["s1"]),
    );
    expect(afterClaim).toEqual({ kind: "no_match", bestDistance: null });
  });

  it("persists refHash, refHashSource, visualDistance and tiebreakUsed in verification metadata", () => {
    const parsed = parseVerification({
      status: "verified",
      source: "instagram_story",
      refHash: "0123456789ABCDEF",
      refHashSource: "drive:space/item-v2",
      visualDistance: 4,
      tiebreakUsed: true,
    });
    expect(parsed).toEqual({
      status: "verified",
      source: "instagram_story",
      refHash: "0123456789abcdef",
      refHashSource: "drive:space/item-v2",
      visualDistance: 4,
      tiebreakUsed: true,
    });
  });
});

describe("verificationNotifications funnel", () => {
  it("deduplicates recipients across priority subscribers, creator and assignees", async () => {
    const inserted: Array<Record<string, unknown>> = [];
    const db = {
      from: (table: string) => {
        if (table === "user_client_priorities") {
          return {
            select: () => ({
              eq: () => ({
                eq: async () => ({
                  data: [{ user_id: "u-priority" }, { user_id: "u-creator" }],
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === "notifications") {
          return {
            insert: async (rows: Array<Record<string, unknown>>) => {
              inserted.push(...rows);
              return { error: null };
            },
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      },
    };

    const count = await dispatchVerificationNotifications(db as never, {
      flavorId: "fanger",
      clientId: "c1",
      clientName: "Ciervo",
      taskTitle: "Historia Viernes v2",
      event: "wrong_version",
      source: "instagram_story",
      createdBy: "u-creator",
      assigneeIds: ["u-assignee", "u-priority"],
    });

    expect(count).toBe(3);
    expect(inserted.map((r) => r.recipient_id).sort()).toEqual([
      "u-assignee",
      "u-creator",
      "u-priority",
    ]);
    const copy = buildVerificationNotificationCopy({
      clientName: "Ciervo",
      taskTitle: "Historia Viernes v2",
      event: "wrong_version",
      source: "instagram_story",
    });
    expect(copy.title).toContain("Revisar versión");
    expect(copy.body).toContain("IG Stories");
  });
});
