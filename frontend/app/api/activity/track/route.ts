import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit } from "@/lib/auth/rateLimit";
import { trackActivity } from "@/lib/activity/emitter";
import type {
  ActivityCategory,
  ActivityEventInput,
  ClientActivityEventInput,
} from "@/lib/activity/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_CLIENT_BATCH = 50;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 120;

const ALLOWED_CLIENT_CATEGORIES = new Set<ActivityCategory>([
  "page_view",
  "presence",
  "auth",
  "task",
  "client",
  "chat",
  "interaction",
]);

function isValidClientEvent(raw: unknown): raw is ClientActivityEventInput {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const ev = raw as Record<string, unknown>;
  if (typeof ev.category !== "string" || !ALLOWED_CLIENT_CATEGORIES.has(ev.category as ActivityCategory)) {
    return false;
  }
  if (typeof ev.action !== "string" || !ev.action.trim()) return false;
  // Desde el cliente solo permitimos logout en categoría auth (login/change-password son server-only)
  if (ev.category === "auth" && ev.action.trim() !== "logout") return false;
  return true;
}

export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const db = getSupabaseAdminClient();
  if (!supabase || !db) {
    return NextResponse.json({ ok: false, error: "Servicio no disponible." }, { status: 503 });
  }

  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user?.id) {
    return NextResponse.json({ ok: false, error: "Sin sesión activa." }, { status: 401 });
  }

  const limited = checkRateLimit(
    `activity-track:${user.id}`,
    RATE_LIMIT_MAX_REQUESTS,
    RATE_LIMIT_WINDOW_MS,
  );
  if (!limited.ok) {
    return NextResponse.json(
      { ok: false, error: "Demasiados eventos." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } },
    );
  }

  let body: { events?: unknown };
  try {
    const text = await request.text();
    if (text.length > 64 * 1024) {
      return NextResponse.json({ ok: false, error: "Payload demasiado grande." }, { status: 413 });
    }
    body = JSON.parse(text) as { events?: unknown };
  } catch {
    return NextResponse.json({ ok: false, error: "JSON inválido." }, { status: 400 });
  }

  const rawEvents = Array.isArray(body?.events) ? body.events.slice(0, MAX_CLIENT_BATCH) : [];
  if (rawEvents.length === 0) {
    return NextResponse.json({ ok: true, queued: 0 }, { status: 202 });
  }

  // Identidad y flavor SIEMPRE desde la sesión/perfil en servidor (nunca del body)
  const { data: profile } = await db
    .from("profiles")
    .select("display_name, username, active_flavor_id, flavor_id")
    .eq("id", user.id)
    .maybeSingle();

  const flavorId = String(profile?.active_flavor_id || profile?.flavor_id || "companion");
  const displayName =
    (typeof profile?.display_name === "string" && profile.display_name.trim()) ||
    (typeof profile?.username === "string" && profile.username.trim()) ||
    (typeof user.user_metadata?.display_name === "string" && user.user_metadata.display_name.trim()) ||
    (typeof user.user_metadata?.name === "string" && user.user_metadata.name.trim()) ||
    user.id.slice(0, 8);

  const normalized: ActivityEventInput[] = [];
  for (const raw of rawEvents) {
    if (!isValidClientEvent(raw)) continue;
    normalized.push({
      id: raw.id,
      occurred_at: raw.occurred_at,
      flavor_id: flavorId,
      user_id: user.id,
      user_display_name: displayName,
      category: raw.category,
      action: raw.action,
      entity_type: raw.entity_type ?? null,
      entity_id: raw.entity_id ?? null,
      entity_label: raw.entity_label ?? null,
      status: raw.status === "error" ? "error" : "ok",
      error_message: raw.error_message ?? null,
      source: "client",
      metadata: raw.metadata,
    });
  }

  if (normalized.length > 0) {
    trackActivity(normalized);
  }

  return NextResponse.json({ ok: true, queued: normalized.length }, { status: 202 });
}
