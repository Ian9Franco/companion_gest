import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { resolveDecisionTargetFlavor } from "@/lib/signupApproval/authorization";
import { sendApplicantDecisionEmail } from "@/lib/signupApproval/email";
import { buildTokenExpiryIso } from "@/lib/signupApproval/validation";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { ENV_CONFIG, isSupabaseConfigured } from "@/lib/supabase/config";

function createUserSupabaseClient(jwt: string) {
  if (!isSupabaseConfigured()) return null;
  return createClient(ENV_CONFIG.supabaseUrl, ENV_CONFIG.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: {
        Authorization: `Bearer ${jwt}`,
      },
    },
  });
}

/**
 * Decisión in-app desde el panel de Equipo (solo admins del flavor de destino).
 * Valida permisos mediante `is_flavor_admin(p_flavor)` usando la sesión del
 * usuario (no service_role) tanto para aprobar como para rechazar.
 */
export async function POST(request: NextRequest) {
  const jwt = (request.headers.get("authorization") ?? "")
    .replace(/^Bearer\s+/i, "")
    .trim();
  if (!jwt) {
    return NextResponse.json({ ok: false, error: "No autorizado." }, { status: 401 });
  }

  const userClient = createUserSupabaseClient(jwt);
  const admin = getSupabaseAdminClient();
  if (!userClient || !admin) {
    return NextResponse.json(
      { ok: false, error: "Servicio no disponible." },
      { status: 503 },
    );
  }

  const { data: callerData, error: callerError } = await userClient.auth.getUser(jwt);
  const callerId = callerData.user?.id;
  if (callerError || !callerId) {
    return NextResponse.json({ ok: false, error: "No autorizado." }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    userId?: string;
    decision?: string;
    targetFlavorId?: string | null;
  };

  const userId = String(body.userId ?? "").trim();
  const decision = String(body.decision ?? "").trim();
  const targetFlavorId =
    typeof body.targetFlavorId === "string" ? body.targetFlavorId.trim() : null;

  if (!userId || (decision !== "approved" && decision !== "rejected")) {
    return NextResponse.json({ ok: false, error: "Parámetros inválidos." }, { status: 400 });
  }

  const { data: targetProfile } = await admin
    .from("profiles")
    .select("id, email, display_name, approval_status, flavor_id")
    .eq("id", userId)
    .maybeSingle();

  if (!targetProfile || targetProfile.approval_status !== "pending") {
    return NextResponse.json(
      { ok: false, error: "La solicitud ya no está pendiente." },
      { status: 409 },
    );
  }

  const resolvedTarget = resolveDecisionTargetFlavor({
    decision,
    requestedFlavorId: targetFlavorId,
    profileFlavorId:
      typeof targetProfile.flavor_id === "string" ? targetProfile.flavor_id : null,
  });
  if (!resolvedTarget.ok) {
    return NextResponse.json(
      { ok: false, error: resolvedTarget.error },
      { status: resolvedTarget.status },
    );
  }

  // Validar con la sesión del usuario (no service_role) que administre el flavor de destino.
  const { data: isFlavorAdmin, error: permError } = await userClient.rpc(
    "is_flavor_admin",
    { p_flavor: resolvedTarget.authFlavorId },
  );

  if (permError || isFlavorAdmin !== true) {
    return NextResponse.json(
      { ok: false, error: "No tenés permisos de administrador para ese espacio." },
      { status: 403 },
    );
  }

  // Reutilizar un token pendiente existente o crear uno solo si el usuario no tenía ninguno.
  const { data: existingToken } = await admin
    .from("signup_approval_tokens")
    .select("token")
    .eq("user_id", userId)
    .is("target_flavor_id", null)
    .is("used_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  let token = existingToken?.token ? String(existingToken.token) : null;
  if (!token) {
    const { data: createdToken, error: tokenErr } = await admin
      .from("signup_approval_tokens")
      .insert({
        user_id: userId,
        target_flavor_id: null,
        expires_at: buildTokenExpiryIso(),
      })
      .select("token")
      .single();

    if (tokenErr || !createdToken?.token) {
      return NextResponse.json(
        { ok: false, error: "No se pudo preparar la aprobación." },
        { status: 500 },
      );
    }
    token = String(createdToken.token);
  }

  const { data: rpcRes, error: rpcError } = await admin.rpc(
    "apply_signup_approval_decision",
    {
      p_token: token,
      p_decision: decision,
      p_target_flavor: resolvedTarget.applyFlavorId,
    },
  );

  if (rpcError || !rpcRes?.ok) {
    return NextResponse.json(
      { ok: false, error: rpcError?.message ?? "No se pudo aplicar la decisión." },
      { status: 400 },
    );
  }

  if (targetProfile.email) {
    await sendApplicantDecisionEmail({
      email: String(targetProfile.email),
      name: String(targetProfile.display_name || "Usuario"),
      flavorId: resolvedTarget.applyFlavorId,
      decision,
      origin: request.nextUrl.origin,
    }).catch(() => undefined);
  }

  return NextResponse.json({
    ok: true,
    decision,
    targetFlavorId: resolvedTarget.applyFlavorId,
  });
}
