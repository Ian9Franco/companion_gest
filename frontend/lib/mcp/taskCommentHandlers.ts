import crypto from "node:crypto";
import type { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { optimizeImage } from "@/lib/media/optimizeImage";
import { mapTaskCommentRow, type TaskCommentKind } from "@/lib/tasks/activityTypes";
import type { McpAuthContext } from "./agentKeys";

type AdminDb = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

const TASK_MEDIA_BUCKET = "task-media";
const MAX_UPLOAD_INPUT_BYTES = 10 * 1024 * 1024;
const VALID_KINDS = new Set<TaskCommentKind>([
  "comment",
  "delivery",
  "approval",
  "changes_requested",
  "status_change",
  "assignment",
  "subtask",
]);

function asStr(value: unknown, maxLen: number): string {
  return typeof value === "string" ? value.trim().slice(0, maxLen) : "";
}

async function ensureTaskInFlavor(db: AdminDb, flavorId: string, taskId: string) {
  const { data, error } = await db
    .from("tasks")
    .select("id, client_id, title")
    .eq("id", taskId)
    .eq("flavor_id", flavorId)
    .is("deleted_at", null)
    .maybeSingle();
  if (error || !data) {
    throw new Error("Tarea no encontrada en la agencia vinculada a este token.");
  }
  return data;
}

export async function handleListTaskComments(
  db: AdminDb,
  ctx: McpAuthContext,
  args: Record<string, unknown>
) {
  const taskId = asStr(args.taskId, 80);
  if (!taskId) throw new Error("taskId es obligatorio.");
  await ensureTaskInFlavor(db, ctx.flavorId, taskId);

  const kindFilter = asStr(args.kind, 32);
  const limit = Math.min(200, Math.max(1, Number(args.limit) || 100));

  let query = db
    .from("task_comments")
    .select(
      "id, flavor_id, task_id, author_id, author_name, via_agent, kind, body, reply_to_id, attachments, reactions, created_at, updated_at, deleted_at"
    )
    .eq("flavor_id", ctx.flavorId)
    .eq("task_id", taskId)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(limit);

  if (kindFilter && VALID_KINDS.has(kindFilter as TaskCommentKind)) {
    query = query.eq("kind", kindFilter);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  const comments = (data ?? []).map((row) =>
    mapTaskCommentRow(row as Record<string, unknown>)
  );

  return { taskId, count: comments.length, comments };
}

export async function handleAddTaskComment(
  db: AdminDb,
  ctx: McpAuthContext,
  args: Record<string, unknown>
) {
  const taskId = asStr(args.taskId, 80);
  if (!taskId) throw new Error("taskId es obligatorio.");
  await ensureTaskInFlavor(db, ctx.flavorId, taskId);

  const body = asStr(args.body, 8000);
  const rawKind = asStr(args.kind, 32) || "comment";
  const kind: TaskCommentKind = VALID_KINDS.has(rawKind as TaskCommentKind)
    ? (rawKind as TaskCommentKind)
    : "comment";
  const replyToId = asStr(args.replyToId, 80) || null;
  const attachments = Array.isArray(args.attachments) ? args.attachments : [];

  if (!body && attachments.length === 0) {
    throw new Error("body o attachments es obligatorio.");
  }

  const authorName = ctx.authorBadge;
  const { data, error } = await db
    .from("task_comments")
    .insert({
      flavor_id: ctx.flavorId,
      task_id: taskId,
      author_id: ctx.userId,
      author_name: authorName,
      via_agent: true,
      kind,
      body,
      reply_to_id: replyToId,
      attachments,
    })
    .select(
      "id, flavor_id, task_id, author_id, author_name, via_agent, kind, body, reply_to_id, attachments, reactions, created_at, updated_at, deleted_at"
    )
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "No se pudo crear el comentario en la tarea.");
  }

  return {
    comment: mapTaskCommentRow(data as Record<string, unknown>),
    author: authorName,
  };
}

export async function handleUploadTaskMedia(
  db: AdminDb,
  ctx: McpAuthContext,
  args: Record<string, unknown>
) {
  const taskId = asStr(args.taskId, 80);
  const fileName = asStr(args.fileName, 120) || "imagen.png";
  const mimeType = asStr(args.mimeType, 64) || "image/png";
  if (!taskId) throw new Error("taskId es obligatorio.");
  await ensureTaskInFlavor(db, ctx.flavorId, taskId);

  const sourceUrl = asStr(args.sourceUrl, 2000);
  const base64Raw = asStr(args.base64, 15_000_000);

  let inputBuffer: Buffer;
  if (sourceUrl) {
    if (!/^https:\/\//i.test(sourceUrl)) {
      throw new Error("sourceUrl debe comenzar con https://.");
    }
    const res = await fetch(sourceUrl);
    if (!res.ok) {
      throw new Error(`No se pudo descargar sourceUrl (HTTP ${res.status}).`);
    }
    inputBuffer = Buffer.from(await res.arrayBuffer());
  } else if (base64Raw) {
    const clean = base64Raw.replace(/^data:[^;]+;base64,/i, "");
    inputBuffer = Buffer.from(clean, "base64");
  } else {
    throw new Error("Indicá sourceUrl (https://) o base64.");
  }

  if (inputBuffer.byteLength === 0 || inputBuffer.byteLength > MAX_UPLOAD_INPUT_BYTES) {
    throw new Error("La imagen debe pesar entre 1 byte y 10 MB antes de optimizar.");
  }

  const optimized = await optimizeImage(inputBuffer, mimeType);
  const safeBase =
    fileName.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 48) ||
    "imagen";
  const storagePath = `${ctx.flavorId}/${taskId}/${crypto.randomUUID()}.${optimized.ext}`;

  const { error: uploadError } = await db.storage
    .from(TASK_MEDIA_BUCKET)
    .upload(storagePath, optimized.buffer, {
      contentType: optimized.contentType,
      cacheControl: "public, max-age=31536000, immutable",
      upsert: false,
    });

  if (uploadError) throw new Error(uploadError.message);

  const { data: publicUrlData } = db.storage
    .from(TASK_MEDIA_BUCKET)
    .getPublicUrl(storagePath);

  return {
    attachment: {
      url: publicUrlData.publicUrl,
      name: `${safeBase}.${optimized.ext}`,
      mimeType: optimized.contentType,
      sizeBytes: optimized.bytesAfter,
      width: optimized.width,
      height: optimized.height,
    },
    bytesBefore: optimized.bytesBefore,
    bytesAfter: optimized.bytesAfter,
    markdown: `![${safeBase}](${publicUrlData.publicUrl})`,
  };
}
