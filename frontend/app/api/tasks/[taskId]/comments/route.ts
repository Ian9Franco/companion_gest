import { NextResponse } from "next/server";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import { ensure } from "@/lib/drive/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { mapTaskCommentRow, type TaskCommentKind } from "@/lib/tasks/activityTypes";

const VALID_KINDS = new Set<TaskCommentKind>([
  "comment",
  "delivery",
  "approval",
  "changes_requested",
  "status_change",
  "assignment",
  "subtask",
]);

function handleRouteError(err: unknown) {
  if (err instanceof DriveError) {
    return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
  }
  const msg = err instanceof Error ? err.message : "Error inesperado.";
  return NextResponse.json({ ok: false, error: msg }, { status: 500 });
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ taskId: string }> }
) {
  try {
    const { taskId } = await context.params;
    const { flavor } = await metaFlavorMemberSession();
    const db = getSupabaseAdminClient();
    ensure(db, "Falta configurar Supabase en el servidor.", 503);

    const { data, error } = await db
      .from("task_comments")
      .select(
        "id, flavor_id, task_id, author_id, author_name, via_agent, kind, body, reply_to_id, attachments, reactions, created_at, updated_at, deleted_at"
      )
      .eq("flavor_id", flavor)
      .eq("task_id", taskId)
      .is("deleted_at", null)
      .order("created_at", { ascending: true });

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    const authorIds = Array.from(
      new Set((data ?? []).map((r) => String(r.author_id ?? "")).filter(Boolean))
    );
    const displayNameById = new Map<string, string>();
    if (authorIds.length > 0) {
      const { data: profiles } = await db
        .from("profiles")
        .select("id, display_name")
        .in("id", authorIds);
      for (const p of profiles ?? []) {
        displayNameById.set(String(p.id), String(p.display_name ?? "Miembro"));
      }
    }

    const comments = (data ?? []).map((row) => {
      const mapped = mapTaskCommentRow(row as Record<string, unknown>);
      if (!row.author_name && mapped.authorId) {
        mapped.authorName = displayNameById.get(mapped.authorId) ?? "Miembro";
      }
      return mapped;
    });

    return NextResponse.json({ ok: true, comments });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ taskId: string }> }
) {
  try {
    const { taskId } = await context.params;
    const { uid, flavor } = await metaFlavorMemberSession();
    const db = getSupabaseAdminClient();
    ensure(db, "Falta configurar Supabase en el servidor.", 503);

    const payload = (await req.json().catch(() => ({}))) as {
      body?: string;
      kind?: string;
      replyToId?: string | null;
      attachments?: unknown[];
    };

    const kind: TaskCommentKind =
      typeof payload.kind === "string" && VALID_KINDS.has(payload.kind as TaskCommentKind)
        ? (payload.kind as TaskCommentKind)
        : "comment";
    const body = String(payload.body ?? "").trim();
    const attachments = Array.isArray(payload.attachments) ? payload.attachments : [];

    ensure(body.length > 0 || attachments.length > 0, "Escribí un mensaje o adjuntá un archivo.", 400);

    const { data: profile } = await db
      .from("profiles")
      .select("display_name")
      .eq("id", uid)
      .maybeSingle();
    const authorName = String(profile?.display_name ?? "Miembro");

    const { data: taskRow } = await db
      .from("tasks")
      .select("id")
      .eq("id", taskId)
      .eq("flavor_id", flavor)
      .maybeSingle();
    ensure(taskRow, "Tarea no encontrada en esta agencia.", 404);

    const { data, error } = await db
      .from("task_comments")
      .insert({
        flavor_id: flavor,
        task_id: taskId,
        author_id: uid,
        author_name: authorName,
        via_agent: false,
        kind,
        body,
        reply_to_id: payload.replyToId || null,
        attachments,
      })
      .select(
        "id, flavor_id, task_id, author_id, author_name, via_agent, kind, body, reply_to_id, attachments, reactions, created_at, updated_at, deleted_at"
      )
      .single();

    if (error || !data) {
      return NextResponse.json(
        { ok: false, error: error?.message ?? "No se pudo guardar el comentario." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { ok: true, comment: mapTaskCommentRow(data as Record<string, unknown>) },
      { status: 201 }
    );
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ taskId: string }> }
) {
  try {
    const { taskId } = await context.params;
    const { uid, flavor } = await metaFlavorMemberSession();
    const db = getSupabaseAdminClient();
    ensure(db, "Falta configurar Supabase en el servidor.", 503);

    const payload = (await req.json().catch(() => ({}))) as {
      commentId?: string;
      body?: string;
      toggleReaction?: string;
    };
    ensure(payload.commentId, "Falta commentId.", 400);

    const { data: existing, error: fetchErr } = await db
      .from("task_comments")
      .select("id, author_id, body, reactions, flavor_id, task_id")
      .eq("id", payload.commentId)
      .eq("task_id", taskId)
      .eq("flavor_id", flavor)
      .is("deleted_at", null)
      .maybeSingle();

    ensure(!fetchErr && existing, "Comentario no encontrado.", 404);

    if (payload.toggleReaction) {
      const key = payload.toggleReaction.slice(0, 8);
      const current =
        existing.reactions && typeof existing.reactions === "object"
          ? ({ ...(existing.reactions as Record<string, string[]>) })
          : {};
      const list = Array.isArray(current[key]) ? [...current[key]] : [];
      const idx = list.indexOf(uid);
      if (idx >= 0) list.splice(idx, 1);
      else list.push(uid);
      if (list.length === 0) delete current[key];
      else current[key] = list;

      const { data, error } = await db
        .from("task_comments")
        .update({ reactions: current })
        .eq("id", existing.id)
        .select(
          "id, flavor_id, task_id, author_id, author_name, via_agent, kind, body, reply_to_id, attachments, reactions, created_at, updated_at, deleted_at"
        )
        .single();
      if (error || !data) {
        return NextResponse.json({ ok: false, error: error?.message ?? "Error." }, { status: 500 });
      }
      return NextResponse.json({
        ok: true,
        comment: mapTaskCommentRow(data as Record<string, unknown>),
      });
    }

    ensure(existing.author_id === uid, "Solo el autor puede editar su comentario.", 403);
    const nextBody = String(payload.body ?? "").trim();
    ensure(nextBody.length > 0, "El comentario no puede estar vacío.", 400);

    const { data, error } = await db
      .from("task_comments")
      .update({ body: nextBody, updated_at: new Date().toISOString() })
      .eq("id", existing.id)
      .select(
        "id, flavor_id, task_id, author_id, author_name, via_agent, kind, body, reply_to_id, attachments, reactions, created_at, updated_at, deleted_at"
      )
      .single();

    if (error || !data) {
      return NextResponse.json({ ok: false, error: error?.message ?? "Error." }, { status: 500 });
    }
    return NextResponse.json({
      ok: true,
      comment: mapTaskCommentRow(data as Record<string, unknown>),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ taskId: string }> }
) {
  try {
    const { taskId } = await context.params;
    const { uid, flavor } = await metaFlavorMemberSession();
    const db = getSupabaseAdminClient();
    ensure(db, "Falta configurar Supabase en el servidor.", 503);

    const url = new URL(req.url);
    const commentId = url.searchParams.get("commentId");
    ensure(commentId, "Falta commentId.", 400);

    const { data: existing } = await db
      .from("task_comments")
      .select("id, author_id")
      .eq("id", commentId)
      .eq("task_id", taskId)
      .eq("flavor_id", flavor)
      .is("deleted_at", null)
      .maybeSingle();

    ensure(existing, "Comentario no encontrado.", 404);
    ensure(existing.author_id === uid, "Solo el autor puede eliminar su comentario.", 403);

    const { error } = await db
      .from("task_comments")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", existing.id);

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
