import { randomUUID } from "node:crypto";
import type { getSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  ensureAccessibleClient,
  isResourceAllowed,
  isTaskAllowed,
  loadMcpClientAccess,
  type TaskLikeForAccess,
} from "./accessControl";
import type { McpAuthContext } from "./agentKeys";
import { logMcpAudit } from "./auditLog";

type AdminDb = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function asString(value: unknown, maxLen = 10000): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

function asLimit(value: unknown, fallback = 40, max = 100): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(max, Math.round(n));
}

function assertUuid(value: unknown, label: string): string {
  const s = asString(value, 64);
  if (!UUID_RE.test(s)) throw new Error(`${label} debe ser un UUID válido.`);
  return s;
}

async function ensureTaskAccess(db: AdminDb, ctx: McpAuthContext, taskId: string) {
  const { data, error } = await db
    .from("tasks")
    .select(
      "id, client_id, flavor_id, created_by, assigned_to, assignee_ids, service_type, content_type, item_type, platforms, platform_statuses, dis_count, vid_count, pub_count",
    )
    .eq("id", taskId)
    .eq("flavor_id", ctx.flavorId)
    .is("deleted_at", null)
    .maybeSingle();
  if (error || !data) throw new Error("Tarea vinculada no encontrada en este flavor.");
  const access = await loadMcpClientAccess(db, ctx);
  if (!isTaskAllowed(access, data as unknown as TaskLikeForAccess)) {
    throw new Error("No tenés permiso para vincular o acceder a esta tarea.");
  }
}

async function loadAccessibleResource(db: AdminDb, ctx: McpAuthContext, resourceId: string) {
  const { data, error } = await db
    .from("resources")
    .select("id, client_id, task_id, title, description, url, entry_type, content, categories, pinned, updated_at, deleted_at")
    .eq("id", resourceId)
    .eq("flavor_id", ctx.flavorId)
    .maybeSingle();

  if (error || !data) throw new Error("Recurso no encontrado en este flavor.");
  const access = await loadMcpClientAccess(db, ctx);
  if (data.client_id) {
    await ensureAccessibleClient(db, ctx, String(data.client_id), access);
  }
  if (data.task_id) {
    await ensureTaskAccess(db, ctx, String(data.task_id));
  }
  return { resource: data, access };
}

export async function handleListResources(
  db: AdminDb,
  ctx: McpAuthContext,
  args: Record<string, unknown>,
) {
  const limit = asLimit(args.limit, 40, 100);
  const search = asString(args.search, 120).toLowerCase();
  const access = await loadMcpClientAccess(db, ctx);

  let query = db
    .from("resources")
    .select("id, client_id, task_id, title, description, url, entry_type, categories, pinned, updated_at, deleted_at")
    .eq("flavor_id", ctx.flavorId)
    .is("deleted_at", null)
    .order("pinned", { ascending: false })
    .order("updated_at", { ascending: false })
    .limit(Math.min(200, limit * 3));

  if (args.entryType === "link" || args.entryType === "sop") {
    query = query.eq("entry_type", args.entryType);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  const rows = (data ?? [])
    .filter((r) => isResourceAllowed(access, r))
    .filter((r) => {
      if (!search) return true;
      return `${r.title ?? ""} ${r.description ?? ""}`.toLowerCase().includes(search);
    })
    .slice(0, limit);

  return { count: rows.length, resources: rows };
}

export async function handleCreateResource(
  db: AdminDb,
  ctx: McpAuthContext,
  args: Record<string, unknown>,
) {
  const title = asString(args.title, 200);
  if (!title) throw new Error("title es obligatorio.");
  const entryType = args.entryType === "sop" ? "sop" : "link";
  const url = asString(args.url, 1000);
  const content = asString(args.content, 20000);
  const rawDesc = asString(args.description, 500);
  const description = rawDesc
    ? `${rawDesc} · (${ctx.authorBadge})`
    : `Agregado por ${ctx.authorBadge}`;
  const categories = Array.isArray(args.categories)
    ? args.categories
        .filter((c): c is string => typeof c === "string" && c.trim() !== "")
        .slice(0, 8)
    : [];
  const pinned = Boolean(args.pinned);

  const clientId = args.clientId ? assertUuid(args.clientId, "clientId") : null;
  const taskId = args.taskId ? assertUuid(args.taskId, "taskId") : null;
  if (clientId) await ensureAccessibleClient(db, ctx, clientId);
  if (taskId) await ensureTaskAccess(db, ctx, taskId);

  const { data, error } = await db
    .from("resources")
    .insert({
      id: randomUUID(),
      flavor_id: ctx.flavorId,
      client_id: clientId,
      task_id: taskId,
      title,
      description,
      kind: entryType === "sop" ? "doc" : "tool",
      url,
      entry_type: entryType,
      content,
      categories,
      pinned,
      created_by: ctx.userId,
      updated_at: new Date().toISOString(),
    })
    .select("id, client_id, task_id, title, entry_type, url, pinned")
    .single();

  if (error) throw new Error(error.message);

  await logMcpAudit(db, ctx, {
    section: "resources",
    action: "creó recurso",
    target: title,
    toolName: "create_resource",
    entityType: "resource",
    entityId: String(data.id),
    diff: { entryType, clientId, taskId, pinned },
  });

  return { resource: data, author: ctx.authorBadge };
}

export async function handleUpdateResource(
  db: AdminDb,
  ctx: McpAuthContext,
  args: Record<string, unknown>,
) {
  const resourceId = assertUuid(args.resourceId, "resourceId");
  const { resource, access } = await loadAccessibleResource(db, ctx, resourceId);
  if (resource.deleted_at) throw new Error("Este recurso está archivado.");

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  const diff: Record<string, unknown> = {};

  if (typeof args.title === "string") {
    const title = asString(args.title, 200);
    if (!title) throw new Error("title no puede quedar vacío.");
    updates.title = title;
    diff.title = { from: resource.title, to: title };
  }
  if (typeof args.description === "string") {
    updates.description = asString(args.description, 500);
    diff.description = "updated";
  }
  if (typeof args.url === "string") {
    updates.url = asString(args.url, 1000);
    diff.url = updates.url;
  }
  if (typeof args.content === "string") {
    updates.content = asString(args.content, 20000);
    diff.content = "updated";
  }
  if (Array.isArray(args.categories)) {
    updates.categories = args.categories
      .filter((c): c is string => typeof c === "string" && c.trim() !== "")
      .slice(0, 8);
    diff.categories = updates.categories;
  }
  if (typeof args.pinned === "boolean") {
    updates.pinned = args.pinned;
    diff.pinned = { from: resource.pinned, to: args.pinned };
  }
  if (args.clientId !== undefined) {
    if (args.clientId === null || args.clientId === "") {
      updates.client_id = null;
      diff.clientId = null;
    } else {
      const clientId = assertUuid(args.clientId, "clientId");
      await ensureAccessibleClient(db, ctx, clientId, access);
      updates.client_id = clientId;
      diff.clientId = clientId;
    }
  }
  if (args.taskId !== undefined) {
    if (args.taskId === null || args.taskId === "") {
      updates.task_id = null;
      diff.taskId = null;
    } else {
      const taskId = assertUuid(args.taskId, "taskId");
      await ensureTaskAccess(db, ctx, taskId);
      updates.task_id = taskId;
      diff.taskId = taskId;
    }
  }

  const { data, error } = await db
    .from("resources")
    .update(updates)
    .eq("id", resourceId)
    .eq("flavor_id", ctx.flavorId)
    .is("deleted_at", null)
    .select("id, client_id, task_id, title, url, entry_type, categories, pinned, updated_at")
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) throw new Error("Recurso no encontrado o archivado.");

  await logMcpAudit(db, ctx, {
    section: "resources",
    action: "actualizó recurso",
    target: String(data.title),
    toolName: "update_resource",
    entityType: "resource",
    entityId: resourceId,
    diff,
  });

  return { resource: data, updatedBy: ctx.authorBadge };
}

export async function handleArchiveResource(
  db: AdminDb,
  ctx: McpAuthContext,
  args: Record<string, unknown>,
) {
  const resourceId = assertUuid(args.resourceId, "resourceId");
  const { resource } = await loadAccessibleResource(db, ctx, resourceId);
  const now = new Date().toISOString();

  const { data, error } = await db
    .from("resources")
    .update({ deleted_at: now, updated_at: now })
    .eq("id", resourceId)
    .eq("flavor_id", ctx.flavorId)
    .is("deleted_at", null)
    .select("id, title, deleted_at")
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) throw new Error("Recurso no encontrado o ya archivado.");

  await logMcpAudit(db, ctx, {
    section: "resources",
    action: "archivó recurso",
    target: String(resource.title),
    toolName: "archive_resource",
    entityType: "resource",
    entityId: resourceId,
    diff: { deleted_at: now },
  });

  return { archived: true, resource: data, archivedBy: ctx.authorBadge };
}

export async function handleDeleteResource(
  db: AdminDb,
  ctx: McpAuthContext,
  args: Record<string, unknown>,
) {
  const resourceId = assertUuid(args.resourceId, "resourceId");
  const { resource } = await loadAccessibleResource(db, ctx, resourceId);

  const { error } = await db
    .from("resources")
    .delete()
    .eq("id", resourceId)
    .eq("flavor_id", ctx.flavorId);

  if (error) throw new Error(error.message);

  await logMcpAudit(db, ctx, {
    section: "resources",
    action: "eliminó recurso",
    target: String(resource.title),
    toolName: "delete_resource",
    entityType: "resource",
    entityId: resourceId,
  });

  return { deleted: true, resourceId, title: resource.title, deletedBy: ctx.authorBadge };
}
