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
    return "Solicitud enviada, esperá aprobación del administrador.";
  }
  if (status === "rejected") {
    return "Tu solicitud fue rechazada. Contactá al administrador.";
  }
  return null;
}

/** Fallback when DB webhook / pg_net is not configured yet. */
export async function requestSignupApprovalNotify(
  supabase: SupabaseClient,
  userId: string
): Promise<void> {
  try {
    await supabase.functions.invoke("signup-approval", {
      body: { kind: "client_notify", user_id: userId },
    });
  } catch (err) {
    console.warn("[signupApproval] notify fallback", err);
  }
}