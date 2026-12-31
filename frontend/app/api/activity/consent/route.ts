import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseSchemaCacheMiss } from "@/lib/meta/supabaseSchema";
import { TELEMETRY_CONSENT_VERSION } from "@/lib/activity/consent";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Lee la decisión de telemetría guardada en DB para el usuario autenticado. */
export async function GET() {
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

  const { data, error } = await db
    .from("profiles")
    .select("telemetry_opt_in, telemetry_consent_at, telemetry_consent_version")
    .eq("id", user.id)
    .maybeSingle();

  if (error) {
    if (isSupabaseSchemaCacheMiss(error) || /column .* does not exist/i.test(error.message)) {
      return NextResponse.json({
        ok: true,
        userId: user.id,
        migrationPending: true,
        answered: false,
        optIn: false,
        version: TELEMETRY_CONSENT_VERSION,
      });
    }
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  const optIn = typeof data?.telemetry_opt_in === "boolean" ? data.telemetry_opt_in : null;
  const version = typeof data?.telemetry_consent_version === "string" ? data.telemetry_consent_version : null;
  const answered = optIn !== null && version === TELEMETRY_CONSENT_VERSION;

  return NextResponse.json({
    ok: true,
    userId: user.id,
    answered,
    optIn: optIn ?? false,
    version: version ?? TELEMETRY_CONSENT_VERSION,
    decidedAt: typeof data?.telemetry_consent_at === "string" ? data.telemetry_consent_at : null,
  });
}

/** Guarda la decisión única de telemetría del usuario autenticado en DB. */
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

  const body = (await request.json().catch(() => ({}))) as { optIn?: unknown };
  if (typeof body.optIn !== "boolean") {
    return NextResponse.json({ ok: false, error: "optIn debe ser booleano." }, { status: 400 });
  }

  const decidedAt = new Date().toISOString();
  const { error } = await db
    .from("profiles")
    .update({
      telemetry_opt_in: body.optIn,
      telemetry_consent_at: decidedAt,
      telemetry_consent_version: TELEMETRY_CONSENT_VERSION,
    })
    .eq("id", user.id);

  if (error) {
    if (isSupabaseSchemaCacheMiss(error) || /column .* does not exist/i.test(error.message)) {
      return NextResponse.json({
        ok: true,
        migrationPending: true,
        optIn: body.optIn,
        version: TELEMETRY_CONSENT_VERSION,
        decidedAt,
      });
    }
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    optIn: body.optIn,
    version: TELEMETRY_CONSENT_VERSION,
    decidedAt,
  });
}
