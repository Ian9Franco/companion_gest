import type { ContentType } from "@/lib/types";
import { CONTENT_TYPES } from "@/lib/types";

/** Valores permitidos en `tasks.content_type` (Postgres check). */
export const DB_CONTENT_TYPES: readonly string[] = [
  ...CONTENT_TYPES,
  "Mailing",
  "Album",
] as const;

const DB_SET = new Set(DB_CONTENT_TYPES);

const TO_DB: Record<string, string> = {
  Emailing: "Mailing",
  Album: "Álbum",
};

/** Normaliza el tipo de contenido antes de guardar en Supabase. */
export function normalizeContentTypeForDb(
  value: string | undefined | null,
): ContentType | (typeof DB_CONTENT_TYPES)[number] {
  const raw = (value ?? "").trim() || "Diseño";
  const mapped = TO_DB[raw] ?? raw;
  if (DB_SET.has(mapped)) return mapped as ContentType;
  return "Otro";
}