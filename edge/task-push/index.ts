import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const STATUS_LABELS: Record<string, string> = {
  borrador: "Borrador",
  a_planificar: "A planificar",
  planificada: "Planificada",
  en_progreso: "En progreso",
  en_revision: "En revisión",
  completada: "Completada",
  descartada: "Descartada",
  finalizada: "Finalizada",
};

const ICON = "/flavors/paloalto/Monograma%20PA%20en%20marfil%20sobre%20borgo%C3%B1a.png";

function mentions(content: string, name: string) {
  const trimmed = name.trim();
  if (!trimmed) return false;
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|\\s)@${escaped}(?=$|[\\s.,;:!?])`, "i").test(content);
}

type Admin = ReturnType<typeof createClient>;

type PushResult = { status: number; reason?: string };

async function deliver(
  admin: Admin,
  recipients: string[],
  notice: {
    flavorId: string;
    actorId: string | null;
    kind: string;
    title: string;
    body: string;
    href: string;
    tag: string;
    sourceMessageId?: string | null;
    sourceTaskId?: string | null;
    sourceCommentId?: string | null;
  }
): Promise<PushResult[]> {
  let ids = [...new Set(recipients.filter(Boolean))];
  if (notice.sourceTaskId && ids.length) {
    const { data, error } = await admin.rpc("task_push_recipients", {
      p_task_id: notice.sourceTaskId,
      p_candidates: ids,
    });
    if (error) return [{ status: 500, reason: error.message }];
    ids = data ?? [];
  }
  if (ids.length === 0) return [];

  const inserted = await admin.from("notifications").insert(
    ids.map((recipientId) => ({
      flavor_id: notice.flavorId,
      recipient_id: recipientId,
      actor_id: notice.actorId,
      kind: notice.kind,
      title: notice.title,
      body: notice.body,
      link_href: notice.href,
      source_message_id: notice.sourceMessageId ?? null,
      source_task_id: notice.sourceTaskId ?? null,
      source_comment_id: notice.sourceCommentId ?? null,
    }))
  );
  if (inserted.error) {
    return [{ status: 500, reason: inserted.error.message }];
  }

  const { data: subs, error } = await admin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .in("user_id", ids);
  if (error) return [{ status: 500, reason: error.message }];
  if (!subs?.length) return [{ status: 0, reason: "sin suscripciones" }];

  const payload = JSON.stringify({
    title: notice.title,
    body: notice.body,
    icon: ICON,
    badge: ICON,
    tag: notice.tag,
    url: notice.href,
  });

  const results: PushResult[] = [];
  for (const sub of subs) {
    try {
      const response = await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        payload,
        { urgency: "high", TTL: 60 }
      );
      results.push({ status: response.statusCode || 201 });
    } catch (sendError) {
      const status = (sendError as { statusCode?: number }).statusCode || 0;
      const reason = String(
        (sendError as { body?: string }).body || (sendError as Error).message || ""
      ).slice(0, 180);
      results.push({ status, reason });
      if (status === 404 || status === 410) {
        await admin.from("push_subscriptions").delete().eq("id", sub.id);
      }
    }
  }
  return results;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return new Response("ok");

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) return new Response("missing env", { status: 500 });

  const admin = createClient(supabaseUrl, serviceKey);
  const { data: config } = await admin.rpc("push_runtime_config");
  const secret = request.headers.get("x-push-secret");
  if (!config?.webhook_secret || secret !== config.webhook_secret) {
    return new Response("unauthorized", { status: 401 });
  }
  if (!config.vapid_public || !config.vapid_private) {
    return new Response("vapid missing", { status: 500 });
  }

  webpush.setVapidDetails(
    "mailto:pontornoian@gmail.com",
    config.vapid_public,
    config.vapid_private
  );

  const body = await request.json();
  if (body.kind === "test") {
    const sent = await deliver(admin, [String(body.user_id || "")], {
      flavorId: body.flavor_id || "palo-alto",
      actorId: null,
      kind: "status_change",
      title: "Prueba de Palo Alto",
      body: "Si ves este aviso, las notificaciones del sistema funcionan.",
      href: "/",
      tag: "push-probe",
    });
    const failed = sent.some((item) => item.status < 200 || item.status >= 300);
    return json({ sent }, failed ? 502 : 200);
  }

  if (body.kind === "task") {
    const { data: task, error: taskError } = await admin
      .from("tasks")
      .select("assignee_ids, assigned_to, client_id, created_by, title, status")
      .eq("id", body.task_id)
      .maybeSingle();
    if (taskError) return json({ step: "tasks", message: taskError.message }, 500);
    if (!task) return json({ sent: [] });

    let clientName = "";
    if (task.client_id) {
      const { data: client } = await admin
        .from("clients")
        .select("name, archived_at")
        .eq("id", task.client_id)
        .maybeSingle();
      if (client?.archived_at) return new Response("ok");
      clientName = client?.name ? ` (${client.name})` : "";
    }

    const assignees = new Set<string>(
      Array.isArray(task.assignee_ids) ? task.assignee_ids.map(String) : []
    );
    if (task.assigned_to) assignees.add(String(task.assigned_to));
    if (assignees.size === 0 && task.created_by) assignees.add(String(task.created_by));
    if (body.actor_id) assignees.delete(String(body.actor_id));

    const { data: actor } = body.actor_id
      ? await admin.from("profiles").select("display_name").eq("id", body.actor_id).maybeSingle()
      : { data: null };
    const actorName = actor?.display_name || "Equipo";
    const statusLabel = STATUS_LABELS[task.status] ?? task.status;
    const title =
      body.op === "INSERT"
        ? `Nueva tarea: ${task.title}${clientName} — por ${actorName}`
        : `${actorName} cambió "${task.title}" a ${statusLabel}`;

    const sent = await deliver(admin, [...assignees], {
      flavorId: body.flavor_id,
      actorId: body.actor_id ?? null,
      kind: body.op === "INSERT" ? "task_assigned" : "status_change",
      title,
      body: body.op === "INSERT" ? task.title : `${task.title} · ${statusLabel}`,
      href: `/tasks?task=${encodeURIComponent(String(body.task_id))}`,
      tag: `task:${body.task_id}`,
      sourceTaskId: body.task_id,
    });
    const failed = sent.some((item) => item.status >= 400);
    return json({ sent }, failed ? 502 : 200);
  }

  if (body.kind === "message") {
    const { data: channel } = await admin
      .from("chat_channels")
      .select("kind, name, client_id, participant_low, participant_high, member_ids")
      .eq("id", body.channel_id)
      .maybeSingle();

    let clientId: string | null = channel?.client_id ?? null;
    if (!clientId && /^[0-9a-f-]{36}$/i.test(String(body.channel_id))) {
      const { data: client } = await admin
        .from("clients")
        .select("id")
        .eq("id", body.channel_id)
        .maybeSingle();
      if (client) clientId = client.id;
    }

    let members: string[] | null = null;
    if (clientId) {
      const { data: client } = await admin
        .from("clients")
        .select("member_ids, archived_at")
        .eq("id", clientId)
        .maybeSingle();
      if (client?.archived_at) return new Response("ok");
      members = client?.member_ids ?? [];
    }

    const recipients = new Set<string>();
    if (channel?.kind === "dm") {
      for (const id of [channel.participant_low, channel.participant_high]) {
        if (id && id !== body.author_id) recipients.add(String(id));
      }
    } else {
      const { data: profiles } = await admin
        .from("profiles")
        .select("id, display_name")
        .eq("flavor_id", body.flavor_id);
      const allowed = members ? new Set(members.map(String)) : null;
      for (const profile of profiles ?? []) {
        if (profile.id === body.author_id) continue;
        if (channel?.member_ids && !channel.member_ids.includes(profile.id)) continue;
        if (allowed && !allowed.has(String(profile.id))) continue;
        if (mentions(String(body.content || ""), String(profile.display_name || ""))) {
          recipients.add(String(profile.id));
        }
      }
    }

    const { data: author } = await admin
      .from("profiles")
      .select("display_name")
      .eq("id", body.author_id)
      .maybeSingle();
    const preview = String(body.content || "").slice(0, 140);
    const who = author?.display_name || "Equipo";
    let place = "#General del equipo";
    if (channel?.kind === "dm") {
      place = "";
    } else if (String(body.channel_id) !== "general") {
      let label = channel?.name || "Cliente";
      if (clientId) {
        const { data: named } = await admin.from("clients").select("name").eq("id", clientId).maybeSingle();
        if (named?.name) label = named.name;
      }
      place = `#${label} (cliente)`;
    }
    const title = place ? `${who} en ${place}` : `${who} · Mensaje directo`;
    const sent = await deliver(admin, [...recipients], {
      flavorId: body.flavor_id,
      actorId: body.author_id ?? null,
      kind: "team_message",
      title,
      body: preview,
      href: `/team?channel=${encodeURIComponent(String(body.channel_id))}&message=${encodeURIComponent(String(body.message_id))}`,
      tag: `message:${body.message_id}`,
      sourceMessageId: body.message_id,
    });
    const failed = sent.some((item) => item.status >= 400);
    return json({ sent }, failed ? 502 : 200);
  }

  if (body.kind === "comment") {
    const { data: task, error: taskError } = await admin
      .from("tasks")
      .select("title, assignee_ids, assigned_to, client_id, created_by")
      .eq("id", body.task_id)
      .maybeSingle();
    if (taskError) return json({ step: "comment-task", message: taskError.message }, 500);
    if (!task) return json({ sent: [] });
    if (task.client_id) {
      const { data: client } = await admin
        .from("clients")
        .select("archived_at")
        .eq("id", task.client_id)
        .maybeSingle();
      if (client?.archived_at) return json({ sent: [] });
    }
    const assignees = new Set<string>(
      Array.isArray(task.assignee_ids) ? task.assignee_ids.map(String) : []
    );
    if (task.assigned_to) assignees.add(String(task.assigned_to));
    if (body.author_id) assignees.delete(String(body.author_id));
    const { data: author } = body.author_id
      ? await admin.from("profiles").select("display_name").eq("id", body.author_id).maybeSingle()
      : { data: null };
    const who = author?.display_name || "Equipo";
    const preview = String(body.body || "").slice(0, 140);
    const sent = await deliver(admin, [...assignees], {
      flavorId: body.flavor_id,
      actorId: body.author_id ?? null,
      kind: "status_change",
      title: `${who} comentó en "${task.title}"`,
      body: preview,
      href: `/tasks?task=${encodeURIComponent(String(body.task_id))}&comment=${encodeURIComponent(String(body.comment_id))}`,
      tag: `comment:${body.comment_id}`,
      sourceTaskId: body.task_id,
      sourceCommentId: body.comment_id,
    });
    const failed = sent.some((item) => item.status >= 400);
    return json({ sent }, failed ? 502 : 200);
  }

  return json({ sent: [] });
});
