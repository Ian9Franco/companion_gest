import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { ENV_CONFIG, isSupabaseConfigured } from "./config";

let cachedClient: SupabaseClient | null = null;

/**
 * Devuelve el cliente singleton de Supabase si las variables de entorno están configuradas.
 * Si no hay claves (modo local/demo sin Supabase), devuelve null.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!cachedClient) {
    cachedClient = createClient(ENV_CONFIG.supabaseUrl, ENV_CONFIG.supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        ...(typeof window !== "undefined" ? { storage: window.localStorage } : {}),
      },
    });
  }
  return cachedClient;
}
