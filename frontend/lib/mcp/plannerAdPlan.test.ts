import { describe, expect, it } from "vitest";
import {
  handleCreatePlannerEntry,
  handleUpdatePlannerEntry,
} from "./plannerHandlers";
import type { McpAuthContext } from "./agentKeys";

const CLIENT_ID = "11111111-1111-4111-8111-111111111111";
const ENTRY_ID = "22222222-2222-4222-8222-222222222222";
const USER_ID = "33333333-3333-4333-8333-333333333333";

const adminCtx: McpAuthContext = {
  keyId: "k1",
  userId: USER_ID,
  ownerName: "Ian",
  flavorId: "fanger",
  agentLabel: "Antigravity",
  scopes: ["planner:read", "planner:write", "clients:read"],
  isFlavorAdmin: true,
  authorBadge: "Ian · Agente (Antigravity)",
};

describe("MCP planner adPlan support", () => {
  it("persists and returns adPlan & publicationStatus on create and update", async () => {
    let storedRow: Record<string, unknown> | null = null;

    const db = {
      from: (table: string) => {
        if (table === "clients") {
          const clientRow = {
            id: CLIENT_ID,
            flavor_id: "fanger",
            name: "Cliente Test",
            member_ids: [USER_ID],
            dossier: {},
          };
          return {
            select: () => ({
              eq: () => ({
                is: async () => ({ data: [clientRow], error: null }),
                eq: () => ({
                  is: () => ({
                    maybeSingle: async () => ({ data: clientRow, error: null }),
                  }),
                }),
              }),
            }),
          };
        }
        if (table === "audit_log") {
          return {
            insert: async () => ({ data: null, error: null }),
          };
        }
        if (table === "tasks") {
          return {
            insert: (payload: Record<string, unknown>) => {
              storedRow = { id: ENTRY_ID, updated_at: "2026-12-31T00:00:00Z", ...payload };
              return {
                select: () => ({
                  single: async () => ({ data: storedRow, error: null }),
                }),
              };
            },
            select: () => ({
              eq: () => ({
                eq: () => ({
                  eq: () => ({
                    is: () => ({
                      maybeSingle: async () => ({ data: storedRow, error: null }),
                    }),
                  }),
                }),
              }),
            }),
            update: (updates: Record<string, unknown>) => {
              storedRow = { ...(storedRow ?? {}), ...updates };
              return {
                eq: () => ({
                  eq: () => ({
                    eq: () => ({
                      is: () => ({
                        select: () => ({
                          maybeSingle: async () => ({ data: storedRow, error: null }),
                        }),
                      }),
                    }),
                  }),
                }),
              };
            },
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      },
    };

    const created = await handleCreatePlannerEntry(db as never, adminCtx, {
      clientId: CLIENT_ID,
      date: "2026-12-28",
      title: "[Pauta] Reel Verano",
      contentType: "Anuncio",
      publicationStatus: "publicada",
      adPlan: {
        platforms: { META_ADS: "publicado" },
        campaignId: "meta-camp-1",
        campaignName: "Tráfico IG",
        adSetId: "meta-as-1",
        adSetName: "Frío CABA",
        budget: "$ 15.000/día",
        endDate: "2027-01-10",
        endTime: "23:59",
        objective: "Tráfico",
        audience: "21-45 años · CABA",
      },
    });

    expect(created.entry.publicationStatus).toBe("publicada");
    expect(created.entry.entryMode).toBe("ad");
    expect(created.entry.isAd).toBe(true);
    expect(created.entry.platformStatuses).toEqual({});
    expect(created.entry.adPlan).toEqual({
      isAd: true,
      platforms: { META_ADS: "publicado" },
      campaignId: "meta-camp-1",
      campaignName: "Tráfico IG",
      adSetId: "meta-as-1",
      adSetName: "Frío CABA",
      budget: "$ 15.000/día",
      endDate: "2027-01-10",
      endTime: "23:59",
      objective: "Tráfico",
      audience: "21-45 años · CABA",
    });

    // Update title only — must preserve existing _workflow.adPlan & publicationStatus
    const updated = await handleUpdatePlannerEntry(db as never, adminCtx, {
      entryId: ENTRY_ID,
      title: "[Pauta] Reel Verano v2",
      platformStatuses: { IG: "publicado" },
    });

    expect(updated.entry.title).toBe("[Pauta] Reel Verano v2");
    expect(updated.entry.platformStatuses).toEqual({ IG: "publicado" });
    expect(updated.entry.publicationStatus).toBe("publicada");
    expect(updated.entry.adPlan?.campaignId).toBe("meta-camp-1");
    expect(updated.entry.entryMode).toBe("ad");

    // Switching back to organic clears adPlan.isAd
    const organic = await handleUpdatePlannerEntry(db as never, adminCtx, {
      entryId: ENTRY_ID,
      contentType: "Reel",
      entryMode: "organic",
    });
    expect(organic.entry.entryMode).toBe("organic");
    expect(organic.entry.isAd).toBe(false);
  });
});
