import { Resend } from "resend";
import { FLAVORS, listConfiguredFlavors } from "@/lib/flavors";
import {
  adminSignupEmailHtml,
  escapeHtml,
  type AdminFlavorButton,
} from "@/lib/signupApproval/html";
import {
  getPublicAppOrigin,
  getResendFromAddress,
  getSignupApprovalAdminEmail,
} from "@/lib/signupApproval/config";

function flavorLabel(flavorId: string): string {
  return FLAVORS[flavorId]?.agencyName ?? flavorId;
}

function getResend(): Resend | null {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) return null;
  return new Resend(key);
}

export async function sendAdminSignupNotification(input: {
  name: string;
  email: string;
  token: string;
  /** Si viene definido (ej. solicitud cross-flavor), solo ofrece ese flavor. */
  flavorId?: string | null;
  createdAt?: string;
  origin?: string;
  existingFlavorIds?: string[];
}): Promise<{ ok: boolean; reason?: string }> {
  const resend = getResend();
  if (!resend) {
    console.warn("[signupApproval] RESEND_API_KEY no configurada");
    return { ok: false, reason: "RESEND_API_KEY missing" };
  }

  const origin = getPublicAppOrigin(input.origin);
  const targetFlavors = input.flavorId
    ? listConfiguredFlavors().filter((f) => f.id === input.flavorId)
    : listConfiguredFlavors();

  const approveButtons: AdminFlavorButton[] = targetFlavors.map((fl) => ({
    flavorId: fl.id,
    label: `Aprobar en ${fl.agencyName}`,
    url: `${origin}/signup-approval/confirm?token=${encodeURIComponent(input.token)}&action=approve&flavor=${encodeURIComponent(fl.id)}`,
  }));
  const rejectUrl = `${origin}/signup-approval/confirm?token=${encodeURIComponent(input.token)}&action=reject`;

  const requestedAt =
    input.createdAt != null
      ? new Intl.DateTimeFormat("es-AR", {
          dateStyle: "medium",
          timeStyle: "short",
        }).format(new Date(input.createdAt))
      : new Intl.DateTimeFormat("es-AR", {
          dateStyle: "medium",
          timeStyle: "short",
        }).format(new Date());

  const existingFlavorsLabel =
    input.existingFlavorIds && input.existingFlavorIds.length > 0
      ? input.existingFlavorIds.map(flavorLabel).join(", ")
      : undefined;

  const subject = input.flavorId
    ? `[Companion] Solicitud de acceso a ${flavorLabel(input.flavorId)} — ${input.name}`
    : `[Companion] Nueva solicitud de acceso — ${input.name}`;

  try {
    const { error } = await resend.emails.send({
      from: getResendFromAddress(),
      to: [getSignupApprovalAdminEmail()],
      subject,
      html: adminSignupEmailHtml({
        name: input.name,
        email: input.email,
        requestedAt,
        approveButtons,
        rejectUrl,
        existingFlavorsLabel,
      }),
    });
    if (error) {
      console.warn("[signupApproval] Resend error", error);
      return { ok: false, reason: error.message };
    }
    return { ok: true };
  } catch (err) {
    console.warn("[signupApproval] Resend exception", err);
    return { ok: false, reason: err instanceof Error ? err.message : "send_failed" };
  }
}

export async function sendApplicantDecisionEmail(input: {
  email: string;
  name: string;
  flavorId?: string | null;
  decision: "approved" | "rejected";
  origin?: string;
}): Promise<void> {
  const resend = getResend();
  if (!resend || !input.email) return;

  const isApproved = input.decision === "approved";
  const appUrl = getPublicAppOrigin(input.origin);
  const agency = isApproved && input.flavorId ? flavorLabel(input.flavorId) : null;

  // Al aprobar: muestra SOLO el nombre de su flavor asignado + link a la app.
  // Al rechazar: mail completamente genérico sin nombres de flavors.
  const subject = isApproved
    ? "[Companion] Tu acceso fue aprobado"
    : "[Companion] Actualización de tu solicitud de acceso";

  const body = isApproved
    ? `<p>Hola ${escapeHtml(input.name)},</p>
       <p>Tu acceso fue aprobado.${agency ? ` Ya podés ingresar a <strong>${escapeHtml(agency)}</strong> en Companion.` : " Ya podés iniciar sesión en Companion."}</p>
       <p style="margin-top:1.25rem"><a href="${escapeHtml(appUrl)}" style="display:inline-block;background:#141413;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">Ingresar a Companion</a></p>`
    : `<p>Hola ${escapeHtml(input.name)},</p>
       <p>En este momento no pudimos habilitar tu solicitud de acceso. Si creés que es un error, contactá al administrador.</p>`;

  try {
    const { error } = await resend.emails.send({
      from: getResendFromAddress(),
      to: [input.email],
      subject,
      html: body,
    });
    if (error) console.warn("[signupApproval] applicant email", error.message);
  } catch (err) {
    console.warn("[signupApproval] applicant email exception", err);
  }
}
