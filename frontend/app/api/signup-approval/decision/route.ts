import { NextRequest } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendApplicantDecisionEmail } from "@/lib/signupApproval/email";
import { signupApprovalHtmlPage } from "@/lib/signupApproval/html";

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token")?.trim();
  const action = request.nextUrl.searchParams.get("action")?.trim();

  if (!token || (action !== "approve" && action !== "reject")) {
    return signupApprovalHtmlPage(
      "Enlace inválido",
      "<p>El enlace de aprobación no es válido.</p>",
      400
    );
  }

  const admin = getSupabaseAdminClient();
  if (!admin) {
    return signupApprovalHtmlPage(
      "Error del servidor",
      "<p>Falta configurar el acceso del servidor a Supabase.</p>",
      503
    );
  }

  const decision = action === "approve" ? "approved" : "rejected";
  const { data, error } = await admin.rpc("apply_signup_approval_decision", {
    p_token: token,
    p_decision: decision,
  });

  if (error || !data?.ok) {
    return signupApprovalHtmlPage(
      "No se pudo procesar",
      "<p>El enlace expiró o ya fue utilizado. Pedile al usuario que vuelva a registrarse o contactá soporte.</p>",
      400
    );
  }

  const userId = String(data.user_id || "");
  const isFlavorAccess = data.request_type === "flavor_access";
  const { data: profile } = await admin
    .from("profiles")
    .select("email, display_name, flavor_id")
    .eq("id", userId)
    .maybeSingle();

  const resolvedFlavorId = String(data.target_flavor_id || profile?.flavor_id || "");

  if (profile?.email) {
    await sendApplicantDecisionEmail({
      email: String(profile.email),
      name: String(profile.display_name || "Usuario"),
      flavorId: resolvedFlavorId,
      decision: decision === "approved" ? "approved" : "rejected",
    });
  }

  if (decision === "approved") {
    return signupApprovalHtmlPage(
      isFlavorAccess ? "Acceso a agencia aprobado" : "Cuenta aceptada",
      isFlavorAccess
        ? "<p>Se habilitó el acceso de esta cuenta a la agencia solicitada. Ya puede ingresar desde el selector de flavor.</p>"
        : "<p>La solicitud fue aprobada. La persona ya puede iniciar sesión en la app.</p>"
    );
  }

  return signupApprovalHtmlPage(
    "Solicitud rechazada",
    isFlavorAccess
      ? "<p>La solicitud de acceso a esta agencia fue rechazada. La cuenta conserva su acceso previo en sus otras agencias.</p>"
      : "<p>La solicitud quedó marcada como rechazada. No podrá ingresar al espacio de trabajo.</p>"
  );
}