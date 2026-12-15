import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ENV_CONFIG, isSupabaseConfigured } from "./config";

let cachedClient: SupabaseClient | null = null;

/**
 * Devuelve el cliente singleton de Supabase si las variables de entorno están configuradas.
 * Si no hay claves (modo local/demo sin Supabase), devuelve null.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!cachedClient) {
    cachedClient = createBrowserClient(
      ENV_CONFIG.supabaseUrl,
      ENV_CONFIG.supabaseAnonKey
    );
  }
  return cachedClient;
}
