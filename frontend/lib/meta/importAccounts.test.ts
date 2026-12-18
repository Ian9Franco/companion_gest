import { describe, expect, it } from "vitest";
import { importMetaAccounts } from "@/lib/meta/importAccounts";

type ClientFixture = { id: string; name: string; flavor_id: string };

function createFakeDb(opts: {
  links?: Array<{ external_account_id: string; client_id: string }>;
  clients?: Record<string, ClientFixture>;
  linkInsertError?: { code?: string; message?: string } | null;
}) {
  const state = {
    createdClients: [] as Array<Record<string, unknown>>,
    insertedLinks: [] as Array<Record<string, unknown>>,
    deletedClients: [] as string[],
  };
  let nextClient = 1;

  const db = {
    state,
    from(table: string) {
      if (table === "client_ad_account_links") {
        return {
          select() {
            const rows = [...(opts.links ?? [])];
            const q = {
              eq() {
                return q;
              },
              then(resolve: (result: { data: unknown; error: null }) => void) {
                resolve({ data: rows, error: null });
              },
            };
            return q;
          },
          insert(payload: Record<string, unknown>) {
            state.insertedLinks.push(payload);
            const error = opts.linkInsertError ?? null;
            return {
              then(resolve: (result: { error: typeof error }) => void) {
                resolve({ error });
              },
            };
          },
        };
      }

      if (table === "clients") {
        return {
          select(columns: string) {
            if (columns.includes("flavor_id")) {
              const q = {
                id: "",
                eq(_column: string, value: string) {
                  q.id = value;
                  return q;
                },
                is() {
                  return q;
                },
                async maybeSingle() {
                  return { data: opts.clients?.[q.id] ?? null, error: null };
                },
              };
              return q;
            }
            return {
              in(_column: string, ids: string[]) {
                const rows = ids
                  .map((id) => opts.clients?.[id])
                  .filter((client): client is ClientFixture => Boolean(client))
                  .map((client) => ({ id: client.id, name: client.name }));
                return {
                  is() {
                    return {
                      then(resolve: (result: { data: unknown; error: null }) => void) {
                        resolve({ data: rows, error: null });
                      },
                    };
                  },
                };
              },
            };
          },
          insert(payload: Record<string, unknown>) {
            state.createdClients.push(payload);
            const created = { id: `created-${nextClient++}`, name: payload.name };
            return {
              select() {
                return {
                  async single() {
                    return { data: created, error: null };
                  },
                };
              },
            };
          },
          delete() {
            return {
              eq(_column: string, value: string) {
                state.deletedClients.push(value);
                return {
                  then(resolve: (result: { error: null }) => void) {
                    resolve({ error: null });
                  },
                };
              },
            };
          },
        };
      }

      throw new Error(`unexpected table ${table}`);
    },
  };
  return db;
}

describe("importMetaAccounts", () => {
  it("creates a client and links a new account in create mode", async () => {
    const db = createFakeDb({});

    const summary = await importMetaAccounts(db as never, {
      flavor: "fanger",
      uid: "user-1",
      accounts: [
        {
          accountId: "123",
          accountName: "Cuenta Uno",
          mode: "create",
          industryCategory: "Salud",
        },
      ],
    });

    expect(summary).toMatchObject({
      createdClients: 1,
      linkedAccounts: 1,
      skipped: 0,
      errors: 0,
    });
    expect(summary.results[0]).toMatchObject({
      accountId: "act_123",
      status: "created",
      clientId: "created-1",
      clientName: "Cuenta Uno",
    });
    expect(db.state.createdClients[0]).toMatchObject({
      flavor_id: "fanger",
      name: "Cuenta Uno",
      industry_category: "Salud",
      palette: "sage",
      member_ids: ["user-1"],
    });
    expect(db.state.insertedLinks[0]).toMatchObject({
      client_id: "created-1",
      flavor_id: "fanger",
      source: "meta",
      external_account_id: "act_123",
      active: true,
      created_by: "user-1",
    });
  });

  it("links an account to an existing client in link mode", async () => {
    const db = createFakeDb({
      clients: {
        "client-1": { id: "client-1", name: "Cliente Uno", flavor_id: "fanger" },
      },
    });

    const summary = await importMetaAccounts(db as never, {
      flavor: "fanger",
      uid: "user-1",
      accounts: [
        {
          accountId: "act_456",
          accountName: "Cuenta Dos",
          mode: "link",
          clientId: "client-1",
        },
      ],
    });

    expect(summary).toMatchObject({
      createdClients: 0,
      linkedAccounts: 1,
      skipped: 0,
      errors: 0,
    });
    expect(summary.results[0]).toMatchObject({
      accountId: "act_456",
      status: "linked",
      clientId: "client-1",
      clientName: "Cliente Uno",
    });
    expect(db.state.createdClients).toHaveLength(0);
    expect(db.state.insertedLinks[0]).toMatchObject({
      client_id: "client-1",
      external_account_id: "act_456",
    });
  });

  it("skips accounts already linked in the flavor", async () => {
    const db = createFakeDb({
      links: [{ external_account_id: "act_123", client_id: "client-1" }],
      clients: {
        "client-1": { id: "client-1", name: "Cliente Uno", flavor_id: "fanger" },
      },
    });

    const summary = await importMetaAccounts(db as never, {
      flavor: "fanger",
      uid: "user-1",
      accounts: [
        {
          accountId: "act_123",
          accountName: "Cuenta Uno",
          mode: "link",
          clientId: "client-1",
        },
      ],
    });

    expect(summary).toMatchObject({
      createdClients: 0,
      linkedAccounts: 0,
      skipped: 1,
      errors: 0,
    });
    expect(summary.results[0]).toMatchObject({
      status: "skipped",
      clientName: "Cliente Uno",
      message: "Ya vinculada a Cliente Uno",
    });
    expect(db.state.insertedLinks).toHaveLength(0);
  });

  it("treats a duplicate link (23505) as skipped and removes the newly created client", async () => {
    const db = createFakeDb({
      linkInsertError: { code: "23505", message: "duplicate key value" },
    });

    const summary = await importMetaAccounts(db as never, {
      flavor: "fanger",
      uid: "user-1",
      accounts: [
        {
          accountId: "act_789",
          accountName: "Cuenta Tres",
          mode: "create",
        },
      ],
    });

    expect(summary).toMatchObject({
      createdClients: 0,
      linkedAccounts: 0,
      skipped: 1,
      errors: 0,
    });
    expect(summary.results[0]).toMatchObject({
      accountId: "act_789",
      status: "skipped",
    });
    expect(db.state.deletedClients).toEqual(["created-1"]);
  });

  it("reports invalid IDs and missing link targets as errors without writing", async () => {
    const db = createFakeDb({});

    const summary = await importMetaAccounts(db as never, {
      flavor: "fanger",
      uid: "user-1",
      accounts: [
        { accountId: "act_abc", mode: "create" },
        { accountId: "act_111", mode: "link" },
      ],
    });

    expect(summary).toMatchObject({
      createdClients: 0,
      linkedAccounts: 0,
      skipped: 0,
      errors: 2,
    });
    expect(summary.results.every((row) => row.status === "error")).toBe(true);
    expect(db.state.createdClients).toHaveLength(0);
    expect(db.state.insertedLinks).toHaveLength(0);
  });
});
