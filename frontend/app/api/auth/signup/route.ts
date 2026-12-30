import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/auth/rateLimit";
import { sendAdminSignupNotification } from "@/lib/signupApproval/email";
import { buildTokenExpiryIso } from "@/lib/signupApproval/validation";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_IP = 10;
const MAX_PER_EMAIL = 4;

const GENERIC_SUCCESS_MESSAGE =
  "Recibimos tu solicitud. Un administrador la revisará y te avisaremos por email cuando tu acceso esté habilitado.";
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
 * Registro neutro sin flavor:
 * - Rate limit por IP y por email.
 * - Crea la cuenta en `pending` con `flavor_id = null`, `active_flavor_id = null`.
 * - Crea solicitud con `target_flavor_id = null` y token de 7 días.
 * - Envía el mail al admin con un botón por cada flavor + Rechazar.
 * - Nunca revela si un email ya existe ni qué flavors existen.
 */
export async function POST(request: NextRequest) {
  const ip = clientIp(request);
  const ipLimit = checkRateLimit(`auth-signup:ip:${ip}`, MAX_PER_IP, WINDOW_MS);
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
  if (password.length < 6) {
    return NextResponse.json(
      { ok: false, error: "La contraseña debe tener al menos 6 caracteres." },
      { status: 400 },
    );
  }

  const emailLimit = checkRateLimit(`auth-signup:email:${email}`, MAX_PER_EMAIL, WINDOW_MS);
  if (!emailLimit.ok) {
    return NextResponse.json(
      { ok: false, error: GENERIC_RATE_LIMIT_MESSAGE },
      { status: 429, headers: { "Retry-After": String(emailLimit.retryAfterSec) } },
    );
  }

  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: "Servicio no disponible." },
      { status: 503 },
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
      { ok: false, error: "No pudimos procesar tu solicitud. Probá de nuevo." },
      { status: 400 },
    );
  }

  const userId = created.user.id;
  const nowIso = new Date().toISOString();

  await admin.from("profiles").upsert(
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

  // Solicitud sin flavor asignado todavía
  await admin
    .from("flavor_access_requests")
    .insert({
      user_id: userId,
      target_flavor_id: null,
      status: "pending",
    })
    .then(() => undefined, () => undefined);

  // Token único con expiración de 7 días (sin flavor fijado)
  const { data: tokenRow } = await admin
    .from("signup_approval_tokens")
    .insert({
      user_id: userId,
      target_flavor_id: null,
      expires_at: buildTokenExpiryIso(),
    })
    .select("token")
    .single();

  const token = tokenRow?.token ? String(tokenRow.token) : null;
  if (token) {
    await sendAdminSignupNotification({
      name,
      email,
      token,
      createdAt: nowIso,
      origin: request.nextUrl.origin,
    }).catch(() => undefined);
  }

  return NextResponse.json({ ok: true, notice: GENERIC_SUCCESS_MESSAGE });
}
