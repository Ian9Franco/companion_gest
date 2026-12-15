import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { ENV_CONFIG, isSupabaseConfigured } from "@/lib/supabase/config";

export async function createSupabaseServerClient() {
  if (!isSupabaseConfigured()) return null;
  const cookieStore = await cookies();
  return createServerClient(ENV_CONFIG.supabaseUrl, ENV_CONFIG.supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Ignorado en Server Components estáticos
        }
      },
    },
  });
}