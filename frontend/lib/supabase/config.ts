/**
 * Configuración centralizada de entorno para Supabase, Flavor y Mockups.
 * Permite desplegar en Vercel con datos reales (NEXT_PUBLIC_ENABLE_MOCK_DATA=false)
 * o levantar en modo demo con mockups (NEXT_PUBLIC_ENABLE_MOCK_DATA=true).
 */

function normalizeSupabaseUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  try {
    return new URL(trimmed).origin;
  } catch {
    return trimmed;
  }
}

export const ENV_CONFIG = {
  supabaseUrl: normalizeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""),
  supabaseAnonKey: (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim(),
  enableMockData: process.env.NEXT_PUBLIC_ENABLE_MOCK_DATA !== "false",
  activeFlavor: process.env.NEXT_PUBLIC_APP_FLAVOR ?? "palo-alto",
  spotifyClientId: (process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_ID ?? "").trim(),
} as const;

export function isSupabaseConfigured(): boolean {
  return Boolean(ENV_CONFIG.supabaseUrl && ENV_CONFIG.supabaseAnonKey);
}
