import { getSupabaseClient } from "@/lib/supabase/client";

const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

export function isLocalNativeHost(): boolean {
  if (typeof window === "undefined") return false;
  return LOCAL_HOSTNAMES.has(window.location.hostname);
}

export async function fetchNativeTool(
  route: "/api/open-path" | "/api/media-control",
  init?: RequestInit
) {
  if (!isLocalNativeHost()) {
    return new Response(null, { status: 403 });
  }
  const supabase = getSupabaseClient();
  const session = await supabase?.auth.getSession();
  const token = session?.data.session?.access_token;
  if (!token) return new Response(null, { status: 401 });
  const headers = new Headers(init?.headers);
  headers.set("Authorization", `Bearer ${token}`);
  return fetch(route, { ...init, headers, cache: "no-store" });
}
