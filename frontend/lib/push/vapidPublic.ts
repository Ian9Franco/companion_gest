import type { SupabaseClient } from "@supabase/supabase-js";

/** Fallback when env and RPC are unavailable (matches Vault `vapid_public_key`). */
export const VAPID_PUBLIC_KEY_FALLBACK =
  "BDrlbnSf1x46enOLqnDJ1jFqGlF2-us2-L5Fz2RDCWy4KjcsJGBb2fT223y5tQ-R6vFoQBYxNWFS3nYH2DLkXfM";

let cachedVapid: string | null = null;

/** Public VAPID key only — never loads the private key. */
export async function resolveVapidPublicKey(
  supabase?: SupabaseClient | null
): Promise<string> {
  if (typeof process !== "undefined") {
    const fromEnv = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
    if (fromEnv) return fromEnv;
  }
  if (cachedVapid) return cachedVapid;
  if (supabase) {
    const { data, error } = await supabase.rpc("push_public_config");
    if (!error && data && typeof data === "object") {
      const key = (data as { vapid_public?: string }).vapid_public?.trim();
      if (key) {
        cachedVapid = key;
        return key;
      }
    }
  }
  return VAPID_PUBLIC_KEY_FALLBACK;
}