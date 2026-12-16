import { DriveError } from "@/lib/drive/server";

/** Propaga el mensaje real de PostgREST/Supabase (sin el texto genérico de Drive). */
export function assertSupabaseRow<T>(
  { data, error }: { data: T; error: { message?: string; code?: string } | null },
  fallback = "No se pudo consultar Supabase.",
): T {
  if (error) {
    const message = error.message?.trim() || fallback;
    const status = error.code === "PGRST116" ? 404 : 503;
    throw new DriveError(message, status);
  }
  return data;
}