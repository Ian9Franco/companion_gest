/** PostgREST / Postgres errors when a migration was not applied yet. */
export function isSupabaseSchemaCacheMiss(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const message = String((error as { message?: string }).message ?? "");
  const code = String((error as { code?: string }).code ?? "");
  return (
    /schema cache/i.test(message) ||
    code === "PGRST202" ||
    code === "PGRST205" ||
    /relation .* does not exist/i.test(message)
  );
}