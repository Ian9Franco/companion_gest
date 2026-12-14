import { getSupabaseClient } from "@/lib/supabase/client";

export async function fetchNativeTool(
  route: "/api/open-path" | "/api/media-control",
  init?: RequestInit
) {
  const supabase = getSupabaseClient();
  const session = await supabase?.auth.getSession();
  const token = session?.data.session?.access_token;
  if (!token) return new Response(null, { status: 401 });
  const headers = new Headers(init?.headers);
  headers.set("Authorization", `Bearer ${token}`);
  return fetch(route, { ...init, headers, cache: "no-store" });
}
