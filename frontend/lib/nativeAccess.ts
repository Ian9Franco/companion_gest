import type { NextRequest } from "next/server";
import { getSupabaseClient } from "@/lib/supabase/client";

export async function canAccessNativeTools(request: NextRequest): Promise<boolean> {
  if (process.env.NODE_ENV !== "development" || process.env.COMPANION_NATIVE_TOOLS !== "true") return false;
  const host = request.headers.get("host") ?? "";
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(?::[0-9]+)?$/i.test(host)) return false;
  if (request.headers.get("sec-fetch-site") !== "same-origin") return false;
  if (request.method !== "GET" && request.headers.get("origin") !== `http://${host}`) return false;
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  const supabase = getSupabaseClient();
  if (!supabase || !token) return false;
  const { data, error } = await supabase.auth.getUser(token);
  return Boolean(!error && data.user);
}
