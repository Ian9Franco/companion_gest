// Ejecutar desde frontend con Node. Los servicios y las credenciales son ficticios.
import ts from "typescript";
import fs from "node:fs";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {randomBytes} from "node:crypto";
const requireModule = createRequire(import.meta.url);
const origin = "http://localhost:3000";
Object.assign(process.env, {
  DRIVE_CLIENT_ID: "123-test",
  DRIVE_CLIENT_SECRET: "fake",
  DRIVE_PICKER_API_KEY: "fake",
  DRIVE_TEAM_ROOT_ID: "privateROOT",
  DRIVE_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
  NEXT_PUBLIC_APP_URL: origin,
});
function load(path, deps = {}) {
  const mod = { exports: {} };
  Function(
    "exports",
    "require",
    "module",
    ts.transpileModule(fs.readFileSync(path, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
  )(mod.exports, (key) => deps[key] ?? requireModule(key), mod);
  return mod.exports;
}
const model = load("lib/teamDrive.ts");
const server = load("lib/drive/server.ts", {
  "@/lib/teamDrive": model,
  "@/lib/supabase/admin": {},
  "@/lib/supabase/server": {},
});
const sealed = server.seal("private", "A");
assert.equal(server.unseal(sealed, "A"), "private");
assert.throws(() => server.unseal(sealed, "B"));
const dbdata = {
  profiles: ["alice", "bob", "carl"].map((id) => ({ id, name: id, approval_status: "approved" })),
  user_flavors: ["alice", "bob"]
    .map((user_id) => ({ user_id, flavor_id: "fanger" }))
    .concat(["alice", "carl"].map((user_id) => ({ user_id, flavor_id: "palo-alto" }))),
  drive_accounts: [
    { owner_id: "alice", id: "a1", secret: "s", email: "private@example.org", connected_at: "now" },
  ],
  drive_spaces: [
    {
      account_id: "a1",
      flavor_id: "fanger",
      id: "f",
      name: "f",
      managed: true,
      root_id: "privateF",
      permission: "edit",
      audience: "team",
      recipients: [],
    },
    {
      account_id: "a1",
      flavor_id: "palo-alto",
      id: "p",
      name: "p",
      managed: true,
      root_id: "privateP",
      permission: "edit",
      audience: "team",
      recipients: [],
    },
  ],
  drive_entries: [{ id: "e1", space_id: "p", google_id: "privateFile", name: "Confidential" }],
  drive_allocations: [],
  drive_activity: [],
};
const db = {
  from(table) {
    let rows = dbdata[table],
      fields,
      one = false,
      update;
    const b = {
      select(s) {
        fields = s;
        return b;
      },
      eq(k, v) {
        rows = rows.filter((r) => r[k] === v);
        return b;
      },
      not(k) {
        rows = rows.filter((r) => r[k] != null);
        return b;
      },
      in(k, a) {
        rows = rows.filter((r) => a.includes(r[k]));
        return b;
      },
      is(k) {
        rows = rows.filter((r) => r[k] == null);
        return b;
      },
      order() {
        return b;
      },
      range() {
        return b;
      },
      maybeSingle() {
        one = true;
        return b;
      },
      single() {
        one = true;
        return b;
      },
      update(data) {
        update = data;
        return b;
      },
      insert(data) {
        dbdata[table].push(data);
        return b;
      },
      then(done) {
        if (update) rows.forEach((row) => Object.assign(row, update));
        const data = rows.map((r) =>
          !fields || fields === "*"
            ? r
            : Object.fromEntries(fields.split(",").map((f) => [f.split(":")[0], r[f.split(":")[0]]])),
        );
        done({ data: one ? (data[0] ?? null) : data, error: null });
      },
    };
    return b;
  },
  rpc() {
    return { data: 0, error: null };
  },
};
let uid = "bob",
  flavor = "fanger",
  external = false;
global.fetch = async (url) => {
  assert.ok(String(url).startsWith("https://www.googleapis.com/drive/v3/files/private"));
  return Response.json({
    permissions: external ? [{ role: "owner" }, { role: "reader" }] : [{ role: "owner" }],
    parents: ["privateROOT"],
    ownedByMe: true,
    mimeType: model.folderType,
  });
};
const route = load("app/api/drive/route.ts", {
  "@/lib/teamDrive": model,
  "@/lib/drive/server": {
    ...server,
    session: async () => ({ db, uid, flavor }),
    access: async () => "fake",
  },
});
async function send(action, status, fields = {}, org = origin) {
  const res = await route.POST(
    new Request(origin + "/api/drive", {
      method: "POST",
      headers: { origin: org },
      body: JSON.stringify({ flavor, action, space: "f", account: "a1", ...fields }),
    }),
  );
  const body = await res.text();
  assert.equal(res.status, status, action + " " + body);
  if (uid === "bob")
    assert.doesNotMatch(
      body,
      /privateROOT|privateF|privateP|Confidential|private@example|google_id|root_id/,
    );
  return JSON.parse(body);
}
(async () => {
  assert.deepEqual(
    (await send("overview", 200)).spaces.map((s) => s.id),
    ["f"],
  );
  await send("overview", 403, {}, "https://example.org");
  await send("list", 200);
  await send("list", 403, { space: "p" });
  await send("list", 403, { flavor: "palo-alto" });
  await send("download", 403, { item: "e1" });
  await send("move", 403, { item: "e1" });
  await send("picker", 403);
  await send("disconnect", 403);
  await send("share", 403, { audience: "team", permission: "admin", recipients: [] });
  external = true;
  await send("list", 403);
  external = false;
  uid = "alice";
  await send("share", 403, { audience: "selected", permission: "view", recipients: ["carl"] });
  await send("share", 200, { audience: "selected", permission: "view", recipients: ["bob"] });
  uid = "bob";
  await send("list", 200);
  await send("upload", 403);
  await send("download", 403);
  dbdata.drive_spaces[0].audience = "private";
  await send("list", 403);
  dbdata.drive_spaces[0].audience = "team";
  dbdata.drive_accounts[0].secret = null;
  await send("list", 403);
  assert.deepEqual((await send("overview", 200)).spaces, []);
  console.log(
    "PASS role, origin, flavor, shared-root lockdown, recipient, private, disconnect, metadata isolation, authenticated encryption",
  );
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
