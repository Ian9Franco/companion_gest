import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeUsernameInput } from "@/lib/auth/username";

/**
 * Resuelve identificador de login a email. Solo para uso server-side con service role.
 * No exponer el resultado al cliente cuando falle la autenticación.
 */
export async function resolveLoginEmail(
  admin: SupabaseClient,
  identifier: string
): Promise<string | null> {
  const trimmed = identifier.trim();
  if (!trimmed) return null;
  if (trimmed.includes("@")) {
    return trimmed;
  }
  const username = normalizeUsernameInput(trimmed);
  const { data, error } = await admin
    .from("profiles")
    .select("email")
    .eq("username", username)
    .maybeSingle();
  if (error || !data?.email) return null;
  return String(data.email);
}