import { randomUUID } from "node:crypto";
import { optimizeImage } from "@/lib/media/optimizeImage";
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

async function loadFlavorAuthorNames(
  db: AdminDb,
  flavorId: string,
  userIds: string[],
): Promise<Map<string, string>> {
  const unique = Array.from(new Set(userIds.filter((id) => UUID_RE.test(id))));
  const out = new Map<string, string>();
  if (unique.length === 0) return out;
  const { data } = await db
    .from("user_flavors")
    .select("user_id, profiles(id, display_name, email)")
    .eq("flavor_id", flavorId)
    .in("user_id", unique);
  for (const row of data ?? []) {
    const prof = (Array.isArray(row.profiles) ? row.profiles[0] : row.profiles) as
      | Record<string, unknown>
      | null;
    const label =
      String(prof?.display_name ?? "").trim() ||
      String(prof?.email ?? "").split("@")[0] ||
      "";
    if (label) out.set(String(row.user_id), label);
  }
  return out;
}

async function resolveAuthorUserId(
  db: AdminDb,
  ctx: McpAuthContext,
  args: Record<string, unknown>,
): Promise<{ userId: string; authorName: string } | null> {
  const rawCreatedBy = asString(args.createdBy, 64);
  const rawAuthorName = asString(args.authorName, 120);
  if (!rawCreatedBy && !rawAuthorName) return null;

  if (rawCreatedBy) {
    const uid = assertUuid(rawCreatedBy, "createdBy");
    const names = await loadFlavorAuthorNames(db, ctx.flavorId, [uid]);
    if (!names.has(uid)) {
      throw new Error("createdBy debe pertenecer a un miembro activo de este flavor.");
    }
    return { userId: uid, authorName: names.get(uid) ?? "" };
  }

  const target = rawAuthorName.toLowerCase();
  const { data } = await db
    .from("user_flavors")
    .select("user_id, profiles(id, display_name, email)")
    .eq("flavor_id", ctx.flavorId);
  for (const row of data ?? []) {
    const prof = (Array.isArray(row.profiles) ? row.profiles[0] : row.profiles) as
      | Record<string, unknown>
      | null;
    const displayName = String(prof?.display_name ?? "").trim();
    const emailPrefix = String(prof?.email ?? "").split("@")[0]?.trim() ?? "";
    if (
      displayName.toLowerCase() === target ||
      emailPrefix.toLowerCase() === target
    ) {
      return {
        userId: String(row.user_id),
        authorName: displayName || emailPrefix,
      };
    }
  }
  throw new Error(`No se encontró un miembro '${rawAuthorName}' en este flavor.`);
}

async function loadAccessibleResource(db: AdminDb, ctx: McpAuthContext, resourceId: string) {
  const { data, error } = await db
    .from("resources")
    .select("id, client_id, task_id, title, description, url, entry_type, content, categories, pinned, created_by, updated_at, deleted_at")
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
    .select("id, client_id, task_id, title, description, url, entry_type, categories, pinned, created_by, updated_at, deleted_at")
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

  const authorMap = await loadFlavorAuthorNames(
    db,
    ctx.flavorId,
    rows.map((r) => String(r.created_by ?? "")),
  );
  return {
    count: rows.length,
    resources: rows.map((r) => ({
      ...r,
      authorName: r.created_by ? authorMap.get(String(r.created_by)) ?? null : null,
    })),
  };
}

export async function handleGetResource(
  db: AdminDb,
  ctx: McpAuthContext,
  args: Record<string, unknown>,
) {
  const resourceId = assertUuid(args.resourceId, "resourceId");
  const { resource } = await loadAccessibleResource(db, ctx, resourceId);
  const authorMap = resource.created_by
    ? await loadFlavorAuthorNames(db, ctx.flavorId, [String(resource.created_by)])
    : new Map<string, string>();
  return {
    resource: {
      ...resource,
      authorName: resource.created_by
        ? authorMap.get(String(resource.created_by)) ?? null
        : null,
    },
  };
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
  const rawContent = asString(args.content, 200000);
  const content = await replaceInlineDataImagesInContent(db, ctx, rawContent, null);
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
  const resolvedAuthor = await resolveAuthorUserId(db, ctx, args);
  const createdById = resolvedAuthor?.userId ?? ctx.userId;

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
      created_by: createdById,
      updated_at: new Date().toISOString(),
    })
    .select("id, client_id, task_id, title, entry_type, url, pinned, created_by")
    .single();

  if (error) throw new Error(error.message);

  await logMcpAudit(db, ctx, {
    section: "resources",
    action: "creó recurso",
    target: title,
    toolName: "create_resource",
    entityType: "resource",
    entityId: String(data.id),
    diff: { entryType, clientId, taskId, pinned, createdBy: createdById },
  });

  return {
    resource: {
      ...data,
      authorName: resolvedAuthor?.authorName ?? ctx.ownerName,
    },
    author: ctx.authorBadge,
  };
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
  if (args.entryType === "link" || args.entryType === "sop") {
    updates.entry_type = args.entryType;
    updates.kind = args.entryType === "sop" ? "doc" : "tool";
    diff.entryType = { from: resource.entry_type, to: args.entryType };
  }
  if (typeof args.content === "string") {
    const rawContent = asString(args.content, 200000);
    updates.content = await replaceInlineDataImagesInContent(db, ctx, rawContent, resourceId);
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
  const resolvedAuthor = await resolveAuthorUserId(db, ctx, args);
  if (resolvedAuthor) {
    updates.created_by = resolvedAuthor.userId;
    diff.createdBy = { from: resource.created_by, to: resolvedAuthor.userId };
  }

  const { data, error } = await db
    .from("resources")
    .update(updates)
    .eq("id", resourceId)
    .eq("flavor_id", ctx.flavorId)
    .is("deleted_at", null)
    .select("id, client_id, task_id, title, url, entry_type, categories, pinned, created_by, updated_at")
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

  const authorMap = data.created_by
    ? await loadFlavorAuthorNames(db, ctx.flavorId, [String(data.created_by)])
    : new Map<string, string>();

  return {
    resource: {
      ...data,
      authorName: resolvedAuthor?.authorName ?? (data.created_by ? authorMap.get(String(data.created_by)) ?? null : null),
    },
    updatedBy: ctx.authorBadge,
  };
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

const RESOURCE_MEDIA_BUCKET = "resource-media";
const MAX_RESOURCE_MEDIA_BYTES = 10 * 1024 * 1024;
const RESOURCE_MEDIA_CACHE_CONTROL = "31536000";
const ALLOWED_RESOURCE_MIME_TYPES = new Map<string, string>([
  ["image/jpeg", "jpg"],
  ["image/jpg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["image/gif", "gif"],
  ["image/heic", "heic"],
  ["image/heif", "heif"],
  ["image/avif", "avif"],
]);

const INLINE_DATA_IMAGE_RE = /data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=_-]+)/gi;

function isBlockedSourceHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host.startsWith("10.") ||
    host.startsWith("192.168.") ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    host.startsWith("169.254.")
  ) {
    return true;
  }
  return false;
}

function safeFileSlug(fileName: string, fallbackExt: string): string {
  const base = fileName
    .replace(/\.[^.]+$/, "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `${base || "imagen"}.${fallbackExt}`;
}

async function uploadOptimizedResourceImage(
  db: AdminDb,
  ctx: McpAuthContext,
  params: {
    resourceId: string | null;
    fileName: string;
    mimeType: string;
    bytes: Buffer;
  },
) {
  if (params.bytes.byteLength === 0 || params.bytes.byteLength > MAX_RESOURCE_MEDIA_BYTES) {
    throw new Error("La imagen debe pesar entre 1 byte y 10 MB antes de optimizar.");
  }

  const optimized = await optimizeImage(params.bytes, params.mimeType);
  const scopeFolder = params.resourceId ?? "general";
  const path = `${ctx.flavorId}/${scopeFolder}/${randomUUID()}-${safeFileSlug(params.fileName, optimized.ext)}`;

  const { error: uploadErr } = await db.storage
    .from(RESOURCE_MEDIA_BUCKET)
    .upload(path, optimized.buffer, {
      contentType: optimized.contentType,
      cacheControl: RESOURCE_MEDIA_CACHE_CONTROL,
      upsert: false,
    });
  if (uploadErr) {
    throw new Error(`No se pudo subir la imagen a '${RESOURCE_MEDIA_BUCKET}': ${uploadErr.message}`);
  }

  const url = db.storage.from(RESOURCE_MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;
  const alt = params.fileName.replace(/\.[^.]+$/, "").trim() || "imagen";

  await logMcpAudit(db, ctx, {
    section: "resources",
    action: "subió imagen de recurso",
    target: params.fileName,
    toolName: "upload_resource_media",
    entityType: "resource_media",
    entityId: params.resourceId ?? path,
    diff: {
      path,
      mimeType: optimized.contentType,
      bytesBefore: optimized.bytesBefore,
      bytesAfter: optimized.bytesAfter,
      width: optimized.width,
      height: optimized.height,
      optimized: optimized.optimized,
    },
  });

  return {
    url,
    path,
    mimeType: optimized.contentType,
    bytes: optimized.bytesAfter,
    bytesBefore: optimized.bytesBefore,
    bytesAfter: optimized.bytesAfter,
    width: optimized.width,
    height: optimized.height,
    optimized: optimized.optimized,
    markdown: `![${alt}](${url})`,
    resourceId: params.resourceId,
  };
}

/**
 * Reemplaza cualquier imagen `data:image/...;base64,...` embebida en Markdown/HTML
 * subiéndola optimizada a `resource-media`, para no guardar nunca base64 en la DB.
 */
export async function replaceInlineDataImagesInContent(
  db: AdminDb,
  ctx: McpAuthContext,
  content: string,
  resourceId: string | null,
): Promise<string> {
  if (!content || !content.includes("data:image/")) return content;
  const matches = [...content.matchAll(INLINE_DATA_IMAGE_RE)];
  if (!matches.length) return content;

  let out = content;
  const cache = new Map<string, string>();
  let idx = 0;

  for (const m of matches) {
    const full = m[0];
    if (cache.has(full)) continue;
    idx += 1;
    const mime = m[1]!.toLowerCase();
    const b64 = m[2]!;
    if (mime.includes("svg")) {
      throw new Error("Las imágenes SVG embebidas (data:image/svg+xml) no están permitidas.");
    }
    const bytes = Buffer.from(b64, "base64");
    const uploaded = await uploadOptimizedResourceImage(db, ctx, {
      resourceId,
      fileName: `inline-${idx}`,
      mimeType: mime,
      bytes,
    });
    cache.set(full, uploaded.url);
  }

  for (const [dataUri, publicUrl] of cache) {
    out = out.replaceAll(dataUri, publicUrl);
  }
  return out;
}

export async function handleUploadResourceMedia(
  db: AdminDb,
  ctx: McpAuthContext,
  args: Record<string, unknown>,
) {
  const mimeType = asString(args.mimeType, 64).toLowerCase().split(";")[0]!.trim();
  if (mimeType.includes("svg")) {
    throw new Error("Las imágenes SVG no están permitidas. Subí PNG, JPEG, WebP, GIF, HEIC o AVIF.");
  }
  const ext = ALLOWED_RESOURCE_MIME_TYPES.get(mimeType);
  if (!ext) {
    throw new Error(
      "mimeType inválido. Permitidos: image/jpeg, image/png, image/webp, image/gif, image/heic, image/heif, image/avif.",
    );
  }

  const rawFileName = asString(args.fileName, 140) || `imagen.${ext}`;
  const resourceId = args.resourceId ? assertUuid(args.resourceId, "resourceId") : null;
  if (resourceId) {
    const { resource } = await loadAccessibleResource(db, ctx, resourceId);
    if (resource.deleted_at) throw new Error("Este recurso está archivado.");
  }

  const base64Input = typeof args.base64 === "string" ? args.base64.trim() : "";
  const sourceUrl = asString(args.sourceUrl, 1200);
  if (!base64Input && !sourceUrl) {
    throw new Error("Indicá `base64` o `sourceUrl` (https://...).");
  }

  let bytes: Buffer;
  if (base64Input) {
    const cleaned = base64Input.replace(/^data:[^;]+;base64,/i, "");
    bytes = Buffer.from(cleaned, "base64");
  } else {
    let parsed: URL;
    try {
      parsed = new URL(sourceUrl);
    } catch {
      throw new Error("sourceUrl debe ser una URL válida.");
    }
    if (parsed.protocol !== "https:" || isBlockedSourceHost(parsed.hostname)) {
      throw new Error("sourceUrl debe usar https:// y un host público.");
    }
    const res = await fetch(parsed.toString(), { redirect: "error" });
    if (!res.ok) throw new Error(`No se pudo descargar sourceUrl (HTTP ${res.status}).`);
    const ab = await res.arrayBuffer();
    bytes = Buffer.from(ab);
  }

  return uploadOptimizedResourceImage(db, ctx, {
    resourceId,
    fileName: rawFileName,
    mimeType,
    bytes,
  });
}
