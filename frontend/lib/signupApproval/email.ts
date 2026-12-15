import { Resend } from "resend";
import { FLAVORS } from "@/lib/flavors";
import {
  adminSignupEmailHtml,
  escapeHtml,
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
  flavorId: string;
  token: string;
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
  const approveUrl = `${origin}/api/signup-approval/decision?token=${encodeURIComponent(input.token)}&action=approve`;
  const rejectUrl = `${origin}/api/signup-approval/decision?token=${encodeURIComponent(input.token)}&action=reject`;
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
  const targetAgency = flavorLabel(input.flavorId);
  const subject = existingFlavorsLabel
    ? `[Companion] Solicitud de acceso a ${targetAgency} — ${input.name}`
    : `[Companion] Nueva solicitud de acceso — ${input.name}`;

  try {
    const { error } = await resend.emails.send({
      from: getResendFromAddress(),
      to: [getSignupApprovalAdminEmail()],
      subject,
      html: adminSignupEmailHtml({
        name: input.name,
        email: input.email,
        flavorLabel: targetAgency,
        requestedAt,
        approveUrl,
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
  flavorId: string;
  decision: "approved" | "rejected";
}): Promise<void> {
  const resend = getResend();
  if (!resend || !input.email) return;

  const agency = flavorLabel(input.flavorId);
  const isApproved = input.decision === "approved";
  const subject = isApproved
    ? `[Companion] Tu acceso a ${agency} fue aprobado`
    : `[Companion] Actualización de tu solicitud — ${agency}`;

  const body = isApproved
    ? `<p>Hola ${escapeHtml(input.name)},</p>
       <p>Tu cuenta ya fue aprobada. Podés iniciar sesión en Companion Gest y empezar a trabajar en <strong>${escapeHtml(agency)}</strong>.</p>`
    : `<p>Hola ${escapeHtml(input.name)},</p>
       <p>En este momento no pudimos habilitar tu acceso a <strong>${escapeHtml(agency)}</strong>. Si creés que es un error, respondé este correo o contactá al administrador.</p>`;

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