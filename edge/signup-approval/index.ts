import { createClient } from "npm:@supabase/supabase-js@2";

const ADMIN_EMAIL =
  Deno.env.get("SIGNUP_APPROVAL_EMAIL") ??
  Deno.env.get("SIGNUP_ADMIN_EMAIL") ??
  "pontornoian@gmail.com";
const FROM_EMAIL =
  Deno.env.get("RESEND_FROM") ??
  Deno.env.get("SIGNUP_APPROVAL_FROM_EMAIL") ??
  "Companion <onboarding@resend.dev>";

function htmlPage(title: string, body: string, status = 200) {
  return new Response(
    `<!doctype html><html lang="es"><head><meta charset="utf-8"/><title>${title}</title>
<style>body{font-family:system-ui,sans-serif;max-width:32rem;margin:3rem auto;padding:0 1rem;color:#141413}
h1{font-size:1.35rem}p{line-height:1.5;color:#5C5A55}</style></head><body><h1>${title}</h1>${body}</body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8" } }
  );
}

async function sendAdminEmail(input: {
  to: string;
  subject: string;
  html: string;
}) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return { ok: false, reason: "RESEND_API_KEY missing" };
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: FROM_EMAIL,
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

async function notifyAdminForUser(
  admin: ReturnType<typeof createClient>,
  request: Request,
  userId: string
) {
  const { data: profile } = await admin
    .from("profiles")
    .select("id, email, display_name, flavor_id, approval_status")
    .eq("id", userId)
    .maybeSingle();
  if (!profile || profile.approval_status !== "pending") {
    return { ok: false, reason: "not_pending" };
  }
  const { data: tokenRow } = await admin
    .from("signup_approval_tokens")
    .select("token")
    .eq("user_id", userId)
    .is("used_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  let token = tokenRow?.token as string | undefined;
  if (!token) {
    const { data: inserted } = await admin
      .from("signup_approval_tokens")
      .insert({ user_id: userId })
      .select("token")
      .single();
    token = inserted?.token as string | undefined;
  }
  if (!token) return { ok: false, reason: "no_token" };

  const { data: config } = await admin.rpc("signup_approval_runtime_config");
  const fnBase = String(config?.function_url || new URL(request.url).origin);
  const approveUrl = `${fnBase}?token=${encodeURIComponent(token)}&action=approve`;
  const rejectUrl = `${fnBase}?token=${encodeURIComponent(token)}&action=reject`;
  const name = String(profile.display_name || "Usuario");
  const email = String(profile.email || "");
  const flavorId = String(profile.flavor_id || "");

  return sendAdminEmail({
    to: ADMIN_EMAIL,
    subject: `[Companion] Nueva solicitud de acceso — ${name}`,
    html: `
      <p><strong>${name}</strong> (${email}) pidió acceso al espacio <strong>${flavorId}</strong>.</p>
      <p>
        <a href="${approveUrl}">Aprobar acceso</a><br/>
        <a href="${rejectUrl}">Rechazar</a>
      </p>
      <p style="color:#777;font-size:12px">Los enlaces vencen en 14 días.</p>
    `,
  });
}

Deno.serve(async (request) => {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) {
    return new Response("missing supabase env", { status: 500 });
  }
  const admin = createClient(supabaseUrl, serviceKey);

  const url = new URL(request.url);

  if (request.method === "GET") {
    const token = url.searchParams.get("token")?.trim();
    const action = url.searchParams.get("action")?.trim();
    if (!token || (action !== "approve" && action !== "reject")) {
      return htmlPage("Enlace inválido", "<p>El enlace de aprobación no es válido.</p>", 400);
    }
    const decision = action === "approve" ? "approved" : "rejected";
    const { data, error } = await admin.rpc("apply_signup_approval_decision", {
      p_token: token,
      p_decision: decision,
    });
    if (error || !data?.ok) {
      return htmlPage(
        "No se pudo procesar",
        "<p>El enlace expiró o ya fue utilizado. Pedile al usuario que vuelva a registrarse o contactá soporte.</p>",
        400
      );
    }
    if (decision === "approved") {
      return htmlPage(
        "Cuenta aprobada",
        "<p>La solicitud fue aprobada. El usuario ya puede iniciar sesión en la app.</p>"
      );
    }
    return htmlPage(
      "Solicitud rechazada",
      "<p>La solicitud fue marcada como rechazada. El usuario no podrá ingresar.</p>"
    );
  }

  if (request.method !== "POST") {
    return new Response("ok");
  }

  const { data: config } = await admin.rpc("signup_approval_runtime_config");
  const secret = request.headers.get("x-signup-approval-secret");
  if (!config?.webhook_secret || secret !== config.webhook_secret) {
    return new Response("unauthorized", { status: 401 });
  }

  const body = await request.json().catch(() => ({}));

  if (body.kind === "client_notify") {
    const authHeader = request.headers.get("Authorization") ?? "";
    const jwt = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!jwt) return new Response("unauthorized", { status: 401 });
    const { data: userData, error: userError } = await admin.auth.getUser(jwt);
    const uid = userData.user?.id;
    if (userError || !uid || uid !== String(body.user_id || "")) {
      return new Response("unauthorized", { status: 401 });
    }
    const mail = await notifyAdminForUser(admin, request, uid);
    return new Response(JSON.stringify({ sent: mail.ok, reason: mail.ok ? null : mail.reason }), {
      status: mail.ok ? 200 : 502,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (body.kind !== "notify") {
    return new Response(JSON.stringify({ ignored: true }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  const name = String(body.display_name || "Usuario");
  const email = String(body.email || "");
  const flavorId = String(body.flavor_id || "");
  const token = String(body.token || "");
  const fnBase = String(config.function_url || url.origin);
  const approveUrl = `${fnBase}?token=${encodeURIComponent(token)}&action=approve`;
  const rejectUrl = `${fnBase}?token=${encodeURIComponent(token)}&action=reject`;

  const mail = await sendAdminEmail({
    to: ADMIN_EMAIL,
    subject: `[Companion] Nueva solicitud de acceso — ${name}`,
    html: `
      <p><strong>${name}</strong> (${email}) pidió acceso al espacio <strong>${flavorId}</strong>.</p>
      <p>
        <a href="${approveUrl}">Aprobar acceso</a><br/>
        <a href="${rejectUrl}">Rechazar</a>
      </p>
      <p style="color:#777;font-size:12px">Los enlaces vencen en 14 días.</p>
    `,
  });

  return new Response(JSON.stringify({ sent: mail.ok, reason: mail.ok ? null : mail.reason }), {
    status: mail.ok ? 200 : 502,
    headers: { "Content-Type": "application/json" },
  });
});