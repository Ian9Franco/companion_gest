import type { ArgentinaSeason, SeasonId, SpecialSeasonEvent } from "@/lib/seasonal/types";

/**
 * Eventos especiales con prioridad sobre la estación del año.
 * Las fechas son inclusivas y se comparan en formato YYYY-MM-DD local.
 */
export const SPECIAL_SEASON_EVENTS: ReadonlyArray<{
  id: SpecialSeasonEvent;
  start: string;
  end: string;
}> = [
  { id: "doomsday-christmas", start: "2026-12-15", end: "2026-12-28" },
  { id: "new-year", start: "2026-12-29", end: "2027-01-04" },
];

/** Todas las temporadas disponibles (usadas por el selector y preferencias). */
export const ALL_SEASON_IDS: ReadonlyArray<SeasonId> = [
  "doomsday-christmas",
  "new-year",
  "summer",
  "autumn",
  "winter",
  "spring",
];

/**
 * Calcula la estación del año en Argentina (hemisferio sur) para una fecha dada.
 * - Verano:    21 dic – 20 mar
 * - Otoño:     21 mar – 20 jun
 * - Invierno:  21 jun – 20 sep
 * - Primavera: 21 sep – 20 dic
 */
export function argentinaSeasonAt(now: Date): ArgentinaSeason {
  const mmdd = (now.getMonth() + 1) * 100 + now.getDate();
  if (mmdd >= 321 && mmdd <= 620) return "autumn";
  if (mmdd >= 621 && mmdd <= 920) return "winter";
  if (mmdd >= 921 && mmdd <= 1220) return "spring";
  return "summer";
}

/**
 * Devuelve el evento especial activo en la fecha indicada, o `null` si no aplica.
 */
export function specialEventAt(now: Date): SpecialSeasonEvent | null {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const date = `${now.getFullYear()}-${month}-${day}`;
  return SPECIAL_SEASON_EVENTS.find(({ start, end }) => start <= date && date <= end)?.id ?? null;
}

/**
 * Resuelve la animación automática para la fecha actual:
 * primero verifica si hay un evento especial (ej. Navidad / Año Nuevo),
 * y si no, usa la estación correspondiente de Argentina.
 */
export function resolveActiveSeasonAt(now: Date): SeasonId {
  return specialEventAt(now) ?? argentinaSeasonAt(now);
}
