const MS_PER_DAY = 86_400_000;

/** Meta sometimes returns offsets without a colon (`-0300`); normalize for parsers that need it. */
export function parseMetaCreatedTime(createdTime: string): Date | null {
  const trimmed = createdTime.trim();
  if (!trimmed) return null;

  let candidate = trimmed;
  const offsetNoColon = /([+-])(\d{2})(\d{2})$/;
  if (offsetNoColon.test(candidate) && !/[+-]\d{2}:\d{2}$/.test(candidate)) {
    candidate = candidate.replace(offsetNoColon, "$1$2:$3");
  }

  const parsed = new Date(candidate);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

/**
 * True when Meta's `created_time` falls within the last `days` calendar days (inclusive),
 * using only Meta's timestamp — never DB sync or row metadata.
 */
export function isNewMetaEntity(
  createdTime?: string | null,
  days = 7,
  now = new Date(),
): boolean {
  if (createdTime == null || createdTime === "") return false;

  const parsed = parseMetaCreatedTime(createdTime);
  if (!parsed) return false;

  const parsedMs = parsed.getTime();
  const nowMs = now.getTime();
  if (parsedMs > nowMs) return false;

  const windowStartMs = nowMs - days * MS_PER_DAY;
  return parsedMs >= windowStartMs && parsedMs <= nowMs;
}