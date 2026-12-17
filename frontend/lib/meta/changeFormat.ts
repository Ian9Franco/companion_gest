import type { MetaFieldDiff } from "@/lib/meta/syncChanges";

export type MetaStructureChangeRow = {
  id: string;
  client_id: string;
  flavor_id: string;
  sync_date: string;
  /** Meta Graph event_time when known; falls back to synced_at for legacy rows. */
  occurred_at?: string | null;
  synced_at: string;
  change_kind: "added" | "deactivated" | "changed";
  entity_level: "campaign" | "adset" | "ad";
  external_id: string;
  entity_name: string;
  changed_fields: string[] | null;
  field_diffs: MetaFieldDiff[] | null;
  actor_name: string | null;
  ad_account_id?: string | null;
};

export const CHANGE_KIND_META: Record<
  MetaStructureChangeRow["change_kind"],
  { label: string; badgeClass: string }
> = {
  added: {
    label: "Nuevo",
    badgeClass: "bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]",
  },
  changed: {
    label: "Modificado",
    badgeClass: "bg-[#DBEAFE] text-[#1D4ED8] border-[#BFDBFE]",
  },
  deactivated: {
    label: "Desactivado",
    badgeClass: "bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]",
  },
};

export const ENTITY_LEVEL_LABEL: Record<MetaStructureChangeRow["entity_level"], string> = {
  campaign: "Campaña",
  adset: "Conjunto",
  ad: "Anuncio",
};

const FIELD_LABEL: Record<string, string> = {
  status: "Estado",
  dailyBudget: "Presupuesto diario",
  objective: "Objetivo",
  name: "Nombre",
};

const STATUS_VALUE_LABEL: Record<string, string> = {
  activo: "Activo",
  activa: "Activa",
  pausado: "Pausado",
  pausada: "Pausada",
  borrador: "En revisión",
};

export function formatDossierStatusValue(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const key = value.trim().toLowerCase();
  return STATUS_VALUE_LABEL[key] ?? value;
}

function isMetaActor(actor: string | null | undefined): boolean {
  if (!actor) return false;
  const n = actor.trim().toLowerCase();
  return n === "meta" || n.includes("facebook") || n.includes("automated");
}

export function timelineEntityKey(row: MetaStructureChangeRow): string {
  const id = row.external_id?.trim();
  if (id) return `id:${id}`;
  return `name:${row.entity_level}:${row.entity_name}`;
}

export type TimelineEntityThread = {
  key: string;
  entity_level: MetaStructureChangeRow["entity_level"];
  external_id: string;
  entity_name: string;
  events: MetaStructureChangeRow[];
};

/** Group same-day rows by entity; events oldest → newest within each thread. */
export function groupRowsIntoEntityThreads(rows: MetaStructureChangeRow[]): TimelineEntityThread[] {
  const map = new Map<string, MetaStructureChangeRow[]>();
  for (const row of rows) {
    const key = timelineEntityKey(row);
    const list = map.get(key) ?? [];
    list.push(row);
    map.set(key, list);
  }

  const threads: TimelineEntityThread[] = [];
  for (const [key, events] of map) {
    const sorted = [...events].sort(
      (a, b) => new Date(a.synced_at).getTime() - new Date(b.synced_at).getTime(),
    );
    const head = sorted[0];
    threads.push({
      key,
      entity_level: head.entity_level,
      external_id: head.external_id,
      entity_name: head.entity_name,
      events: sorted,
    });
  }

  threads.sort((a, b) => {
    const ta = Math.max(...a.events.map((e) => new Date(e.synced_at).getTime()));
    const tb = Math.max(...b.events.map((e) => new Date(e.synced_at).getTime()));
    return tb - ta;
  });

  return threads;
}

export function getArtDateString(offsetDays = 0): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Argentina/Buenos_Aires",
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

export function formatSyncDateLabel(syncDate: string): string {
  const today = getArtDateString(0);
  const yesterday = getArtDateString(-1);
  if (syncDate === today) return "Hoy";
  if (syncDate === yesterday) return "Ayer";

  const parsed = new Date(`${syncDate}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return syncDate;
  return parsed.toLocaleDateString("es-AR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatExactDateHeader(syncDate: string): string {
  const parsed = new Date(`${syncDate}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return syncDate;
  const formatted = parsed.toLocaleDateString("es-AR", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const today = getArtDateString(0);
  const yesterday = getArtDateString(-1);
  if (syncDate === today) return `Hoy · ${formatted}`;
  if (syncDate === yesterday) return `Día anterior · ${formatted}`;
  return formatted;
}

export function formatAntiquityLabel(syncDate: string): string | null {
  const today = getArtDateString(0);
  const t = new Date(`${today}T12:00:00Z`).getTime();
  const d = new Date(`${syncDate}T12:00:00Z`).getTime();
  if (Number.isNaN(t) || Number.isNaN(d)) return null;
  const diffDays = Math.round((t - d) / (24 * 60 * 60 * 1000));
  if (diffDays <= 0) return "Hoy";
  if (diffDays === 1) return "Hace 1 día";
  return `Hace ${diffDays} días`;
}

export function formatArtTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  try {
    return d.toLocaleTimeString("es-AR", {
      timeZone: "America/Argentina/Buenos_Aires",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  } catch {
    return "";
  }
}

function formatSingleFieldDiff(
  d: MetaFieldDiff,
  row: MetaStructureChangeRow,
): string {
  const label = FIELD_LABEL[d.field] ?? d.field;
  const before =
    d.field === "status" ? formatDossierStatusValue(d.before) : d.before;
  const after = d.field === "status" ? formatDossierStatusValue(d.after) : d.after;

  if (d.field === "status" && before && after) {
    return `${label}: ${before} → ${after}`;
  }
  if (d.field === "status" && !before && after && isMetaActor(row.actor_name)) {
    const afterNorm = after.toLowerCase();
    if (afterNorm === "activo" || afterNorm === "activa") return "Aprobado por Meta";
    return `Actualización automática de estado (${after})`;
  }
  if (before && after) return `${label}: ${before} → ${after}`;
  if (after) return `${label}: ${after}`;
  if (before) return `${label}: ${before}`;
  if (d.field === "status") {
    return isMetaActor(row.actor_name)
      ? "Cambio de estado (Meta)"
      : "Cambio de estado";
  }
  return label;
}

export function formatChangeDetails(row: MetaStructureChangeRow): string[] {
  if (row.change_kind !== "changed") return [];
  const diffs = Array.isArray(row.field_diffs) ? row.field_diffs : [];
  if (diffs.length > 0) {
    return diffs.map((d) => formatSingleFieldDiff(d, row));
  }
  const fields = Array.isArray(row.changed_fields) ? row.changed_fields : [];
  return fields.map((f) => {
    if (f === "status") {
      return isMetaActor(row.actor_name)
        ? "Cambio de estado (Meta)"
        : "Actualización de estado";
    }
    return FIELD_LABEL[f] ?? f;
  });
}

export function formatFieldDiffForDisplay(
  d: MetaFieldDiff,
  row: MetaStructureChangeRow,
): { label: string; before?: string; after?: string; summary?: string } {
  const label = FIELD_LABEL[d.field] ?? d.field;
  const before =
    d.field === "status" ? formatDossierStatusValue(d.before) : d.before;
  const after =
    d.field === "status" ? formatDossierStatusValue(d.after) : d.after;
  const summary = formatSingleFieldDiff(d, row);
  return { label, before, after, summary };
}
