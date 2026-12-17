import type { MetaFieldDiff } from "@/lib/meta/syncChanges";

export type MetaStructureChangeRow = {
  id: string;
  client_id: string;
  flavor_id: string;
  sync_date: string;
  synced_at: string;
  change_kind: "added" | "deactivated" | "changed";
  entity_level: "campaign" | "adset" | "ad";
  external_id: string;
  entity_name: string;
  changed_fields: string[] | null;
  field_diffs: MetaFieldDiff[] | null;
  actor_name: string | null;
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

export function formatChangeDetails(row: MetaStructureChangeRow): string[] {
  if (row.change_kind !== "changed") return [];
  const diffs = Array.isArray(row.field_diffs) ? row.field_diffs : [];
  if (diffs.length > 0) {
    return diffs.map((d) => {
      const label = FIELD_LABEL[d.field] ?? d.field;
      if (d.before && d.after) return `${label}: ${d.before} → ${d.after}`;
      if (d.after) return `${label}: ${d.after}`;
      return label;
    });
  }
  const fields = Array.isArray(row.changed_fields) ? row.changed_fields : [];
  return fields.map((f) => FIELD_LABEL[f] ?? f);
}
