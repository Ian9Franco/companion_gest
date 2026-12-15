import type { SupabaseClient } from "@supabase/supabase-js";

export type ProfileApprovalStatus = "pending" | "approved" | "rejected";

export async function fetchOwnApprovalStatus(
  supabase: SupabaseClient,
  userId: string
): Promise<ProfileApprovalStatus | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("approval_status")
    .eq("id", userId)
    .maybeSingle();
  if (error) {
    console.warn("[signupApproval]", error.message);
    return null;
  }
  const raw = data?.approval_status;
  if (raw === "pending" || raw === "approved" || raw === "rejected") return raw;
  return null;
}

export function approvalBlockMessage(status: ProfileApprovalStatus | null): string | null {
  if (status === "pending") {
    return "Tu cuenta está pendiente de aprobación. Te avisaremos por email cuando esté lista.";
  }
  if (status === "rejected") {
    return "Tu solicitud fue rechazada. Contactá al administrador de la agencia.";
  }
  return null;
}

export function approvalGateFromStatus(
  status: ProfileApprovalStatus | null
): "pending" | "rejected" | null {
  if (status === "pending") return "pending";
  if (status === "rejected") return "rejected";
  return null;
}

/** Fallback when el webhook de pg_net aún no está configurado en Supabase. */
export async function requestSignupApprovalNotify(
  supabase: SupabaseClient,
  userId: string
): Promise<void> {
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const token = session?.access_token;
    if (!token) return;

    const res = await fetch("/api/signup-approval/notify", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ kind: "client_notify", user_id: userId }),
    });
    if (!res.ok) {
      console.warn("[signupApproval] notify fallback", await res.text());
    }
  } catch (err) {
    console.warn("[signupApproval] notify fallback", err);
  }
}

/** Notifica al administrador por email cuando una cuenta existente solicita acceso a otro flavor. */
export async function requestFlavorAccessNotify(
  supabase: SupabaseClient,
  targetFlavorId: string
): Promise<boolean> {
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const token = session?.access_token;
    if (!token) return false;

    const res = await fetch("/api/signup-approval/notify", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        kind: "flavor_access_request",
        target_flavor_id: targetFlavorId,
      }),
    });
    if (!res.ok) {
      console.warn("[signupApproval] flavor access notify", await res.text());
      return false;
    }
    return true;
  } catch (err) {
    console.warn("[signupApproval] flavor access notify", err);
    return false;
  }
}