import { parseVerification } from "@/lib/planner/verification";
import { parseAdPlan, type AdPlanDetails } from "@/lib/planner/adEntry";
import { publishing, type PublicationState } from "@/lib/taskWorkflow";
import {
  expandPublicationTemplate,
  publicationReferenceTitle,
} from "@/lib/publicationPresets";
import type { ClientPublicationPreset, ClientPublishLinkSlot } from "@/lib/types";
import type { getSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  ensureAccessibleClient,
  isTaskAllowed,
  loadMcpClientAccess,
  type TaskLikeForAccess,
} from "./accessControl";
import type { McpAuthContext } from "./agentKeys";
import { logMcpAudit } from "./auditLog";
import {
  formatPlanDate,
  parseIsoPlanDate,
  planDateToNumber,
  resolvePlanDate,
} from "./dateHelpers";
import {
  syncTaskAssigneesTable,
  VALID_TASK_STATUSES,
  validateFlavorUserIds,
} from "./taskHandlers";

type AdminDb = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_PLATFORMS = new Set(["IG", "IH", "FB", "TT", "LI", "YT", "EM", "X"]);

function asString(value: unknown, maxLen = 4000): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

function asNonNegInt(value: unknown, fallback = 0): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.round(n);
}

function assertUuid(value: unknown, label: string): string {
  const s = asString(value, 64);
  if (!UUID_RE.test(s)) throw new Error(`${label} debe ser un UUID válido.`);
  return s;
}

function sanitizePlatforms(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(
      raw
        .filter((p): p is string => typeof p === "string")
        .map((p) => p.trim().toUpperCase())
        .filter((p) => VALID_PLATFORMS.has(p)),
    ),
  );
}

function sanitizePlatformStatuses(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const code = k.trim().toUpperCase();
    if (!VALID_PLATFORMS.has(code) && !code.startsWith("__")) continue;
    if (typeof v === "string" && v.trim()) out[code] = v.trim().slice(0, 40);
  }
  return out;
}

function asPublicationStatus(raw: unknown): PublicationState | undefined {
  if (typeof raw !== "string") return undefined;
  const val = raw.trim();
  return Object.hasOwn(publishing, val) ? (val as PublicationState) : undefined;
}

function mergeWorkflowIntoPlatformStatuses(params: {
  existingRaw?: unknown;
  nextPlatformStatuses?: unknown;
  nextPublicationStatus?: unknown;
  nextAdPlan?: unknown;
  entryMode?: "organic" | "ad";
  authorId?: string;
}): Record<string, unknown> {
  const existingObj =
    params.existingRaw && typeof params.existingRaw === "object" && !Array.isArray(params.existingRaw)
      ? (params.existingRaw as Record<string, unknown>)
      : {};
  const existingWf =
    existingObj._workflow && typeof existingObj._workflow === "object" && !Array.isArray(existingObj._workflow)
      ? (existingObj._workflow as Record<string, unknown>)
      : {};

  const baseStatuses =
    params.nextPlatformStatuses !== undefined
      ? sanitizePlatformStatuses(params.nextPlatformStatuses)
      : sanitizePlatformStatuses(existingObj);

  const workflow: Record<string, unknown> = { ...existingWf };

  if (params.nextPublicationStatus !== undefined) {
    const pubStatus = asPublicationStatus(params.nextPublicationStatus);
    if (!pubStatus) throw new Error("publicationStatus inválido.");
    workflow.publicationStatus = pubStatus;
    if (params.authorId) {
      workflow.publicationChange = { by: params.authorId, at: new Date().toISOString() };
    }
  }

  if (params.nextAdPlan === null) {
    delete workflow.adPlan;
  } else if (params.nextAdPlan !== undefined) {
    const parsedAdPlan: AdPlanDetails | undefined = parseAdPlan(params.nextAdPlan);
    if (parsedAdPlan) workflow.adPlan = parsedAdPlan;
  }

  if (params.entryMode === "ad") {
    const curr = parseAdPlan(workflow.adPlan) ?? {};
    workflow.adPlan = {
      ...curr,
      isAd: true,
      platforms:
        curr.platforms && Object.keys(curr.platforms).length > 0
          ? curr.platforms
          : { META_ADS: "pendiente" },
    };
  } else if (params.entryMode === "organic") {
    const curr = parseAdPlan(workflow.adPlan);
    if (curr) {
      delete curr.isAd;
      const cleaned = parseAdPlan(curr);
      if (cleaned) workflow.adPlan = cleaned;
      else delete workflow.adPlan;
    }
  }

  if (Object.keys(workflow).length > 0) {
    return { ...baseStatuses, _workflow: workflow };
  }
  return baseStatuses;
}

function readDossierPresets(dossier: unknown): {
  presets: ClientPublicationPreset[];
  slots: ClientPublishLinkSlot[];
} {
  if (!dossier || typeof dossier !== "object") return { presets: [], slots: [] };
  const d = dossier as Record<string, unknown>;
  const presets = Array.isArray(d.publicationPresets)
    ? (d.publicationPresets as ClientPublicationPreset[])
    : [];
  const slots = Array.isArray(d.publishLinkSlots)
    ? (d.publishLinkSlots as ClientPublishLinkSlot[])
    : [];
  return { presets, slots };
}

const PLANNER_SELECT =
  "id, client_id, flavor_id, created_by, item_type, title, status, content_type, service_type, platforms, platform_statuses, pub_count, dis_count, vid_count, notes, internal_notes, plan_year, plan_month, plan_day, due_date, start_time, assigned_to, assignee_ids, tags, updated_at, deleted_at";

function formatPlannerRow(row: Record<string, unknown>) {
  const rawPs =
    row.platform_statuses && typeof row.platform_statuses === "object" && !Array.isArray(row.platform_statuses)
      ? (row.platform_statuses as Record<string, unknown>)
      : {};
  const wf =
    rawPs._workflow && typeof rawPs._workflow === "object" && !Array.isArray(rawPs._workflow)
      ? (rawPs._workflow as Record<string, unknown>)
      : {};
  const parsedAdPlan = parseAdPlan(wf.adPlan);
  const isAd = parsedAdPlan?.isAd === true || String(row.content_type ?? "") === "Anuncio";
  return {
    id: row.id,
    clientId: row.client_id,
    title: row.title,
    date: formatPlanDate(row.plan_year, row.plan_month, row.plan_day),
    planYear: row.plan_year,
    planMonth: row.plan_month,
    planDay: row.plan_day,
    status: row.status,
    publicationStatus: asPublicationStatus(wf.publicationStatus) ?? null,
    entryMode: isAd ? "ad" : "organic",
    isAd,
    contentType: row.content_type ?? "",
    platforms: Array.isArray(row.platforms) ? row.platforms : [],
    platformStatuses: sanitizePlatformStatuses(rawPs),
    adPlan: parsedAdPlan ?? null,
    verification: parseVerification(wf.verification) ?? null,
    pubCount: Number(row.pub_count ?? 0),
    disCount: Number(row.dis_count ?? 0),
    vidCount: Number(row.vid_count ?? 0),
    notes: row.notes ?? "",
    assigneeIds: Array.isArray(row.assignee_ids) ? row.assignee_ids : [],
    tags: Array.isArray(row.tags) ? row.tags : [],
    updatedAt: row.updated_at,
  };
}

export async function handleListPlannerEntries(
  db: AdminDb,
  ctx: McpAuthContext,
  args: Record<string, unknown>,
) {
  const access = await loadMcpClientAccess(db, ctx);
  const fromParts = parseIsoPlanDate(args.fromDate);
  const toParts = parseIsoPlanDate(args.toDate);
  const fromNum = fromParts
    ? planDateToNumber(fromParts.plan_year, fromParts.plan_month, fromParts.plan_day)
    : 0;
  const toNum = toParts
    ? planDateToNumber(toParts.plan_year, toParts.plan_month, toParts.plan_day)
    : 99999999;

  const limitRaw = Number(args.limit);
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(200, Math.round(limitRaw)) : 100;

  let query = db
    .from("tasks")
    .select(PLANNER_SELECT)
    .eq("flavor_id", ctx.flavorId)
    .eq("item_type", "publication")
    .is("deleted_at", null)
    .order("plan_year", { ascending: true })
    .order("plan_month", { ascending: true })
    .order("plan_day", { ascending: true })
    .limit(400);

  if (args.clientId) {
    const clientId = assertUuid(args.clientId, "clientId");
    await ensureAccessibleClient(db, ctx, clientId, access);
    query = query.eq("client_id", clientId);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  const filtered = (data ?? [])
    .filter((row) => {
      if (!isTaskAllowed(access, row as unknown as TaskLikeForAccess)) return false;
      const num = planDateToNumber(row.plan_year, row.plan_month, row.plan_day);
      return num >= fromNum && num <= toNum;
    })
    .slice(0, limit);

  return {
    count: filtered.length,
    entries: filtered.map((r) => formatPlannerRow(r as Record<string, unknown>)),
  };
}

export async function handleCreatePlannerEntry(
  db: AdminDb,
  ctx: McpAuthContext,
  args: Record<string, unknown>,
) {
  const clientId = assertUuid(args.clientId, "clientId");
  const client = await ensureAccessibleClient(db, ctx, clientId);
  const dateParts = resolvePlanDate(args.date);

  const { presets, slots } = readDossierPresets(client.dossier);
  const presetId = asString(args.presetId, 80);
  const preset = presetId ? presets.find((p) => p.id === presetId) ?? null : null;

  const titleInput = asString(args.title, 200);
  const title =
    titleInput ||
    (preset
      ? publicationReferenceTitle(
          { year: dateParts.plan_year, month: dateParts.plan_month, day: dateParts.plan_day },
          preset,
        )
      : "");
  if (!title) throw new Error("title es obligatorio (o pasá presetId válido del cliente).");

  const contentType = asString(args.contentType, 80) || preset?.contentType || "Post";
  const platforms =
    args.platforms !== undefined
      ? sanitizePlatforms(args.platforms)
      : preset?.platforms
        ? sanitizePlatforms(preset.platforms)
        : [];
  const rawMode =
    args.entryMode === "ad" || args.entryMode === "organic"
      ? args.entryMode
      : args.isAd === true || contentType === "Anuncio"
        ? "ad"
        : undefined;
  const platformStatuses = mergeWorkflowIntoPlatformStatuses({
    nextPlatformStatuses: args.platformStatuses,
    nextPublicationStatus: args.publicationStatus,
    nextAdPlan: args.adPlan,
    entryMode: rawMode,
    authorId: ctx.userId,
  });
  const pubCount = asNonNegInt(args.pubCount);
  const disCount = asNonNegInt(args.disCount);
  const vidCount = asNonNegInt(args.vidCount);

  const rawNotes = asString(args.notes, 4000);
  const presetNotes = preset?.notes || preset?.internalNotes || "";
  const notes =
    rawNotes ||
    (presetNotes
      ? expandPublicationTemplate(presetNotes, slots, preset?.startTime)
      : "");
  const tags = preset ? [`preset:${preset.id}`] : [];

  const status =
    typeof args.status === "string" && VALID_TASK_STATUSES.has(args.status)
      ? args.status
      : "planificada";

  const rawAssignees = Array.isArray(args.assigneeIds)
    ? args.assigneeIds.filter((v): v is string => typeof v === "string" && UUID_RE.test(v))
    : [];
  const assigneeIds = await validateFlavorUserIds(db, ctx.flavorId, rawAssignees);

  const { data, error } = await db
    .from("tasks")
    .insert({
      flavor_id: ctx.flavorId,
      client_id: clientId,
      item_type: "publication",
      title,
      description: notes ? `${notes}\n\n— Creada por ${ctx.authorBadge}` : `Creada por ${ctx.authorBadge}`,
      notes,
      status,
      priority: "media",
      service_type: "Redes",
      content_type: contentType,
      platforms,
      platform_statuses: platformStatuses,
      pub_count: pubCount,
      dis_count: disCount,
      vid_count: vidCount,
      plan_year: dateParts.plan_year,
      plan_month: dateParts.plan_month,
      plan_day: dateParts.plan_day,
      due_date: dateParts.due_date,
      start_time: preset?.startTime || "10:00",
      assigned_to: assigneeIds[0] ?? null,
      assignee_ids: assigneeIds,
      tags,
      created_by: ctx.userId,
    })
    .select(PLANNER_SELECT)
    .single();

  if (error) throw new Error(error.message);
  if (assigneeIds.length > 0) {
    await syncTaskAssigneesTable(db, ctx.flavorId, String(data.id), assigneeIds);
  }

  await logMcpAudit(db, ctx, {
    section: "planner",
    action: "creó publicación",
    target: title,
    toolName: "create_planner_entry",
    entityType: "publication",
    entityId: String(data.id),
    diff: { clientId, date: dateParts.due_date, contentType, platforms, presetId: preset?.id ?? null },
  });

  return { entry: formatPlannerRow(data as Record<string, unknown>), presetApplied: preset?.id ?? null };
}

export async function handleUpdatePlannerEntry(
  db: AdminDb,
  ctx: McpAuthContext,
  args: Record<string, unknown>,
) {
  const entryId = assertUuid(args.entryId, "entryId");
  const { data: existing, error: loadErr } = await db
    .from("tasks")
    .select(PLANNER_SELECT)
    .eq("id", entryId)
    .eq("flavor_id", ctx.flavorId)
    .eq("item_type", "publication")
    .is("deleted_at", null)
    .maybeSingle();

  if (loadErr || !existing) throw new Error("Publicación no encontrada en el Planificador.");
  const access = await loadMcpClientAccess(db, ctx);
  if (!isTaskAllowed(access, existing as unknown as TaskLikeForAccess)) {
    throw new Error("No tenés permiso para editar esta publicación.");
  }

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  const diff: Record<string, unknown> = {};

  if (typeof args.title === "string") {
    const title = asString(args.title, 200);
    if (!title) throw new Error("title no puede quedar vacío.");
    updates.title = title;
    diff.title = { from: existing.title, to: title };
  }
  if (args.date !== undefined) {
    const parsed = parseIsoPlanDate(args.date);
    if (!parsed) throw new Error("date debe tener formato YYYY-MM-DD.");
    updates.plan_year = parsed.plan_year;
    updates.plan_month = parsed.plan_month;
    updates.plan_day = parsed.plan_day;
    updates.due_date = parsed.due_date;
    diff.date = parsed.due_date;
  }
  if (typeof args.contentType === "string") {
    updates.content_type = asString(args.contentType, 80);
    diff.contentType = updates.content_type;
  }
  if (args.platforms !== undefined) {
    updates.platforms = sanitizePlatforms(args.platforms);
    diff.platforms = updates.platforms;
  }
  const rawUpdateMode =
    args.entryMode === "ad" || args.entryMode === "organic"
      ? args.entryMode
      : args.isAd === true
        ? "ad"
        : args.isAd === false
          ? "organic"
          : undefined;
  if (
    args.platformStatuses !== undefined ||
    args.publicationStatus !== undefined ||
    args.adPlan !== undefined ||
    rawUpdateMode !== undefined
  ) {
    updates.platform_statuses = mergeWorkflowIntoPlatformStatuses({
      existingRaw: existing.platform_statuses,
      nextPlatformStatuses: args.platformStatuses,
      nextPublicationStatus: args.publicationStatus,
      nextAdPlan: args.adPlan,
      entryMode: rawUpdateMode,
      authorId: ctx.userId,
    });
    diff.platformStatuses = updates.platform_statuses;
  }
  if (args.pubCount !== undefined) {
    updates.pub_count = asNonNegInt(args.pubCount);
    diff.pubCount = updates.pub_count;
  }
  if (args.disCount !== undefined) {
    updates.dis_count = asNonNegInt(args.disCount);
    diff.disCount = updates.dis_count;
  }
  if (args.vidCount !== undefined) {
    updates.vid_count = asNonNegInt(args.vidCount);
    diff.vidCount = updates.vid_count;
  }
  if (typeof args.notes === "string") {
    updates.notes = asString(args.notes, 4000);
    diff.notes = "updated";
  }
  if (typeof args.status === "string") {
    if (!VALID_TASK_STATUSES.has(args.status)) throw new Error("status inválido.");
    updates.status = args.status;
    diff.status = args.status;
  }

  let nextAssignees: string[] | null = null;
  if (args.assigneeIds !== undefined) {
    const raw = Array.isArray(args.assigneeIds)
      ? args.assigneeIds.filter((v): v is string => typeof v === "string" && UUID_RE.test(v))
      : [];
    nextAssignees = await validateFlavorUserIds(db, ctx.flavorId, raw);
    updates.assignee_ids = nextAssignees;
    updates.assigned_to = nextAssignees[0] ?? null;
    diff.assigneeIds = nextAssignees;
  }

  const { data, error } = await db
    .from("tasks")
    .update(updates)
    .eq("id", entryId)
    .eq("flavor_id", ctx.flavorId)
    .eq("item_type", "publication")
    .is("deleted_at", null)
    .select(PLANNER_SELECT)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) throw new Error("Publicación no encontrada o archivada.");

  if (nextAssignees !== null) {
    await syncTaskAssigneesTable(db, ctx.flavorId, entryId, nextAssignees);
  }

  await logMcpAudit(db, ctx, {
    section: "planner",
    action: "actualizó publicación",
    target: String(data.title),
    toolName: "update_planner_entry",
    entityType: "publication",
    entityId: entryId,
    diff,
  });

  return { entry: formatPlannerRow(data as Record<string, unknown>), updatedBy: ctx.authorBadge };
}

export async function handleArchivePlannerEntry(
  db: AdminDb,
  ctx: McpAuthContext,
  args: Record<string, unknown>,
) {
  const entryId = assertUuid(args.entryId, "entryId");
  const { data: existing, error: loadErr } = await db
    .from("tasks")
    .select(PLANNER_SELECT)
    .eq("id", entryId)
    .eq("flavor_id", ctx.flavorId)
    .eq("item_type", "publication")
    .is("deleted_at", null)
    .maybeSingle();

  if (loadErr || !existing) throw new Error("Publicación no encontrada en el Planificador.");
  const access = await loadMcpClientAccess(db, ctx);
  if (!isTaskAllowed(access, existing as unknown as TaskLikeForAccess)) {
    throw new Error("No tenés permiso para archivar esta publicación.");
  }

  const now = new Date().toISOString();
  const { data, error } = await db
    .from("tasks")
    .update({ deleted_at: now, updated_at: now })
    .eq("id", entryId)
    .eq("flavor_id", ctx.flavorId)
    .eq("item_type", "publication")
    .is("deleted_at", null)
    .select("id, title, deleted_at")
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) throw new Error("Publicación no encontrada o ya archivada.");

  await logMcpAudit(db, ctx, {
    section: "planner",
    action: "archivó publicación",
    target: String(existing.title),
    toolName: "archive_planner_entry",
    entityType: "publication",
    entityId: entryId,
    diff: { deleted_at: now },
  });

  return { archived: true, entry: data, archivedBy: ctx.authorBadge };
}
