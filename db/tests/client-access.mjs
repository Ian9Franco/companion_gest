// Run with Node and @electric-sql/pglite installed outside the frontend.
// This database lives in memory. No Supabase URL or credentials are used.
import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const db = new PGlite();
const id = n => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const [owner, member, admin, foreign, pending, client, outside] = [1,2,3,4,5,6,7].map(id);
const run = async (sql, params = []) => (await db.query(sql, params)).rows;
const as = uid => run("select set_config('test.uid',$1,false)", [uid]);
const list = async () => (await run("select list_client_access() as data"))[0].data;
const titles = async () => (await run("select title from tasks order by title")).map(t => t.title);
const request = (scopes, cid = client) => run("select request_client_access($1,$2)", [cid, scopes]);
const assign = (scopes, expected = [], uid = member, cid = client) =>
  run("select admin_set_client_access($1,$2,'set',null,$3,$4)", [cid,uid,scopes,expected]);
const decide = (rid, action) =>
  run("select admin_set_client_access($1,$2,$3,$4)", [client,member,action,rid]);

// Minimal pre-migration schema. Keep the legacy inline policy for upsert coverage.
await db.exec(`
  create role authenticated; create role service_role; create role anon;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select current_setting('test.uid')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select 'authenticated'::text $$;
  create type public.profile_approval_status as enum ('pending','approved','rejected');
  create table signup_approval_tokens (
    token text primary key, user_id uuid, target_flavor_id text,
    expires_at timestamptz default now() + interval '1 hour',
    used_at timestamptz, decision profile_approval_status
  );
  create table flavor_access_requests (
    id uuid primary key default gen_random_uuid(), user_id uuid, target_flavor_id text,
    created_at timestamptz default now(), decided_at timestamptz,
    status profile_approval_status default 'pending'
  );
  create table profiles(id uuid primary key, flavor_id text, active_flavor_id text, display_name text, email text,
    approval_status profile_approval_status default 'approved', app_role text default 'member',
    created_at timestamptz default now(), is_agent boolean default false);
  create table user_flavors(user_id uuid, flavor_id text, role text, primary key(user_id, flavor_id));
  create function current_user_flavor() returns text language sql stable security definer as $$
    select coalesce(active_flavor_id,flavor_id) from public.profiles where id=auth.uid() and approval_status='approved'
  $$;
  create table clients(id uuid primary key, flavor_id text, name text, dossier jsonb, website_url text,
    member_ids text[], archived_at timestamptz, deleted_at timestamptz);
  create table tasks(id uuid primary key default gen_random_uuid(), client_id uuid, flavor_id text default 'fanger',
    title text, created_by uuid, assigned_to uuid, assignee_ids text[] default '{}', deleted_at timestamptz,
    platforms text[], platform_statuses jsonb, item_type text, service_type text, content_type text,
    dis_count int, pub_count int, vid_count int);
  create table resources(id uuid primary key default gen_random_uuid(), client_id uuid, task_id uuid);
  create table task_comments(task_id uuid, flavor_id text, author_id uuid);
  create table task_reads(task_id uuid);
  create table resource_comments(resource_id uuid);
  create table chat_channels(client_id uuid);
  create table client_monthly_archives(client_id uuid);
  create table workspace_snapshots(id int);
  create table audit_log(flavor_id text, section text, action text);
  create table notifications(flavor_id text, source_task_id uuid, source_message_id uuid, link_href text);
  create table team_messages(id uuid);
  create function can_read_team_channel(text) returns boolean language sql as $$ select false $$;
  create function archive_client_month(uuid,int,int,boolean,text) returns int language sql as $$ select 1 $$;
  grant usage on schema auth to authenticated;
  grant select,insert,update,delete on all tables in schema public to authenticated;
  alter table clients enable row level security;
  create policy legacy on clients to authenticated
    using (flavor_id=current_user_flavor() and auth.uid()::text=any(member_ids))
    with check (flavor_id=current_user_flavor() and auth.uid()::text=any(member_ids));
  alter table resources enable row level security;
  create policy legacy on resources using(true);
  alter table tasks enable row level security;
  create policy "Client members access tasks" on tasks to authenticated using(true);
  alter table task_comments enable row level security;
  create policy "Read task comments" on task_comments for select using(true);
  create policy "Insert task comments" on task_comments for insert with check(true);
  create policy "Same flavor read audit" on audit_log for select using(true);

  insert into profiles(id,flavor_id,app_role,approval_status) values
    ('${owner}','fanger','member','approved'), ('${member}','fanger','member','approved'),
    ('${admin}','palo-alto','admin','approved'), ('${foreign}','companion','admin','approved'),
    ('${pending}','fanger','member','pending');
  update profiles set active_flavor_id='fanger' where id='${admin}';
  insert into user_flavors select id,flavor_id,app_role from profiles;
  insert into user_flavors values ('${admin}','fanger','admin');
  insert into clients values
    ('${client}','fanger','Local','{"brief":"secret","socialLinks":[{"platform":"Brevo"}],
       "services":[{"type":"Branding & Diseño"},{"type":"Marketing Digital","active":false}]}',
       'secret',array['${owner}'],null,null),
    ('${outside}','companion','Outside','{}',null,'{}',null,null),
    ('${id(8)}','fanger','Archived','{}',null,'{}',now(),null);
  insert into tasks(title,client_id,content_type,platform_statuses) values
    ('Web','${client}','Web',null),('Design','${client}','Diseño',null),
    ('Story','${client}','Video','{"IH":"pendiente"}'),('General',null,null,null);
  insert into tasks(title,assigned_to) values ('Private','${owner}');
  insert into tasks(title,flavor_id) values ('Other agency','companion');
  insert into resources(task_id) select id from tasks where title='Web';
  insert into resources(client_id) values(null),('${client}');
`);
const migration = readFileSync(new URL("../../supabase/migrations/20261215170000_client_access.sql",import.meta.url),"utf8");
const crossFlavor = readFileSync(new URL("../../supabase/migrations/20261215180000_client_access_admin_cross_flavor.sql",import.meta.url),"utf8");
await db.exec(migration);
await db.exec(crossFlavor);
await db.exec("set role authenticated");
await as(pending);
await assert.rejects(run("select task_push_recipients(null,null)"), {code:"42501"});
await assert.rejects(list(), {code:"42501"});
await assert.rejects(run("update profiles set approval_status='approved' where id=auth.uid()"), {code:"42501"});
await as(member);
assert.deepEqual(await titles(), ["General"]);
assert.equal((await run("select * from resources")).length,1);
assert.equal((await run("select * from clients")).length,0);
const directory = await list();
assert.equal(directory.clients.length,1);
assert.deepEqual(directory.clients[0].detected, ["EM","IG","dis","vid","web"]);
assert.equal(directory.members.length,0);
assert.ok(!JSON.stringify(directory).includes("secret"));
await assert.rejects(run("select * from workspace_snapshots"), {code:"42501"});
await assert.rejects(run("select * from client_assignments"), {code:"42501"});
await assert.rejects(assign(["all"]), {code:"42501"});
await assert.rejects(request(["all"],outside), {code:"42501"});
await assert.rejects(request(["all"],id(8)), {code:"42501"});
for (const invalid of [[], ["fake"], ["IG","all"], ["IG","IG"], [null]]) {
  await assert.rejects(request(invalid), {code:"22023"});
}
await assert.rejects(run("insert into chat_channels(client_id) values($1)",[client]), {code:"42501"});
await assert.rejects(run("insert into tasks(client_id,title) values($1,'Protected')",[client]), {code:"42501"});
await request(["IG","EM"]);
await assert.rejects(request(["web"]), {code:"23505"});
const rid = (await list()).requests[0].id;
await as(admin);
await run("update profiles set active_flavor_id='palo-alto' where id=$1", [admin]);
assert.equal((await list()).requests.find((r) => r.id === rid)?.id, rid);
await run("update profiles set active_flavor_id='fanger' where id=$1", [admin]);
await as(foreign);
await assert.rejects(decide(rid,"approve"), {code:"42501"});
await as(admin);
assert.equal((await list()).requests[0].id,rid);
await assert.rejects(assign(["all"],[],foreign), {code:"42501"});
await assert.rejects(assign(["all"],[],pending), {code:"42501"});
await decide(rid,"approve");
await assert.rejects(decide(rid,"reject"), {code:"P0002"});
await as(member);
assert.deepEqual(await titles(),["General","Story"]);
assert.equal((await run("select * from resources")).length,2);
await run("insert into task_comments select id, flavor_id, auth.uid() from tasks where title='General'");
assert.equal((await run("select * from task_comments")).length,1);
await assert.rejects(run("update tasks set platform_statuses='{}' where title='Story'"), {code:"42501"});
await run("update clients set member_ids=array[auth.uid()::text]");
assert.deepEqual((await run("select member_ids from clients"))[0].member_ids, [owner]);
await request(["web"]);
await as(admin);
await decide((await list()).requests[0].id,"reject");
await as(member);
assert.equal((await list()).requests[0].status,"rejected");
await request(["dis"]);
await as(admin);
await decide((await list()).requests[0].id,"approve");
await as(member);
assert.deepEqual(await titles(),["Design","General","Story"]);
await as(admin);
await assert.rejects(assign(["all"]), {code:"P0002"});
await assign(["all"],["IG","EM","dis"]);
await as(member);
assert.deepEqual(await titles(),["Design","General","Story","Web"]);
await as(admin);
await assign(["web"],["all"]);
await as(member);
assert.deepEqual(await titles(),["General","Web"]);
await as(admin);
await assign([],["web"]);
await assign(['pub'],[],member,client);
await assign([],['pub']);
await as(member);
assert.deepEqual(await titles(),["General"]);
assert.equal((await run("select * from clients")).length,0);
await as(owner);
assert.deepEqual(await titles(),["Design","General","Private","Story","Web"]);
await run("insert into clients(id,flavor_id,name,member_ids) values($1,'fanger','Edited',$2) on conflict (id) do update set member_ids=excluded.member_ids, name=excluded.name returning id",[client,[owner,member]]);
assert.deepEqual((await run("select member_ids from clients"))[0].member_ids,[owner]);
await db.exec("reset role");
const delivered = await run("select task_push_recipients(id,$1) as recipient from tasks where title='Web'", [[owner,member,admin]]);
assert.deepEqual(delivered,[{recipient:owner}]);
// Apply both follow-up migrations against the same schema used by the existing tests.
for (const name of [
  "20261217190000_flavor_access_member_default.sql",
  "20261217200000_authorize_by_flavor_membership.sql",
]) {
  await db.exec(readFileSync(new URL("../../supabase/migrations/" + name, import.meta.url), "utf8"));
}
await run("update user_flavors set role='member' where user_id=$1 and flavor_id='fanger'", [admin]);
await run("insert into profiles(id,flavor_id,app_role,approval_status) values ($1,'palo-alto','member','pending')", [id(9)]);
const paloClient = id(10);
await run("insert into clients(id,flavor_id,name,member_ids) values ($1,'palo-alto','Palo Alto','{}')", [paloClient]);
await run("insert into flavor_access_requests(user_id,target_flavor_id) values ($1,'palo-alto'), ($1,'fanger')", [foreign]);
await run("insert into signup_approval_tokens(token,user_id,target_flavor_id) values ('fixture-email',$1,'palo-alto')", [member]);

await as(admin);
assert.deepEqual(await run("select is_flavor_admin('palo-alto') as palo, is_flavor_admin('fanger') as fanger"), [{ palo: true, fanger: false }]);
assert.deepEqual(await run("select client_ad_push_recipients($1) as recipient", [client]), [{ recipient: owner }]);
assert.deepEqual(await run("select client_ad_push_recipients($1) as recipient", [paloClient]), [{ recipient: admin }]);
await db.exec("set role authenticated");

// The active flavor is Fanger. A Palo Alto admin can still manage requests for Palo Alto.
assert.equal((await list()).admin, false);
await assert.rejects(assign(["all"]), {code:"42501"});
assert.deepEqual(await run("select flavor_id from admin_list_pending_signups()"), [{ flavor_id: "palo-alto" }]);
assert.deepEqual(await run("select flavor_id from admin_list_pending_flavor_requests()"), [{ flavor_id: "palo-alto" }]);
const signupDecision = async (user) => (await run("select admin_apply_signup_approval($1,'approved') as data", [user]))[0].data;
assert.equal((await signupDecision(pending)).error, "forbidden");
assert.equal((await signupDecision(id(9))).ok, true);
const flavorDecision = async (flavor) => (await run("select admin_apply_flavor_access($1,$2,'approved') as data", [foreign, flavor]))[0].data;
assert.equal((await flavorDecision("fanger")).error, "forbidden");
assert.equal((await flavorDecision("palo-alto")).ok, true);
await assert.rejects(run("select apply_signup_approval_decision('fixture-email','approved')"), {code:"42501"});

await run("update profiles set active_flavor_id='palo-alto' where id=$1", [admin]);
assert.equal((await list()).admin, true);
await db.exec("reset role");
await db.exec("set role service_role");
await run("select apply_signup_approval_decision('fixture-email','approved')");
await db.exec("reset role");
assert.deepEqual(await run("select flavor_id, role from user_flavors where user_id=$1 order by flavor_id", [admin]), [
  { flavor_id: "fanger", role: "member" },
  { flavor_id: "palo-alto", role: "admin" },
]);
assert.deepEqual(await run("select role from user_flavors where user_id in ($1,$2) and flavor_id='palo-alto' order by user_id", [foreign, member]), [{ role: "member" }, { role: "member" }]);
await db.close();
console.log("Client access RPC and RLS checks passed.");
