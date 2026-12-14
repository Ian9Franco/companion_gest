/**
 * Configuración centralizada de entorno para Supabase, Flavor y datos de demo.
 *
 * Por defecto `npm run dev` usa Supabase cuando `NEXT_PUBLIC_SUPABASE_*` está configurado.
 * Los mockups estáticos (`lib/seedData.ts`) son opt-in: `NEXT_PUBLIC_ENABLE_MOCK_DATA=true`
 * o `MOCK_DATA=true` en `.env.local` (solo sin credenciales de Supabase).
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
  /** Solo true si el dev lo pide explícitamente (ver next.config.ts para alias MOCK_DATA). */
  enableMockData: process.env.NEXT_PUBLIC_ENABLE_MOCK_DATA === "true",
  activeFlavor: process.env.NEXT_PUBLIC_APP_FLAVOR ?? "palo-alto",
  spotifyClientId: (process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_ID ?? "").trim(),
} as const;

export function isSupabaseConfigured(): boolean {
  return Boolean(ENV_CONFIG.supabaseUrl && ENV_CONFIG.supabaseAnonKey);
}

/** Datos estáticos de demo: solo sin Supabase y con flag explícito de mock. */
export function shouldUseMockData(): boolean {
  return ENV_CONFIG.enableMockData && !isSupabaseConfigured();
}
