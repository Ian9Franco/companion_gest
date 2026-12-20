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

const PLATFORM_STATUS_LABELS: Record<string, string> = {
  pendiente: "pendiente",
  programado: "listo para subir",
  publicado: "publicado",
};

type Admin = ReturnType<typeof createClient>;

/** Limpia sintaxis `![img](url)` / `![gif](url)` y URLs largas para notificaciones legibles. */
function formatChatPreviewForNotification(raw: string): string {
  const hasImg = /!\[img\]\([^)]+\)/i.test(raw);
  const hasGif = /!\[gif\]\([^)]+\)/i.test(raw);
  const cleaned = raw
    .replace(/!\[(?:img|gif)\]\([^)]+\)/gi, "")
    .replace(/https?:\/\/(?:www\.)?instagram\.com\/(?:p|reel|stories)\/[^\s]+/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  const prefix = hasGif ? "GIF" : hasImg ? "Imagen" : "";
  if (prefix && cleaned) return `${prefix} · ${cleaned}`.slice(0, 140);
  if (prefix) return prefix;
  return raw.slice(0, 140);
}

function plannerTaskHref(task: {
  id: string;
  client_id?: string | null;
  plan_year?: number | null;
  plan_month?: number | null;
  plan_day?: number | null;
}): string {
  const params = new URLSearchParams();
  params.set("task", String(task.id));
  if (task.client_id) params.set("client", String(task.client_id));
  if (task.plan_year != null) params.set("year", String(task.plan_year));
  if (task.plan_month != null) params.set("month", String(task.plan_month));
  if (task.plan_day != null) params.set("day", String(task.plan_day));
  return `/planner?${params.toString()}`;
}

function platformStatusSummary(platformStatuses: unknown): string {
  if (!platformStatuses || typeof platformStatuses !== "object") return "";
  const record = platformStatuses as Record<string, unknown>;
  const parts: string[] = [];
  for (const [key, value] of Object.entries(record)) {
    if (key === "_workflow") continue;
    const label = PLATFORM_STATUS_LABELS[String(value)] ?? String(value);
    parts.push(`${key}: ${label}`);
  }
  return parts.slice(0, 4).join(" · ");
}

async function appendPriorityWatchers(
  admin: Admin,
  flavorId: string,
  clientId: string | null | undefined,
  recipients: Set<string>
) {
  if (!clientId) return;
  const { data, error } = await admin.rpc("client_priority_push_recipients", {
    p_flavor_id: flavorId,
    p_client_id: clientId,
  });
  if (error) return;
  for (const id of data ?? []) recipients.add(String(id));
}

const ICON_PATH = "/flavors/paloalto/icono.png";

function notificationAssets() {
  const origin = appOrigin();
  const icon = `${origin}${ICON_PATH}`;
  return { icon, badge: icon };
}
const MEET_JOIN_URL = "https://meet.google.com/new";
const RESEND_FROM =
  Deno.env.get("RESEND_FROM") ??
  Deno.env.get("SIGNUP_APPROVAL_FROM_EMAIL") ??
  "Companion <onboarding@resend.dev>";

function appOrigin(): string {
  const direct =
    Deno.env.get("PUBLIC_APP_URL")?.trim() ||
    Deno.env.get("NEXT_PUBLIC_APP_URL")?.trim();
  if (direct) return direct.replace(/\/$/, "");
  const vercel = Deno.env.get("VERCEL_URL")?.trim();
  if (vercel) return `https://${vercel.replace(/\/$/, "")}`;
  return "https://companion-gest.vercel.app";
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function sendResendEmail(input: { to: string; subject: string; html: string }) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return { ok: false, reason: "RESEND_API_KEY missing" };
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: RESEND_FROM,
      to: [input.to],
      subject: input.subject,
      html: input.html,
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    return { ok: false, reason: text || res.statusText };
  }
  return { ok: true };
}

function meetInviteEmailHtml(input: {
  title: string;
  preview: string;
  chatUrl: string;
}) {
  return `<!doctype html><html lang="es"><body style="font-family:system-ui,sans-serif;color:#141413;line-height:1.5">
<p style="font-size:15px;font-weight:700">${escapeHtml(input.title)}</p>
<p style="color:#5C5A55">${escapeHtml(input.preview)}</p>
<p><a href="${escapeHtml(MEET_JOIN_URL)}" style="display:inline-block;background:#FACC15;color:#141413;font-weight:700;padding:10px 16px;border-radius:999px;text-decoration:none">Unirme al Meet</a></p>
<p style="font-size:13px;color:#5C5A55"><a href="${escapeHtml(input.chatUrl)}">Abrir el chat en Companion</a></p>
</body></html>`;
}

function mentions(content: string, name: string) {
  const trimmed = name.trim();
  if (!trimmed) return false;
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|\\s)@${escaped}(?=$|[\\s.,;:!?])`, "i").test(content);
}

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

  const assets = notificationAssets();
  const payload = JSON.stringify({
    title: notice.title,
    body: notice.body,
    icon: assets.icon,
    badge: assets.badge,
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
      .select(
        "assignee_ids, assigned_to, client_id, created_by, title, status, plan_year, plan_month, plan_day"
      )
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
    await appendPriorityWatchers(admin, body.flavor_id, task.client_id, assignees);
    if (body.actor_id) assignees.delete(String(body.actor_id));

    const { data: actor } = body.actor_id
      ? await admin.from("profiles").select("display_name").eq("id", body.actor_id).maybeSingle()
      : { data: null };
    const actorName = actor?.display_name || "Equipo";
    const statusLabel = STATUS_LABELS[task.status] ?? task.status;
    const plannerHref = plannerTaskHref(task);
    const title =
      body.op === "INSERT"
        ? `${actorName} sumó «${task.title}»${clientName}`
        : `${actorName} cambió «${task.title}»${clientName} → ${statusLabel}`;

    const sent = await deliver(admin, [...assignees], {
      flavorId: body.flavor_id,
      actorId: body.actor_id ?? null,
      kind: body.op === "INSERT" ? "task_assigned" : "status_change",
      title,
      body:
        body.op === "INSERT"
          ? `Nueva pieza en el planificador · estado ${statusLabel}`
          : `${task.title} · ${statusLabel}`,
      href: body.op === "INSERT" && task.client_id ? plannerHref : `/tasks?task=${encodeURIComponent(String(body.task_id))}`,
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

    const isMeetingInvite = Boolean(body.is_meeting_invite);
    const { data: flavorProfiles } = await admin
      .from("profiles")
      .select("id, display_name, email, meet_email, is_agent")
      .eq("flavor_id", body.flavor_id);

    const recipients = new Set<string>();
    const mentioned = new Set<string>();
    const content = String(body.content || "");
    if (channel?.kind === "dm") {
      for (const id of [channel.participant_low, channel.participant_high]) {
        if (id && id !== body.author_id) recipients.add(String(id));
      }
    } else if (isMeetingInvite) {
      const allowed = members ? new Set(members.map(String)) : null;
      const channelMemberIds = channel?.member_ids?.length ? channel.member_ids : null;
      for (const profile of flavorProfiles ?? []) {
        if (profile.is_agent) continue;
        if (profile.id === body.author_id) continue;
        if (channelMemberIds && !channelMemberIds.includes(profile.id)) continue;
        if (allowed && !allowed.has(String(profile.id))) continue;
        recipients.add(String(profile.id));
      }
    } else {
      const allowed = members ? new Set(members.map(String)) : null;
      for (const profile of flavorProfiles ?? []) {
        if (profile.is_agent) continue;
        if (profile.id === body.author_id) continue;
        if (channel?.member_ids?.length && !channel.member_ids.includes(profile.id)) continue;
        if (allowed && !allowed.has(String(profile.id))) continue;
        recipients.add(String(profile.id));
        if (mentions(content, String(profile.display_name || ""))) {
          mentioned.add(String(profile.id));
        }
      }
    }

    const { data: author } = await admin
      .from("profiles")
      .select("display_name")
      .eq("id", body.author_id)
      .maybeSingle();
    const preview = formatChatPreviewForNotification(String(body.content || ""));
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
      place = `#${label}`;
      if (clientId) place += " (cliente)";
    }
    const title = isMeetingInvite
      ? channel?.kind === "dm"
        ? `${who} · Invitación a Meet directo`
        : `${who} inició un Meet en ${place}`
      : place
        ? `${who} en ${place}`
        : `${who} · Mensaje directo`;
    const mentionTitle = place ? `${who} te mencionó en ${place}` : `${who} te mencionó`;
    const chatPath = `/team?channel=${encodeURIComponent(String(body.channel_id))}&message=${encodeURIComponent(String(body.message_id))}`;
    const tag = isMeetingInvite ? `meet:${body.message_id}` : `message:${body.message_id}`;
    const baseNotice = {
      flavorId: body.flavor_id,
      actorId: body.author_id ?? null,
      kind: isMeetingInvite ? "meet_invite" : "team_message",
      body: preview,
      href: chatPath,
      tag,
      sourceMessageId: body.message_id,
    };

    let sent: PushResult[] = [];
    if (isMeetingInvite || channel?.kind === "dm") {
      sent = await deliver(admin, [...recipients], { ...baseNotice, title });
    } else {
      const mentionedOnly = [...mentioned].filter((id) => recipients.has(id));
      const others = [...recipients].filter((id) => !mentioned.has(id));
      if (mentionedOnly.length) {
        sent.push(
          ...(await deliver(admin, mentionedOnly, { ...baseNotice, title: mentionTitle }))
        );
      }
      if (others.length) {
        sent.push(...(await deliver(admin, others, { ...baseNotice, title })));
      }
    }
    const emailResults: { to: string; ok: boolean; reason?: string }[] = [];
    if (isMeetingInvite && recipients.size > 0) {
      const origin = appOrigin();
      const chatUrl = `${origin}${chatPath}`;
      const html = meetInviteEmailHtml({ title, preview, chatUrl });
      const subject = title;
      for (const profile of flavorProfiles ?? []) {
        if (!recipients.has(String(profile.id))) continue;
        const to = String(profile.meet_email || profile.email || "").trim();
        if (!to) continue;
        const result = await sendResendEmail({ to, subject, html });
        emailResults.push({ to, ok: result.ok, reason: result.reason });
      }
    }
    const failed = sent.some((item) => item.status >= 400);
    return json({ sent, emails: emailResults }, failed ? 502 : 200);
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

  if (body.kind === "planner_piece") {
    const { data: task, error: taskError } = await admin
      .from("tasks")
      .select(
        "title, status, client_id, plan_year, plan_month, plan_day, platform_statuses"
      )
      .eq("id", body.task_id)
      .maybeSingle();
    if (taskError) return json({ step: "planner-task", message: taskError.message }, 500);
    if (!task?.client_id) return json({ sent: [] });

    const { data: client } = await admin
      .from("clients")
      .select("name, archived_at")
      .eq("id", task.client_id)
      .maybeSingle();
    if (client?.archived_at) return json({ sent: [] });

    const recipients = new Set<string>();
    await appendPriorityWatchers(admin, body.flavor_id, task.client_id, recipients);
    if (body.actor_id) recipients.delete(String(body.actor_id));
    if (recipients.size === 0) return json({ sent: [] });

    const { data: actor } = body.actor_id
      ? await admin.from("profiles").select("display_name").eq("id", body.actor_id).maybeSingle()
      : { data: null };
    const actorName = actor?.display_name || "Equipo";
    const clientName = client?.name || "Cliente";
    const statusLabel = STATUS_LABELS[task.status] ?? task.status;
    const platforms = platformStatusSummary(task.platform_statuses);
    const detail = platforms || statusLabel;
    const href = plannerTaskHref({ ...task, id: body.task_id });

    const sent = await deliver(admin, [...recipients], {
      flavorId: body.flavor_id,
      actorId: body.actor_id ?? null,
      kind: "status_change",
      title: `${actorName} actualizó «${task.title}» (${clientName})`,
      body: `Planificador · ${detail}`,
      href,
      tag: `planner:${body.task_id}`,
      sourceTaskId: body.task_id,
    });
    const failed = sent.some((item) => item.status >= 400);
    return json({ sent }, failed ? 502 : 200);
  }

  if (body.kind === "meta_structure") {
    const clientId = String(body.client_id || "");
    if (!clientId) return json({ sent: [] });

    const { data: client, error: clientError } = await admin
      .from("clients")
      .select("name, archived_at")
      .eq("id", clientId)
      .maybeSingle();
    if (clientError) return json({ step: "meta-client", message: clientError.message }, 500);
    if (!client || client.archived_at) return json({ sent: [] });

    const { data: recipientRows, error: recipError } = await admin.rpc(
      "client_ad_push_recipients",
      { p_client_id: clientId }
    );
    if (recipError) return json({ step: "meta-recipients", message: recipError.message }, 500);
    const recipients = (recipientRows ?? []).map((id: string) => String(id));

    const clientName = client.name || "Cliente";
    const summary =
      String(body.summary || "").trim() ||
      `${Number(body.change_count) || 1} cambios nuevos en Meta Ads`;
    const href = `/clients/${encodeURIComponent(clientId)}?tab=marketing`;
    const batchKey = String(body.batch_synced_at || body.client_id || "batch").replace(/[:.]/g, "-");

    const sent = await deliver(admin, recipients, {
      flavorId: body.flavor_id || "palo-alto",
      actorId: null,
      kind: "meta_ads_structure",
      title: `Meta Ads · ${clientName}`,
      body: summary,
      href,
      tag: `meta-structure:${clientId}:${batchKey}`,
    });
    const failed = sent.some((item) => item.status >= 400);
    return json({ sent }, failed ? 502 : 200);
  }

  return json({ sent: [] });
});
