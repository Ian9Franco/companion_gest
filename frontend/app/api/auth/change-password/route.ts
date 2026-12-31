import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { changePasswordPayloadErrors } from "@/lib/auth/changePassword";
import { checkRateLimit } from "@/lib/auth/rateLimit";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { ENV_CONFIG } from "@/lib/supabase/config";
import { trackActivity } from "@/lib/activity/emitter";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 12;

const WRONG_CURRENT_MESSAGE = "La contraseña actual no es correcta.";
const GENERIC_FAILURE = "No se pudo cambiar la contraseña. Intentá de nuevo.";

function bearerToken(request: NextRequest): string {
  return (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
}

function clientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export async function POST(request: NextRequest) {
  const jwt = bearerToken(request);
  if (!jwt) {
    return NextResponse.json({ ok: false, error: "Sin sesión activa." }, { status: 401 });
  }

  const ip = clientIp(request);
  const ipLimited = checkRateLimit(`auth-change-password:${ip}`, MAX_ATTEMPTS, WINDOW_MS);
  if (!ipLimited.ok) {
    return NextResponse.json(
      { ok: false, error: GENERIC_FAILURE },
      {
        status: 429,
        headers: { "Retry-After": String(ipLimited.retryAfterSec) },
      }
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    currentPassword?: string;
    newPassword?: string;
  };
  const currentPassword = String(body.currentPassword ?? "");
  const newPassword = String(body.newPassword ?? "");

  const validation = changePasswordPayloadErrors(currentPassword, newPassword);
  if (validation.current || validation.newPassword) {
    const message = validation.current ?? validation.newPassword ?? GENERIC_FAILURE;
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }

  const supabaseUrl = ENV_CONFIG.supabaseUrl;
  const anonKey = ENV_CONFIG.supabaseAnonKey;
  const admin = getSupabaseAdminClient();
  if (!admin || !supabaseUrl || !anonKey) {
    return NextResponse.json({ ok: false, error: "Servicio no disponible." }, { status: 503 });
  }

  const { data: userData, error: userError } = await admin.auth.getUser(jwt);
  const user = userData.user;
  const email = user?.email?.trim();
  if (userError || !user?.id || !email) {
    return NextResponse.json({ ok: false, error: "Sin sesión activa." }, { status: 401 });
  }

  const userLimited = checkRateLimit(
    `auth-change-password:user:${user.id}`,
    MAX_ATTEMPTS,
    WINDOW_MS
  );
  if (!userLimited.ok) {
    return NextResponse.json(
      { ok: false, error: GENERIC_FAILURE },
      {
        status: 429,
        headers: { "Retry-After": String(userLimited.retryAfterSec) },
      }
    );
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: signInData, error: signInError } = await authClient.auth.signInWithPassword({
    email,
    password: currentPassword,
  });

  const { data: profile } = await admin
    .from("profiles")
    .select("display_name, username, active_flavor_id, flavor_id")
    .eq("id", user.id)
    .maybeSingle();
  const flavorId = String(profile?.active_flavor_id || profile?.flavor_id || "companion");
  const displayName =
    (typeof profile?.display_name === "string" && profile.display_name.trim()) ||
    (typeof profile?.username === "string" && profile.username.trim()) ||
    null;

  if (signInError || !signInData.session) {
    trackActivity({
      flavor_id: flavorId,
      user_id: user.id,
      user_display_name: displayName,
      category: "auth",
      action: "auth.password_changed",
      status: "error",
      error_message: WRONG_CURRENT_MESSAGE,
      source: "server",
    });
    return NextResponse.json({ ok: false, error: WRONG_CURRENT_MESSAGE }, { status: 401 });
  }

  const { error: updateError } = await admin.auth.admin.updateUserById(user.id, {
    password: newPassword,
  });

  if (updateError) {
    trackActivity({
      flavor_id: flavorId,
      user_id: user.id,
      user_display_name: displayName,
      category: "auth",
      action: "auth.password_changed",
      status: "error",
      error_message: GENERIC_FAILURE,
      source: "server",
    });
    return NextResponse.json({ ok: false, error: GENERIC_FAILURE }, { status: 500 });
  }

  trackActivity({
    flavor_id: flavorId,
    user_id: user.id,
    user_display_name: displayName,
    category: "auth",
    action: "auth.password_changed",
    status: "ok",
    source: "server",
  });

  return NextResponse.json({ ok: true });
}