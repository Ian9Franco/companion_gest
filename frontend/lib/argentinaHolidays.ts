export type ArgentineHolidayKind = "inamovible" | "trasladable" | "puente";

export interface ArgentineHoliday {
  date: string;
  name: string;
  kind: ArgentineHolidayKind;
}

type HolidayEntry = Omit<ArgentineHoliday, "date">;

/** Normaliza a `YYYY-MM-DD` en calendario local. */
export function toIsoDateLocal(input: Date | string): string | null {
  if (typeof input === "string") {
    const m = input.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    return `${m[1]}-${m[2]}-${m[3]}`;
  }
  if (!(input instanceof Date) || Number.isNaN(input.getTime())) return null;
  const y = input.getFullYear();
  const mo = String(input.getMonth() + 1).padStart(2, "0");
  const d = String(input.getDate()).padStart(2, "0");
  return `${y}-${mo}-${d}`;
}

function isoFromParts(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function addDaysToIso(iso: string, delta: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + delta);
  return isoFromParts(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
}

/** Domingo de Pascua (calendario gregoriano). */
export function easterSundayYear(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return isoFromParts(year, month, day);
}

function buildEasterLinked(year: number): ArgentineHoliday[] {
  const easter = easterSundayYear(year);
  return [
    {
      date: addDaysToIso(easter, -48),
      name: "Carnaval",
      kind: "inamovible",
    },
    {
      date: addDaysToIso(easter, -47),
      name: "Carnaval",
      kind: "inamovible",
    },
    {
      date: addDaysToIso(easter, -2),
      name: "Viernes Santo",
      kind: "inamovible",
    },
  ];
}

const FIXED_INAMOVIBLE: { month: number; day: number; name: string }[] = [
  { month: 1, day: 1, name: "Año Nuevo" },
  {
    month: 3,
    day: 24,
    name: "Día Nacional de la Memoria por la Verdad y la Justicia",
  },
  {
    month: 4,
    day: 2,
    name: "Día del Veterano y de los Caídos en la Guerra de Malvinas",
  },
  { month: 5, day: 1, name: "Día del Trabajador" },
  { month: 5, day: 25, name: "Día de la Revolución de Mayo" },
  {
    month: 6,
    day: 20,
    name: "Paso a la Inmortalidad del Gral. Manuel Belgrano",
  },
  { month: 7, day: 9, name: "Día de la Independencia" },
  { month: 12, day: 8, name: "Inmaculada Concepción de María" },
  { month: 12, day: 25, name: "Navidad" },
];

const FALLBACK_TRASLADABLE: { month: number; day: number; name: string }[] = [
  {
    month: 6,
    day: 17,
    name: "Paso a la Inmortalidad del Gral. Don Martín Miguel de Güemes",
  },
  {
    month: 8,
    day: 17,
    name: "Paso a la Inmortalidad del Gral. José de San Martín",
  },
  { month: 10, day: 12, name: "Día del Respeto a la Diversidad Cultural" },
  { month: 11, day: 20, name: "Día de la Soberanía Nacional" },
];

const CURATED_2026: HolidayEntry[] = [
  { name: "Año Nuevo", kind: "inamovible" },
  { name: "Carnaval", kind: "inamovible" },
  { name: "Carnaval", kind: "inamovible" },
  {
    name: "Día no laborable con fines turísticos",
    kind: "puente",
  },
  {
    name: "Día Nacional de la Memoria por la Verdad y la Justicia",
    kind: "inamovible",
  },
  {
    name: "Día del Veterano y de los Caídos en la Guerra de Malvinas",
    kind: "inamovible",
  },
  { name: "Viernes Santo", kind: "inamovible" },
  { name: "Día del Trabajador", kind: "inamovible" },
  { name: "Día de la Revolución de Mayo", kind: "inamovible" },
  {
    name: "Paso a la Inmortalidad del Gral. Don Martín Miguel de Güemes",
    kind: "trasladable",
  },
  {
    name: "Paso a la Inmortalidad del Gral. Manuel Belgrano",
    kind: "inamovible",
  },
  { name: "Día de la Independencia", kind: "inamovible" },
  { name: "Día no laborable con fines turísticos", kind: "puente" },
  {
    name: "Paso a la Inmortalidad del Gral. José de San Martín",
    kind: "trasladable",
  },
  { name: "Día del Respeto a la Diversidad Cultural", kind: "trasladable" },
  { name: "Día de la Soberanía Nacional", kind: "trasladable" },
  { name: "Día no laborable con fines turísticos", kind: "puente" },
  { name: "Inmaculada Concepción de María", kind: "inamovible" },
  { name: "Navidad", kind: "inamovible" },
];

const DATES_2026 = [
  "2026-01-01",
  "2026-02-16",
  "2026-02-17",
  "2026-03-23",
  "2026-03-24",
  "2026-04-02",
  "2026-04-03",
  "2026-05-01",
  "2026-05-25",
  "2026-06-15",
  "2026-06-20",
  "2026-07-09",
  "2026-07-10",
  "2026-08-17",
  "2026-10-12",
  "2026-11-23",
  "2026-12-07",
  "2026-12-08",
  "2026-12-25",
];

const CURATED_2027: HolidayEntry[] = [
  { name: "Año Nuevo", kind: "inamovible" },
  { name: "Carnaval", kind: "inamovible" },
  { name: "Carnaval", kind: "inamovible" },
  {
    name: "Día Nacional de la Memoria por la Verdad y la Justicia",
    kind: "inamovible",
  },
  { name: "Viernes Santo", kind: "inamovible" },
  {
    name: "Día del Veterano y de los Caídos en la Guerra de Malvinas",
    kind: "inamovible",
  },
  { name: "Día del Trabajador", kind: "inamovible" },
  { name: "Día de la Revolución de Mayo", kind: "inamovible" },
  {
    name: "Paso a la Inmortalidad del Gral. Don Martín Miguel de Güemes",
    kind: "trasladable",
  },
  {
    name: "Paso a la Inmortalidad del Gral. Manuel Belgrano",
    kind: "inamovible",
  },
  { name: "Día de la Independencia", kind: "inamovible" },
  {
    name: "Paso a la Inmortalidad del Gral. José de San Martín",
    kind: "trasladable",
  },
  { name: "Día del Respeto a la Diversidad Cultural", kind: "trasladable" },
  { name: "Día de la Soberanía Nacional", kind: "trasladable" },
  { name: "Inmaculada Concepción de María", kind: "inamovible" },
  { name: "Navidad", kind: "inamovible" },
];

const DATES_2027 = [
  "2027-01-01",
  "2027-02-08",
  "2027-02-09",
  "2027-03-24",
  "2027-03-26",
  "2027-04-02",
  "2027-05-01",
  "2027-05-25",
  "2027-06-21",
  "2027-06-20",
  "2027-07-09",
  "2027-08-16",
  "2027-10-11",
  "2027-11-22",
  "2027-12-08",
  "2027-12-25",
];

function pairCurated(dates: string[], entries: HolidayEntry[]): Map<string, ArgentineHoliday> {
  const map = new Map<string, ArgentineHoliday>();
  if (dates.length !== entries.length) {
    throw new Error("argentinaHolidays: curated dates/entries length mismatch");
  }
  for (let i = 0; i < dates.length; i++) {
    const date = dates[i];
    const entry = entries[i];
    map.set(date, { date, ...entry });
  }
  return map;
}

const CURATED_BY_YEAR: Record<number, Map<string, ArgentineHoliday>> = {
  2026: pairCurated(DATES_2026, CURATED_2026),
  2027: pairCurated(DATES_2027, CURATED_2027),
};

function holidaysForFallbackYear(year: number): Map<string, ArgentineHoliday> {
  const map = new Map<string, ArgentineHoliday>();
  for (const fixed of FIXED_INAMOVIBLE) {
    const date = isoFromParts(year, fixed.month, fixed.day);
    map.set(date, { date, name: fixed.name, kind: "inamovible" });
  }
  for (const mov of FALLBACK_TRASLADABLE) {
    const date = isoFromParts(year, mov.month, mov.day);
    map.set(date, { date, name: mov.name, kind: "trasladable" });
  }
  for (const linked of buildEasterLinked(year)) {
    map.set(linked.date, linked);
  }
  return map;
}

const cache = new Map<number, Map<string, ArgentineHoliday>>();

function yearMap(year: number): Map<string, ArgentineHoliday> {
  if (cache.has(year)) return cache.get(year)!;
  const map = CURATED_BY_YEAR[year] ?? holidaysForFallbackYear(year);
  cache.set(year, map);
  return map;
}

export function getArgentineHoliday(dateIsoOrDate: Date | string): ArgentineHoliday | null {
  const iso = toIsoDateLocal(dateIsoOrDate);
  if (!iso) return null;
  const year = Number(iso.slice(0, 4));
  if (!Number.isFinite(year)) return null;
  return yearMap(year).get(iso) ?? null;
}

export function isArgentineHoliday(dateIsoOrDate: Date | string): boolean {
  return getArgentineHoliday(dateIsoOrDate) !== null;
}