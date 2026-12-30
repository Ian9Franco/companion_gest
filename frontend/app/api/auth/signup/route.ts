import { NextRequest, NextResponse } from "next/server";
import { checkPersistentRateLimit } from "@/lib/auth/rateLimit";
import { sendAdminSignupNotification } from "@/lib/signupApproval/email";
import { buildTokenExpiryIso } from "@/lib/signupApproval/validation";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_IP = 10;
const MAX_PER_EMAIL = 4;
const MIN_PASSWORD_LENGTH = 8;

const GENERIC_SUCCESS_MESSAGE =
  "Recibimos tu solicitud. Un administrador la revisará y te avisaremos por email cuando tu acceso esté habilitado.";
const GENERIC_ERROR_MESSAGE =
  "No pudimos procesar tu solicitud. Probá de nuevo en unos minutos.";
const GENERIC_RATE_LIMIT_MESSAGE =
  "Demasiados intentos. Esperá unos minutos antes de volver a probar.";

function clientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/**
 * Registro neutro sin flavor (camino único de alta + token + aviso al admin):
 * - Rate limit persistente en Supabase por IP y por email.
 * - Contraseña mínima de 8 caracteres.
 * - Crea la cuenta en `pending` con `flavor_id = null`, `active_flavor_id = null`.
 * - Verifica el error de cada insert/upsert (perfil, solicitud, token) y si algo falla
 *   devuelve un error genérico, nunca éxito silencioso.
 * - Envía un único mail al admin con un botón por cada flavor + Rechazar.
 */
export async function POST(request: NextRequest) {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: "Servicio no disponible." },
      { status: 503 },
    );
  }

  const ip = clientIp(request);
  const ipLimit = await checkPersistentRateLimit(
    admin,
    `auth-signup:ip:${ip}`,
    MAX_PER_IP,
    WINDOW_MS,
  );
  if (!ipLimit.ok) {
    return NextResponse.json(
      { ok: false, error: GENERIC_RATE_LIMIT_MESSAGE },
      { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSec) } },
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    email?: string;
    password?: string;
    role?: string;
    profileIcon?: string;
    profileColor?: string;
    avatarUrl?: string;
    anydeskId?: string;
  };

  const name = String(body.name ?? "").trim().slice(0, 80);
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");

  if (!name || !isValidEmail(email)) {
    return NextResponse.json(
      { ok: false, error: "Completá nombre y un email válido." },
      { status: 400 },
    );
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return NextResponse.json(
      {
        ok: false,
        error: `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`,
      },
      { status: 400 },
    );
  }

  const emailLimit = await checkPersistentRateLimit(
    admin,
    `auth-signup:email:${email}`,
    MAX_PER_EMAIL,
    WINDOW_MS,
  );
  if (!emailLimit.ok) {
    return NextResponse.json(
      { ok: false, error: GENERIC_RATE_LIMIT_MESSAGE },
      { status: 429, headers: { "Retry-After": String(emailLimit.retryAfterSec) } },
    );
  }

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      display_name: name,
      role: String(body.role ?? "").trim() || "Colaborador",
      profile_icon: String(body.profileIcon ?? "sparkles"),
      profile_color: String(body.profileColor ?? "#F6C8E4"),
      avatar_url: String(body.avatarUrl ?? ""),
      anydesk_id: String(body.anydeskId ?? "").trim(),
    },
  });

  // Respuesta neutra si el email ya existe (evita enumeración de cuentas).
  if (createError || !created.user) {
    const msg = createError?.message ?? "";
    if (/already registered|already exists|duplicate/i.test(msg)) {
      return NextResponse.json({ ok: true, notice: GENERIC_SUCCESS_MESSAGE });
    }
    return NextResponse.json(
      { ok: false, error: GENERIC_ERROR_MESSAGE },
      { status: 400 },
    );
  }

  const userId = created.user.id;
  const nowIso = new Date().toISOString();

  const rollbackUser = async () => {
    await admin.auth.admin.deleteUser(userId).catch(() => undefined);
  };

  const { error: profileError } = await admin.from("profiles").upsert(
    {
      id: userId,
      email,
      display_name: name,
      role: String(body.role ?? "").trim() || "Colaborador",
      profile_icon: String(body.profileIcon ?? "sparkles"),
      profile_color: String(body.profileColor ?? "#F6C8E4"),
      avatar_url: String(body.avatarUrl ?? ""),
      anydesk_id: String(body.anydeskId ?? "").trim(),
      flavor_id: null,
      active_flavor_id: null,
      approval_status: "pending",
    },
    { onConflict: "id" },
  );

  if (profileError) {
    console.error("[auth/signup] profiles.upsert failed:", profileError.message);
    await rollbackUser();
    return NextResponse.json(
      { ok: false, error: GENERIC_ERROR_MESSAGE },
      { status: 500 },
    );
  }

  const { error: requestError } = await admin
    .from("flavor_access_requests")
    .insert({
      user_id: userId,
      target_flavor_id: null,
      status: "pending",
    });

  if (requestError) {
    console.error("[auth/signup] flavor_access_requests.insert failed:", requestError.message);
    await rollbackUser();
    return NextResponse.json(
      { ok: false, error: GENERIC_ERROR_MESSAGE },
      { status: 500 },
    );
  }

  const { data: tokenRow, error: tokenError } = await admin
    .from("signup_approval_tokens")
    .insert({
      user_id: userId,
      target_flavor_id: null,
      expires_at: buildTokenExpiryIso(),
    })
    .select("token")
    .single();

  if (tokenError || !tokenRow?.token) {
    console.error(
      "[auth/signup] signup_approval_tokens.insert failed:",
      tokenError?.message ?? "missing_token",
    );
    await rollbackUser();
    return NextResponse.json(
      { ok: false, error: GENERIC_ERROR_MESSAGE },
      { status: 500 },
    );
  }

  const mailRes = await sendAdminSignupNotification({
    name,
    email,
    token: String(tokenRow.token),
    createdAt: nowIso,
    origin: request.nextUrl.origin,
  }).catch((err: unknown) => ({
    ok: false as const,
    reason: err instanceof Error ? err.message : "mail_error",
  }));

  if (!mailRes.ok) {
    console.error("[auth/signup] sendAdminSignupNotification failed:", mailRes.reason);
  }

  return NextResponse.json({ ok: true, notice: GENERIC_SUCCESS_MESSAGE });
}
