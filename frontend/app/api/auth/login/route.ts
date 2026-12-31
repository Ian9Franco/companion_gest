import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { INVALID_LOGIN_MESSAGE } from "@/lib/auth/loginCredentials";
import { resolveLoginEmail } from "@/lib/auth/resolveLoginEmail";
import { checkRateLimit } from "@/lib/auth/rateLimit";
import { ENV_CONFIG } from "@/lib/supabase/config";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { trackActivity } from "@/lib/activity/emitter";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 40;

function clientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export async function POST(request: NextRequest) {
  const ip = clientIp(request);
  const limited = checkRateLimit(`auth-login:${ip}`, MAX_ATTEMPTS, WINDOW_MS);
  if (!limited.ok) {
    return NextResponse.json(
      { ok: false, error: INVALID_LOGIN_MESSAGE },
      {
        status: 429,
        headers: { "Retry-After": String(limited.retryAfterSec) },
      }
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    identifier?: string;
    password?: string;
  };
  const identifier = String(body.identifier ?? "");
  const password = String(body.password ?? "");

  if (!identifier.trim() || !password) {
    return NextResponse.json(
      { ok: false, error: INVALID_LOGIN_MESSAGE },
      { status: 401 }
    );
  }

  const admin = getSupabaseAdminClient();
  const supabaseUrl = ENV_CONFIG.supabaseUrl;
  const anonKey = ENV_CONFIG.supabaseAnonKey;
  if (!admin || !supabaseUrl || !anonKey) {
    return NextResponse.json({ ok: false, error: "Servicio no disponible." }, { status: 503 });
  }

  const email = await resolveLoginEmail(admin, identifier);
  if (!email) {
    trackActivity({
      flavor_id: "companion",
      category: "auth",
      action: "login",
      status: "error",
      error_message: "Credenciales inválidas",
      source: "server",
    });
    return NextResponse.json(
      { ok: false, error: INVALID_LOGIN_MESSAGE },
      { status: 401 }
    );
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await authClient.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.session) {
    trackActivity({
      flavor_id: "companion",
      category: "auth",
      action: "login",
      status: "error",
      error_message: "Credenciales inválidas",
      source: "server",
    });
    return NextResponse.json(
      { ok: false, error: INVALID_LOGIN_MESSAGE },
      { status: 401 }
    );
  }

  const userId = data.user?.id ?? null;
  let flavorId = "companion";
  let displayName: string | null = null;
  if (userId) {
    const { data: profile } = await admin
      .from("profiles")
      .select("display_name, username, active_flavor_id, flavor_id")
      .eq("id", userId)
      .maybeSingle();
    if (profile) {
      flavorId = String(profile.active_flavor_id || profile.flavor_id || "companion");
      displayName =
        (typeof profile.display_name === "string" && profile.display_name.trim()) ||
        (typeof profile.username === "string" && profile.username.trim()) ||
        null;
    }
  }

  trackActivity({
    flavor_id: flavorId,
    user_id: userId,
    user_display_name: displayName,
    category: "auth",
    action: "login",
    status: "ok",
    source: "server",
  });

  return NextResponse.json({
    ok: true,
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
  });
}