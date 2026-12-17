const MONTH_SHORT_ES = [
  "ene", "feb", "mar", "abr", "may", "jun",
  "jul", "ago", "sep", "oct", "nov", "dic",
];

export function formatMetaTeamLastSyncLabel(iso: string | null | undefined, now = new Date()): string {
  if (!iso) return "Sin sync reciente";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Sin sync reciente";

  const diffMs = now.getTime() - d.getTime();
  const diffMin = Math.max(0, Math.floor(diffMs / 60_000));
  const clock = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

  if (diffMin < 1) return `Último sync: hace un momento (${clock})`;
  if (diffMin < 60) return `Último sync: hace ${diffMin} min (${clock})`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `Último sync: hace ${diffHr} h (${clock})`;
  const day = d.getDate();
  const mon = MONTH_SHORT_ES[d.getMonth()] ?? "";
  return `Último sync: ${day} ${mon} ${clock}`;
}