import { describe, expect, it } from "vitest";
import {
  handleGetResource,
  handleUpdateResource,
  handleUploadResourceMedia,
} from "./resourceHandlers";
import type { McpAuthContext } from "./agentKeys";

const RESOURCE_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "22222222-2222-4222-8222-222222222222";

const adminCtx: McpAuthContext = {
  keyId: "k1",
  userId: USER_ID,
  ownerName: "Ian",
  flavorId: "fanger",
  agentLabel: "Antigravity",
  scopes: ["resources:read", "resources:write"],
  isFlavorAdmin: true,
  authorBadge: "Ian · Agente (Antigravity)",
};

function makeDb() {
  const row: Record<string, unknown> = {
    id: RESOURCE_ID,
    flavor_id: "fanger",
    client_id: null,
    task_id: null,
    title: "Cómo trabajar un avatar",
    description: "Guía interna",
    url: "",
    entry_type: "link",
    content: "# Paso 1\nSubir referencia.",
    categories: ["Diseño"],
    pinned: false,
    created_by: USER_ID,
    updated_at: "2026-12-31T00:00:00Z",
    deleted_at: null,
  };
  let uploadedPath = "";

  const db = {
    storage: {
      from: (bucket: string) => {
        expect(bucket).toBe("resource-media");
        return {
          upload: async (path: string) => {
            uploadedPath = path;
            return { error: null };
          },
          getPublicUrl: (path: string) => ({
            data: { publicUrl: `https://cdn.test/storage/v1/object/public/resource-media/${path}` },
          }),
        };
      },
    },
    from: (table: string) => {
      if (table === "user_flavors") {
        const memberRows = [
          {
            user_id: USER_ID,
            profiles: { id: USER_ID, display_name: "Ian", email: "ian@test.com" },
          },
          {
            user_id: "33333333-3333-4333-8333-333333333333",
            profiles: {
              id: "33333333-3333-4333-8333-333333333333",
              display_name: "SofiC",
              email: "sofi@test.com",
            },
          },
        ];
        return {
          select: () => ({
            eq: () => ({
              in: async (_col: string, ids: string[]) => ({
                data: memberRows.filter((r) => ids.includes(r.user_id)),
                error: null,
              }),
              then: (resolve: (val: { data: typeof memberRows; error: null }) => unknown) =>
                Promise.resolve({ data: memberRows, error: null }).then(resolve),
            }),
          }),
        };
      }
      if (table === "clients") {
        return {
          select: () => ({
            eq: () => ({
              is: async () => ({ data: [], error: null }),
            }),
          }),
        };
      }
      if (table === "audit_log") {
        return { insert: async () => ({ data: null, error: null }) };
      }
      if (table === "resources") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: row, error: null }),
              }),
            }),
          }),
          update: (updates: Record<string, unknown>) => {
            Object.assign(row, updates);
            return {
              eq: () => ({
                eq: () => ({
                  is: () => ({
                    select: () => ({
                      maybeSingle: async () => ({ data: row, error: null }),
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
    getUploadedPath: () => uploadedPath,
  };

  return db;
}

describe("MCP resource migration tools", () => {
  it("reads full resource content via get_resource", async () => {
    const db = makeDb();
    const res = await handleGetResource(db as never, adminCtx, { resourceId: RESOURCE_ID });
    expect(res.resource.content).toContain("# Paso 1");
    expect(res.resource.categories).toEqual(["Diseño"]);
  });

  it("allows changing entryType in update_resource and syncs kind", async () => {
    const db = makeDb();
    const res = await handleUpdateResource(db as never, adminCtx, {
      resourceId: RESOURCE_ID,
      entryType: "sop",
      authorName: "SofiC",
    });
    expect(res.resource.entry_type).toBe("sop");
    expect(res.resource.created_by).toBe("33333333-3333-4333-8333-333333333333");
    expect(res.resource.authorName).toBe("SofiC");
  });

  it("uploads base64 image isolated by flavor and blocks invalid MIME / private hosts", async () => {
    const db = makeDb();
    const tinyPng = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).toString("base64");
    const up = await handleUploadResourceMedia(db as never, adminCtx, {
      resourceId: RESOURCE_ID,
      fileName: "Avatar Guía.png",
      mimeType: "image/png",
      base64: tinyPng,
    });
    expect(up.path.startsWith(`fanger/${RESOURCE_ID}/`)).toBe(true);
    expect(up.path.endsWith("avatar-guia.png")).toBe(true);
    expect(up.markdown).toBe(`![Avatar Guía](${up.url})`);

    await expect(
      handleUploadResourceMedia(db as never, adminCtx, {
        fileName: "script.svg",
        mimeType: "image/svg+xml",
        base64: tinyPng,
      }),
    ).rejects.toThrow(/mimeType/i);

    await expect(
      handleUploadResourceMedia(db as never, adminCtx, {
        fileName: "ssrf.png",
        mimeType: "image/png",
        sourceUrl: "https://localhost/internal.png",
      }),
    ).rejects.toThrow(/host público/i);
  });
});
