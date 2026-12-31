import { describe, expect, it, vi } from "vitest";
import {
  authenticateMcpToken,
  hashAgentToken,
  type McpAuthContext,
} from "./agentKeys";
import {
  isChannelAllowed,
  isClientVisible,
  isTaskAllowed,
  type McpClientAccessMap,
} from "./accessControl";
import {
  formatPlanDate,
  parseIsoPlanDate,
  resolvePlanDate,
} from "./dateHelpers";
import { validatePublicStoreUrl } from "@/lib/ecommerce/catalogTicketEstimator";
import { handleCreateClient } from "./clientHandlers";
import {
  handleArchivePlannerEntry,
  handleCreatePlannerEntry,
  handleListPlannerEntries,
  handleUpdatePlannerEntry,
} from "./plannerHandlers";
import { handleCreateTask } from "./taskHandlers";
import { handleEstimateClientEcommerceTicket } from "./intelligenceHandlers";

type Row = Record<string, unknown>;

function createFakeDb(tables: Record<string, Row[]>) {
  const inserted: Array<{ table: string; row: Row }> = [];
  const updated: Array<{ table: string; payload: Row; filters: Array<[string, unknown]> }> = [];

  const db = {
    inserted,
    updated,
    from(table: string) {
      const filters: Array<[string, string, unknown]> = [];
      let op: "select" | "insert" | "update" | "delete" = "select";
      let payload: Row | null = null;
      const orderCols: Array<{ col: string; asc: boolean }> = [];
      let maxRows = 1000;

      const applyFilters = () => {
        const list = tables[table] ?? [];
        return list.filter((row) =>
          filters.every(([kind, col, val]) => {
            if (kind === "eq") return row[col] === val;
            if (kind === "is") return val === null ? row[col] == null : row[col] === val;
            if (kind === "in") return Array.isArray(val) && val.includes(row[col]);
            return true;
          }),
        );
      };

      const execute = () => {
        if (op === "insert" && payload) {
          const row = {
            id:
              (payload.id as string) ??
              `00000000-0000-4000-8000-${String(inserted.length + 1).padStart(12, "0")}`,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            ...payload,
          };
          tables[table] = [...(tables[table] ?? []), row];
          inserted.push({ table, row });
          return { data: [row], error: null };
        }
        if (op === "update" && payload) {
          const matched = applyFilters();
          updated.push({
            table,
            payload,
            filters: filters.map(([, c, v]) => [c, v]),
          });
          for (const row of matched) Object.assign(row, payload);
          return { data: matched, error: null };
        }
        if (op === "delete") {
          const matched = applyFilters();
          tables[table] = (tables[table] ?? []).filter((r) => !matched.includes(r));
          return { data: matched, error: null };
        }
        let rows = applyFilters();
        if (orderCols.length > 0) {
          rows = [...rows].sort((a, b) => {
            for (const { col, asc } of orderCols) {
              const av = String(a[col] ?? "");
              const bv = String(b[col] ?? "");
              if (av !== bv) return asc ? av.localeCompare(bv) : bv.localeCompare(av);
            }
            return 0;
          });
        }
        return { data: rows.slice(0, maxRows), error: null };
      };

      const builder = {
        select: () => builder,
        insert: (row: Row | Row[]) => {
          op = "insert";
          payload = Array.isArray(row) ? row[0]! : row;
          return builder;
        },
        update: (p: Row) => {
          op = "update";
          payload = p;
          return builder;
        },
        delete: () => {
          op = "delete";
          return builder;
        },
        eq: (col: string, val: unknown) => {
          filters.push(["eq", col, val]);
          return builder;
        },
        is: (col: string, val: unknown) => {
          filters.push(["is", col, val]);
          return builder;
        },
        in: (col: string, vals: unknown[]) => {
          filters.push(["in", col, vals]);
          return builder;
        },
        order: (col: string, opts?: { ascending?: boolean }) => {
          orderCols.push({ col, asc: opts?.ascending !== false });
          return builder;
        },
        limit: (n: number) => {
          maxRows = n;
          return builder;
        },
        maybeSingle: async () => {
          const res = execute();
          return { data: res.data[0] ?? null, error: res.error };
        },
        single: async () => {
          const res = execute();
          return { data: res.data[0] ?? null, error: res.error };
        },
        then: (resolve: (value: unknown) => void, reject?: (err: unknown) => void) =>
          Promise.resolve(execute()).then(resolve, reject),
      };
      return builder;
    },
  };
  return db;
}

const MEMBER_UID = "11111111-1111-4111-8111-111111111111";
const ADMIN_UID = "22222222-2222-4222-8222-222222222222";
const CLIENT_ID = "33333333-3333-4333-8333-333333333333";
const OTHER_CLIENT_ID = "44444444-4444-4444-8444-444444444444";

function makeCtx(overrides: Partial<McpAuthContext> = {}): McpAuthContext {
  return {
    keyId: "key-1",
    userId: MEMBER_UID,
    ownerName: "Ana",
    flavorId: "palo-alto",
    agentLabel: "Cursor",
    scopes: [
      "clients:read",
      "clients:write",
      "tasks:read",
      "tasks:write",
      "planner:read",
      "planner:write",
      "resources:read",
      "resources:write",
    ],
    isFlavorAdmin: false,
    authorBadge: "Ana · Agente (Cursor)",
    ...overrides,
  };
}

describe("MCP auth hardening", () => {
  it("returns null (401) when token owner was removed from user_flavors", async () => {
    const rawToken = "cgm_removed_user_token";
    const db = createFakeDb({
      agent_api_keys: [
        {
          id: "k1",
          user_id: MEMBER_UID,
          owner_name: "Ana",
          flavor_id: "palo-alto",
          agent_label: "Cursor",
          token_hash: hashAgentToken(rawToken),
          scopes: ["clients:read"],
          enabled: true,
          revoked_at: null,
        },
      ],
      user_flavors: [],
      profiles: [{ id: MEMBER_UID, approval_status: "approved" }],
    });

    const ctx = await authenticateMcpToken(db as never, rawToken);
    expect(ctx).toBeNull();
  });

  it("returns null (401) when token owner profile is not approved", async () => {
    const rawToken = "cgm_pending_user_token";
    const db = createFakeDb({
      agent_api_keys: [
        {
          id: "k2",
          user_id: MEMBER_UID,
          owner_name: "Ana",
          flavor_id: "palo-alto",
          agent_label: "Cursor",
          token_hash: hashAgentToken(rawToken),
          scopes: ["clients:read"],
          enabled: true,
          revoked_at: null,
        },
      ],
      user_flavors: [{ user_id: MEMBER_UID, flavor_id: "palo-alto", role: "member" }],
      profiles: [{ id: MEMBER_UID, approval_status: "pending" }],
    });

    const ctx = await authenticateMcpToken(db as never, rawToken);
    expect(ctx).toBeNull();
  });

  it("sets isFlavorAdmin when owner has role=admin in user_flavors", async () => {
    const rawToken = "cgm_admin_token";
    const db = createFakeDb({
      agent_api_keys: [
        {
          id: "k3",
          user_id: ADMIN_UID,
          owner_name: "Ian",
          flavor_id: "palo-alto",
          agent_label: "Antigravity",
          token_hash: hashAgentToken(rawToken),
          scopes: ["clients:read"],
          enabled: true,
          revoked_at: null,
        },
      ],
      user_flavors: [{ user_id: ADMIN_UID, flavor_id: "palo-alto", role: "admin" }],
      profiles: [{ id: ADMIN_UID, approval_status: "approved" }],
    });

    const ctx = await authenticateMcpToken(db as never, rawToken);
    expect(ctx).not.toBeNull();
    expect(ctx?.isFlavorAdmin).toBe(true);
  });
});

describe("MCP access control (partial scopes, flavor isolation, channel member_ids)", () => {
  const access: McpClientAccessMap = {
    isAdmin: false,
    flavorId: "palo-alto",
    userId: MEMBER_UID,
    fullClientIds: new Set([CLIENT_ID]),
    scopesByClientId: new Map([[OTHER_CLIENT_ID, new Set(["IG"])]]),
    visibleClientIds: new Set([CLIENT_ID, OTHER_CLIENT_ID]),
  };

  it("enforces partial client scopes on tasks", () => {
    expect(isClientVisible(access, "99999999-9999-4999-8999-999999999999")).toBe(false);
    expect(
      isTaskAllowed(access, {
        flavor_id: "palo-alto",
        client_id: OTHER_CLIENT_ID,
        platforms: ["IG"],
      }),
    ).toBe(true);
    expect(
      isTaskAllowed(access, {
        flavor_id: "palo-alto",
        client_id: OTHER_CLIENT_ID,
        platforms: ["TT"],
      }),
    ).toBe(false);
    expect(
      isTaskAllowed(access, {
        flavor_id: "fanger",
        client_id: CLIENT_ID,
      }),
    ).toBe(false);
  });

  it("respects chat_channels.member_ids for client channels", () => {
    expect(
      isChannelAllowed(access, {
        kind: "client",
        client_id: CLIENT_ID,
        member_ids: [ADMIN_UID],
      }),
    ).toBe(false);
    expect(
      isChannelAllowed(access, {
        kind: "client",
        client_id: CLIENT_ID,
        member_ids: [MEMBER_UID],
      }),
    ).toBe(true);
  });
});

describe("MCP tasks vs planner CRUD and date conversion", () => {
  it("parses YYYY-MM-DD to 0-based plan_month and formats back", () => {
    const parsed = parseIsoPlanDate("2026-12-31");
    expect(parsed).toEqual({
      plan_year: 2026,
      plan_month: 11,
      plan_day: 31,
      due_date: "2026-12-31",
    });
    expect(formatPlanDate(2026, 11, 31)).toBe("2026-12-31");
    expect(resolvePlanDate(undefined, new Date("2026-12-31T01:00:00Z")).due_date).toBe(
      "2026-12-30",
    );
  });

  it("create_task sets item_type='task' and does not show up in list_planner_entries", async () => {
    const db = createFakeDb({
      clients: [
        {
          id: CLIENT_ID,
          flavor_id: "palo-alto",
          name: "Cliente Demo",
          member_ids: [MEMBER_UID],
          dossier: {
            publicationPresets: [
              {
                id: "preset-reel",
                name: "Reel Viernes",
                referenceSuffix: "Reel_Semanal",
                weekdays: [5],
                contentType: "Reel",
                platforms: ["IG", "TT"],
                startTime: "18:00",
                internalNotes: "Publicar a las {{hora}}",
                notes: "Publicar a las {{hora}}",
              },
            ],
            publishLinkSlots: [],
          },
          deleted_at: null,
        },
      ],
      tasks: [],
      audit_log: [],
    });

    const ctx = makeCtx();
    const taskRes = await handleCreateTask(db as never, ctx, {
      clientId: CLIENT_ID,
      title: "Revisar campaña",
      dueDate: "2026-12-28",
    });
    expect((taskRes.task as Row).item_type).toBe("task");
    expect((taskRes.task as Row).plan_month).toBe(11);
    expect((taskRes.task as Row).plan_day).toBe(28);

    const plannerBefore = await handleListPlannerEntries(db as never, ctx, {
      clientId: CLIENT_ID,
    });
    expect(plannerBefore.count).toBe(0);

    // CRUD completo de Planificador con preset
    const createdEntry = await handleCreatePlannerEntry(db as never, ctx, {
      clientId: CLIENT_ID,
      date: "2026-12-29",
      presetId: "preset-reel",
    });
    expect(createdEntry.presetApplied).toBe("preset-reel");
    expect(createdEntry.entry.title).toBe("2026-12-29-Reel_Semanal");
    expect(createdEntry.entry.platforms).toEqual(["IG", "TT"]);
    expect(createdEntry.entry.notes).toBe("Publicar a las 18:00");

    const listed = await handleListPlannerEntries(db as never, ctx, {
      clientId: CLIENT_ID,
      fromDate: "2026-12-28",
      toDate: "2026-12-30",
    });
    expect(listed.count).toBe(1);

    const updated = await handleUpdatePlannerEntry(db as never, ctx, {
      entryId: createdEntry.entry.id,
      title: "Reel actualizado",
      pubCount: 2,
    });
    expect(updated.entry.title).toBe("Reel actualizado");
    expect(updated.entry.pubCount).toBe(2);

    const archived = await handleArchivePlannerEntry(db as never, ctx, {
      entryId: createdEntry.entry.id,
    });
    expect(archived.archived).toBe(true);

    const afterArchive = await handleListPlannerEntries(db as never, ctx, {
      clientId: CLIENT_ID,
    });
    expect(afterArchive.count).toBe(0);
  });
});

describe("create_client admin guard, read-only persistence, and SSRF protection", () => {
  it("blocks create_client for non-admin tokens", async () => {
    const db = createFakeDb({ clients: [], user_flavors: [], chat_channels: [], audit_log: [] });
    await expect(
      handleCreateClient(db as never, makeCtx({ isFlavorAdmin: false }), {
        name: "Nuevo Cliente",
      }),
    ).rejects.toThrow(/Solo administradores/);
  });

  it("allows create_client for flavor admins and creates client chat channel", async () => {
    const db = createFakeDb({
      clients: [],
      user_flavors: [{ user_id: ADMIN_UID, flavor_id: "palo-alto", role: "admin" }],
      chat_channels: [],
      audit_log: [],
    });
    const res = await handleCreateClient(
      db as never,
      makeCtx({ userId: ADMIN_UID, isFlavorAdmin: true }),
      { name: "Marca Nueva", industry: "Moda" },
    );
    expect((res.client as Row).name).toBe("Marca Nueva");
    expect((res.client as Row).member_ids).toEqual([ADMIN_UID]);
    expect(res.channelId).toBeTruthy();
  });

  it("blocks private, localhost, CGNAT, and IPv4-mapped IPv6 URLs in store validator", () => {
    expect(validatePublicStoreUrl("http://localhost:3000")).toBeNull();
    expect(validatePublicStoreUrl("http://127.0.0.1/api")).toBeNull();
    expect(validatePublicStoreUrl("http://169.254.169.254/latest/meta-data")).toBeNull();
    expect(validatePublicStoreUrl("http://100.64.0.1")).toBeNull();
    expect(validatePublicStoreUrl("http://[::ffff:127.0.0.1]")).toBeNull();
    expect(validatePublicStoreUrl("https://mitienda.com.ar")?.hostname).toBe("mitienda.com.ar");
  });

  it("does not persist catalogBenchmark when canPersist is false (clients:read)", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify([{ name: "Remera", prices: { price: "2500000", currency_code: "ARS", currency_minor_unit: 2 } }]), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const db = createFakeDb({ clients: [], client_ad_account_links: [] });
    const res = await handleEstimateClientEcommerceTicket(
      db as never,
      {
        id: CLIENT_ID,
        flavor_id: "palo-alto",
        name: "Tienda",
        website_url: "https://tienda-ejemplo.com",
        dossier: {},
      },
      { refresh: true },
      { canPersist: false },
    );
    expect(res.persisted).toBe(false);
    expect(db.updated.length).toBe(0);
    fetchSpy.mockRestore();
  });
});
