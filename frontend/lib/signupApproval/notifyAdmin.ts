import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendAdminSignupNotification } from "@/lib/signupApproval/email";

export async function notifyAdminForPendingUser(
  userId: string,
  origin?: string
): Promise<{ ok: boolean; reason?: string }> {
  const admin = getSupabaseAdminClient();
  if (!admin) return { ok: false, reason: "service_role_missing" };

  const { data: profile } = await admin
    .from("profiles")
    .select("id, email, display_name, flavor_id, approval_status, created_at")
    .eq("id", userId)
    .maybeSingle();

  if (!profile || profile.approval_status !== "pending") {
    return { ok: false, reason: "not_pending" };
  }

  const { data: tokenRow } = await admin
    .from("signup_approval_tokens")
    .select("token")
    .eq("user_id", userId)
    .is("used_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  let token = tokenRow?.token as string | undefined;
  if (!token) {
    const { data: inserted } = await admin
      .from("signup_approval_tokens")
      .insert({ user_id: userId })
      .select("token")
      .single();
    token = inserted?.token as string | undefined;
  }
  if (!token) return { ok: false, reason: "no_token" };

  return sendAdminSignupNotification({
    name: String(profile.display_name || "Usuario"),
    email: String(profile.email || ""),
    flavorId: String(profile.flavor_id || ""),
    token,
    createdAt: profile.created_at,
    origin,
  });
}