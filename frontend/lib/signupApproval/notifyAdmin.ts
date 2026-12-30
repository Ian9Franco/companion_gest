import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendAdminSignupNotification } from "@/lib/signupApproval/email";
import { buildTokenExpiryIso } from "@/lib/signupApproval/validation";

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
      .insert({ user_id: userId, expires_at: buildTokenExpiryIso() })
      .select("token")
      .single();
    token = inserted?.token as string | undefined;
  }
  if (!token) return { ok: false, reason: "no_token" };

  return sendAdminSignupNotification({
    name: String(profile.display_name || "Usuario"),
    email: String(profile.email || ""),
    flavorId: profile.flavor_id ? String(profile.flavor_id) : null,
    token,
    createdAt: profile.created_at,
    origin,
  });
}

/**
 * Envía el correo de aprobación al admin cuando una cuenta ya aprobada
 * solicita acceso a otro flavor/agencia.
 */
export async function notifyAdminForFlavorAccess(
  userId: string,
  targetFlavorId: string,
  origin?: string
): Promise<{ ok: boolean; reason?: string }> {
  const admin = getSupabaseAdminClient();
  if (!admin) return { ok: false, reason: "service_role_missing" };

  const cleanFlavor = targetFlavorId.trim();
  if (!cleanFlavor) return { ok: false, reason: "invalid_flavor" };

  const { data: profile } = await admin
    .from("profiles")
    .select("id, email, display_name, flavor_id, approval_status")
    .eq("id", userId)
    .maybeSingle();

  if (!profile || profile.approval_status !== "approved") {
    return { ok: false, reason: "account_not_approved" };
  }

  const { data: reqRow } = await admin
    .from("flavor_access_requests")
    .select("id, created_at")
    .eq("user_id", userId)
    .eq("target_flavor_id", cleanFlavor)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!reqRow) {
    return { ok: false, reason: "no_pending_request" };
  }

  const { data: tokenRow } = await admin
    .from("signup_approval_tokens")
    .select("token")
    .eq("user_id", userId)
    .eq("target_flavor_id", cleanFlavor)
    .is("used_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  let token = tokenRow?.token as string | undefined;
  if (!token) {
    const { data: inserted } = await admin
      .from("signup_approval_tokens")
      .insert({
        user_id: userId,
        target_flavor_id: cleanFlavor,
        expires_at: buildTokenExpiryIso(),
      })
      .select("token")
      .single();
    token = inserted?.token as string | undefined;
  }
  if (!token) return { ok: false, reason: "no_token" };

  const { data: currentFlavors } = await admin
    .from("user_flavors")
    .select("flavor_id")
    .eq("user_id", userId);

  const existingFlavorIds = (currentFlavors ?? [])
    .map((r) => String(r.flavor_id))
    .filter(Boolean);

  return sendAdminSignupNotification({
    name: String(profile.display_name || "Usuario"),
    email: String(profile.email || ""),
    flavorId: cleanFlavor,
    token,
    createdAt: reqRow.created_at,
    origin,
    existingFlavorIds:
      existingFlavorIds.length > 0
        ? existingFlavorIds
        : profile.flavor_id
          ? [String(profile.flavor_id)]
          : undefined,
  });
}