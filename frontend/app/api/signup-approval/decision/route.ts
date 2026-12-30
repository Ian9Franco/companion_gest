import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendApplicantDecisionEmail } from "@/lib/signupApproval/email";
import {
  validateSignupDecisionInput,
  type SignupTokenRow,
} from "@/lib/signupApproval/validation";

/**
 * GET nunca aprueba ni rechaza: redirige a la pantalla de confirmación `/signup-approval/confirm`
 * para evitar que escáneres automáticos de enlaces (ej. Gmail/Outlook) ejecuten la decisión.
 */
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token")?.trim() ?? "";
  const action = request.nextUrl.searchParams.get("action")?.trim() ?? "";
  const flavor = request.nextUrl.searchParams.get("flavor")?.trim() ?? "";

  const confirmUrl = new URL("/signup-approval/confirm", request.nextUrl.origin);
  if (token) confirmUrl.searchParams.set("token", token);
  if (action) confirmUrl.searchParams.set("action", action);
  if (flavor) confirmUrl.searchParams.set("flavor", flavor);

  return NextResponse.redirect(confirmUrl, { status: 303 });
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as {
    token?: string;
    action?: string;
    flavor?: string;
  };

  const token = String(body.token ?? "").trim();
  const action = String(body.action ?? "").trim();
  const flavor = typeof body.flavor === "string" ? body.flavor.trim() : null;

  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: "Falta configurar el acceso del servidor a Supabase." },
      { status: 503 },
    );
  }

  const { data: tokenRow } = token
    ? await admin
        .from("signup_approval_tokens")
        .select("token, user_id, used_at, expires_at, target_flavor_id")
        .eq("token", token)
        .maybeSingle()
    : { data: null };

  const validation = validateSignupDecisionInput({
    token,
    action,
    flavor,
    row: (tokenRow as SignupTokenRow | null) ?? null,
  });

  if (!validation.ok) {
    return NextResponse.json(
      { ok: false, code: validation.code, error: validation.message },
      { status: 400 },
    );
  }

  const { data, error } = await admin.rpc("apply_signup_approval_decision", {
    p_token: token,
    p_decision: validation.decision,
    p_target_flavor: validation.targetFlavorId,
  });

  if (error || !data?.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: "No se pudo aplicar la decisión. Verificá que el enlace siga vigente.",
      },
      { status: 400 },
    );
  }

  const userId = String(data.user_id || "");
  const isFlavorAccess = data.request_type === "flavor_access";
  const resolvedFlavorId =
    validation.decision === "approved"
      ? String(data.target_flavor_id || validation.targetFlavorId || "")
      : null;

  const { data: profile } = await admin
    .from("profiles")
    .select("email, display_name")
    .eq("id", userId)
    .maybeSingle();

  if (profile?.email) {
    await sendApplicantDecisionEmail({
      email: String(profile.email),
      name: String(profile.display_name || "Usuario"),
      flavorId: resolvedFlavorId,
      decision: validation.decision,
      origin: request.nextUrl.origin,
    });
  }

  return NextResponse.json({
    ok: true,
    decision: validation.decision,
    requestType: isFlavorAccess ? "flavor_access" : "signup",
    flavorId: resolvedFlavorId,
    message:
      validation.decision === "approved"
        ? isFlavorAccess
          ? "Se habilitó el acceso de esta cuenta al espacio solicitado."
          : "La solicitud fue aprobada y se envió el email al usuario."
        : "La solicitud quedó marcada como rechazada.",
  });
}
