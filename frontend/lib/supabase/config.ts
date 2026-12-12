/**
 * Configuración centralizada de entorno para Supabase, Flavor y Mockups.
 * Permite desplegar en Vercel con datos reales (NEXT_PUBLIC_ENABLE_MOCK_DATA=false)
 * o levantar en modo demo con mockups (NEXT_PUBLIC_ENABLE_MOCK_DATA=true).
 */

export const ENV_CONFIG = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  enableMockData: process.env.NEXT_PUBLIC_ENABLE_MOCK_DATA !== "false",
  activeFlavor: process.env.NEXT_PUBLIC_APP_FLAVOR ?? "palo-alto",
} as const;

export function isSupabaseConfigured(): boolean {
  return Boolean(ENV_CONFIG.supabaseUrl && ENV_CONFIG.supabaseAnonKey);
}
