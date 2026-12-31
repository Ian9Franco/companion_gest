import { randomUUID } from "node:crypto";
import type { getSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  ensureAccessibleClient,
  isTaskAllowed,
  loadMcpClientAccess,
  type TaskLikeForAccess,
} from "./accessControl";
import type { McpAuthContext } from "./agentKeys";
import { logMcpAudit } from "./auditLog";
import { parseIsoPlanDate, resolvePlanDate } from "./dateHelpers";

type AdminDb = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const VALID_TASK_STATUSES = new Set([
  "a_planificar",
  "planificada",
  "en_progreso",
  "en_revision",
  "completada",
  "descartada",
]);
export const VALID_PRIORITIES = new Set(["alta", "media", "normal"]);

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

function parseUuidArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(
      value
        .filter((v): v is string => typeof v === "string" && UUID_RE.test(v.trim()))
        .map((v) => v.trim()),
    ),
  );
}

export async function validateFlavorUserIds(
  db: AdminDb,
  flavorId: string,
  userIds: string[],
): Promise<string[]> {
  if (userIds.length === 0) return [];
  const { data, error } = await db
    .from("user_flavors")
    .select("user_id")
    .eq("flavor_id", flavorId)
    .in("user_id", userIds);
  if (error) throw new Error(error.message);
  const allowed = new Set((data ?? []).map((r) => String(r.user_id)));
  return userIds.filter((id) => allowed.has(id));
}

export async function syncTaskAssigneesTable(
  db: AdminDb,
  flavorId: string,
  taskId: string,
  assigneeIds: string[],
): Promise<void> {
  await db.from("task_assignees").delete().eq("task_id", taskId);
  if (assigneeIds.length === 0) return;
  const rows = assigneeIds.map((userId) => ({
    flavor_id: flavorId,
    task_id: taskId,
    user_id: userId,
  }));
  await db.from("task_assignees").insert(rows);
}

function sanitizeSubtasks(raw: unknown): Array<{ id: string; title: string; completed: boolean }> {
  if (!Array.isArray(raw)) return [];
  const out: Array<{ id: string; title: string; completed: boolean }> = [];
  for (const item of raw.slice(0, 50)) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const title = asString(rec.title, 200);
    if (!title) continue;
    const id = asString(rec.id, 64) || `st-${randomUUID().slice(0, 8)}`;
    out.push({ id, title, completed: Boolean(rec.completed) });
  }
  return out;
}

const TASK_SELECT =
  "id, client_id, flavor_id, created_by, item_type, title, description, status, priority, service_type, content_type, due_date, plan_year, plan_month, plan_day, assigned_to, assignee_ids, progress, subtasks, platforms, platform_statuses, pub_count, dis_count, vid_count, updated_at, deleted_at";

async function loadAccessibleTask(
  db: AdminDb,
  ctx: McpAuthContext,
  taskId: string,
) {
  const { data, error } = await db
    .from("tasks")
    .select(TASK_SELECT)
    .eq("id", taskId)
    .eq("flavor_id", ctx.flavorId)
    .is("deleted_at", null)
    .maybeSingle();

  if (error || !data) throw new Error("Tarea no encontrada en este flavor.");
  const access = await loadMcpClientAccess(db, ctx);
  if (!isTaskAllowed(access, data as unknown as TaskLikeForAccess)) {
    throw new Error("No tenés permiso para acceder a esta tarea.");
  }
  return { task: data, access };
}

export async function handleListTasks(
  db: AdminDb,
  ctx: McpAuthContext,
  args: Record<string, unknown>,
) {
  const limit = asLimit(args.limit, 40, 100);
  const access = await loadMcpClientAccess(db, ctx);
  const itemTypeFilter =
    args.itemType === "task" || args.itemType === "publication" ? args.itemType : null;

  let query = db
    .from("tasks")
    .select(TASK_SELECT)
    .eq("flavor_id", ctx.flavorId)
    .is("deleted_at", null)
    .order("updated_at", { ascending: false })
    .limit(Math.min(250, limit * 3));

  if (args.clientId) {
    const clientId = assertUuid(args.clientId, "clientId");
    await ensureAccessibleClient(db, ctx, clientId, access);
    query = query.eq("client_id", clientId);
  }
  if (typeof args.status === "string" && VALID_TASK_STATUSES.has(args.status)) {
    query = query.eq("status", args.status);
  }
  if (itemTypeFilter) {
    query = query.eq("item_type", itemTypeFilter);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  const visible = (data ?? [])
    .filter((t) => isTaskAllowed(access, t as unknown as TaskLikeForAccess))
    .slice(0, limit);

  return { count: visible.length, tasks: visible };
}

export async function handleCreateTask(
  db: AdminDb,
  ctx: McpAuthContext,
  args: Record<string, unknown>,
) {
  const clientId = assertUuid(args.clientId, "clientId");
  const title = asString(args.title, 200);
  if (!title) throw new Error("title es obligatorio.");
  await ensureAccessibleClient(db, ctx, clientId);

  const rawDesc = asString(args.description, 4000);
  const description = rawDesc
    ? `${rawDesc}\n\n— Creada por ${ctx.authorBadge}`
    : `Creada por ${ctx.authorBadge}`;
  const status =
    typeof args.status === "string" && VALID_TASK_STATUSES.has(args.status)
      ? args.status
      : "a_planificar";
  const priority =
    typeof args.priority === "string" && VALID_PRIORITIES.has(args.priority)
      ? args.priority
      : "media";
  const serviceType = asString(args.serviceType, 60) || "General";

  // Derivar plan_year / plan_month(0-11) / plan_day de dueDate o de hoy (America/Argentina/Buenos_Aires).
  const planParts = resolvePlanDate(args.dueDate);
  const dueDate = parseIsoPlanDate(args.dueDate)?.due_date ?? null;
  const assigneeIds = await validateFlavorUserIds(
    db,
    ctx.flavorId,
    parseUuidArray(args.assigneeIds),
  );
  const subtasks = sanitizeSubtasks(args.subtasks);

  const { data, error } = await db
    .from("tasks")
    .insert({
      flavor_id: ctx.flavorId,
      client_id: clientId,
      item_type: "task",
      title,
      description,
      status,
      priority,
      service_type: serviceType,
      due_date: dueDate,
      plan_year: planParts.plan_year,
      plan_month: planParts.plan_month,
      plan_day: planParts.plan_day,
      assigned_to: assigneeIds[0] ?? null,
      assignee_ids: assigneeIds,
      subtasks,
      created_by: ctx.userId,
    })
    .select("id, client_id, item_type, title, status, priority, due_date, plan_year, plan_month, plan_day, assignee_ids")
    .single();

  if (error) throw new Error(error.message);
  if (assigneeIds.length > 0) {
    await syncTaskAssigneesTable(db, ctx.flavorId, String(data.id), assigneeIds);
  }

  await logMcpAudit(db, ctx, {
    section: "tasks",
    action: "creó tarea",
    target: title,
    toolName: "create_task",
    entityType: "task",
    entityId: String(data.id),
    diff: { clientId, item_type: "task", status, priority, due_date: dueDate },
  });

  return { task: data, author: ctx.authorBadge };
}

export async function handleUpdateTask(
  db: AdminDb,
  ctx: McpAuthContext,
  args: Record<string, unknown>,
) {
  const taskId = assertUuid(args.taskId, "taskId");
  const { task } = await loadAccessibleTask(db, ctx, taskId);
  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  const diff: Record<string, unknown> = {};

  if (typeof args.title === "string") {
    const title = asString(args.title, 200);
    if (!title) throw new Error("title no puede quedar vacío.");
    updates.title = title;
    diff.title = { from: task.title, to: title };
  }
  if (typeof args.description === "string") {
    updates.description = asString(args.description, 4000);
    diff.description = "updated";
  }
  if (typeof args.priority === "string") {
    if (!VALID_PRIORITIES.has(args.priority)) throw new Error("priority inválida.");
    updates.priority = args.priority;
    diff.priority = { from: task.priority, to: args.priority };
  }
  if (typeof args.status === "string") {
    if (!VALID_TASK_STATUSES.has(args.status)) throw new Error("status inválido.");
    updates.status = args.status;
    diff.status = { from: task.status, to: args.status };
  }
  if (args.dueDate !== undefined) {
    if (args.dueDate === null || args.dueDate === "") {
      updates.due_date = null;
      diff.due_date = { from: task.due_date, to: null };
    } else {
      const parsed = parseIsoPlanDate(args.dueDate);
      if (!parsed) throw new Error("dueDate debe tener formato YYYY-MM-DD.");
      updates.due_date = parsed.due_date;
      updates.plan_year = parsed.plan_year;
      updates.plan_month = parsed.plan_month;
      updates.plan_day = parsed.plan_day;
      diff.due_date = { from: task.due_date, to: parsed.due_date };
    }
  }
  if (args.progress !== undefined) {
    const progress = Number(args.progress);
    if (!Number.isFinite(progress) || progress < 0 || progress > 100) {
      throw new Error("progress debe ser un número entre 0 y 100.");
    }
    updates.progress = Math.round(progress);
    diff.progress = { from: task.progress, to: Math.round(progress) };
  }
  if (args.subtasks !== undefined) {
    const subtasks = sanitizeSubtasks(args.subtasks);
    updates.subtasks = subtasks;
    diff.subtasksCount = subtasks.length;
  }

  let nextAssignees: string[] | null = null;
  if (args.assigneeIds !== undefined) {
    nextAssignees = await validateFlavorUserIds(
      db,
      ctx.flavorId,
      parseUuidArray(args.assigneeIds),
    );
    updates.assignee_ids = nextAssignees;
    updates.assigned_to = nextAssignees[0] ?? null;
    diff.assigneeIds = nextAssignees;
  }

  const { data, error } = await db
    .from("tasks")
    .update(updates)
    .eq("id", taskId)
    .eq("flavor_id", ctx.flavorId)
    .is("deleted_at", null)
    .select("id, client_id, item_type, title, status, priority, due_date, progress, assignee_ids, subtasks, updated_at")
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) throw new Error("Tarea no encontrada o archivada.");

  if (nextAssignees !== null) {
    await syncTaskAssigneesTable(db, ctx.flavorId, taskId, nextAssignees);
  }

  await logMcpAudit(db, ctx, {
    section: "tasks",
    action: "actualizó tarea",
    target: String(data.title),
    toolName: "update_task",
    entityType: "task",
    entityId: taskId,
    diff,
  });

  return { task: data, updatedBy: ctx.authorBadge };
}

export async function handleUpdateTaskStatus(
  db: AdminDb,
  ctx: McpAuthContext,
  args: Record<string, unknown>,
) {
  const taskId = assertUuid(args.taskId, "taskId");
  const status = asString(args.status, 32);
  if (!VALID_TASK_STATUSES.has(status)) throw new Error("status inválido.");

  const { task } = await loadAccessibleTask(db, ctx, taskId);
  const { data, error } = await db
    .from("tasks")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", taskId)
    .eq("flavor_id", ctx.flavorId)
    .is("deleted_at", null)
    .select("id, title, status, item_type")
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) throw new Error("Tarea no encontrada o archivada en este flavor.");

  await logMcpAudit(db, ctx, {
    section: "tasks",
    action: "cambió estado de tarea",
    target: String(data.title),
    toolName: "update_task_status",
    entityType: "task",
    entityId: taskId,
    diff: { status: { from: task.status, to: status } },
  });

  return { task: data, updatedBy: ctx.authorBadge };
}

export async function handleArchiveTask(
  db: AdminDb,
  ctx: McpAuthContext,
  args: Record<string, unknown>,
) {
  const taskId = assertUuid(args.taskId, "taskId");
  const { task } = await loadAccessibleTask(db, ctx, taskId);
  const now = new Date().toISOString();

  const { data, error } = await db
    .from("tasks")
    .update({ deleted_at: now, updated_at: now })
    .eq("id", taskId)
    .eq("flavor_id", ctx.flavorId)
    .is("deleted_at", null)
    .select("id, title, deleted_at")
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) throw new Error("Tarea no encontrada o ya archivada.");

  await logMcpAudit(db, ctx, {
    section: "tasks",
    action: "archivó tarea",
    target: String(task.title),
    toolName: "archive_task",
    entityType: "task",
    entityId: taskId,
    diff: { deleted_at: now },
  });

  return { archived: true, task: data, archivedBy: ctx.authorBadge };
}
