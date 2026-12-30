import { NextRequest, NextResponse } from "next/server";
import { isValidFlavorId } from "@/lib/flavors";
import { sendApplicantDecisionEmail } from "@/lib/signupApproval/email";
import { buildTokenExpiryIso } from "@/lib/signupApproval/validation";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * Decisión in-app desde el panel de Equipo (solo admins aprobados).
 * Reutiliza `apply_signup_approval_decision` con `p_target_flavor` para aprobar
 * registros sin flavor o rechazarlos, invalidando todos sus tokens pendientes.
 */
export async function POST(request: NextRequest) {
  const jwt = (request.headers.get("authorization") ?? "")
    .replace(/^Bearer\s+/i, "")
    .trim();
  if (!jwt) {
    return NextResponse.json({ ok: false, error: "No autorizado." }, { status: 401 });
  }

  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: "Servicio no disponible." },
      { status: 503 },
    );
  }

  const { data: callerData, error: callerError } = await admin.auth.getUser(jwt);
  const callerId = callerData.user?.id;
  if (callerError || !callerId) {
    return NextResponse.json({ ok: false, error: "No autorizado." }, { status: 401 });
  }

  const { data: callerProfile } = await admin
    .from("profiles")
    .select("approval_status, app_role")
    .eq("id", callerId)
    .maybeSingle();

  const { data: adminMemberships } = await admin
    .from("user_flavors")
    .select("flavor_id, role")
    .eq("user_id", callerId)
    .eq("role", "admin");

  const isAdmin =
    callerProfile?.approval_status === "approved" &&
    (callerProfile?.app_role === "admin" || (adminMemberships?.length ?? 0) > 0);

  if (!isAdmin) {
    return NextResponse.json({ ok: false, error: "No tenés permisos de administrador." }, { status: 403 });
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

  if (decision === "approved" && (!targetFlavorId || !isValidFlavorId(targetFlavorId))) {
    return NextResponse.json(
      { ok: false, error: "Elegí un espacio (flavor) válido para aprobar." },
      { status: 400 },
    );
  }

  const { data: targetProfile } = await admin
    .from("profiles")
    .select("id, email, display_name, approval_status")
    .eq("id", userId)
    .maybeSingle();

  if (!targetProfile || targetProfile.approval_status !== "pending") {
    return NextResponse.json(
      { ok: false, error: "La solicitud ya no está pendiente." },
      { status: 409 },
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
      p_target_flavor: decision === "approved" ? targetFlavorId : null,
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
      flavorId: decision === "approved" ? targetFlavorId : null,
      decision,
      origin: request.nextUrl.origin,
    }).catch(() => undefined);
  }

  return NextResponse.json({
    ok: true,
    decision,
    targetFlavorId: decision === "approved" ? targetFlavorId : null,
  });
}
