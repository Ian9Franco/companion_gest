import type { MetaStructureChangeRow } from "@/lib/meta/changeFormat";

/** Canonical event timestamp: Meta `event_time` when persisted, else legacy `synced_at`. */
export function getMetaChangeEventIso(row: Pick<MetaStructureChangeRow, "occurred_at" | "synced_at">): string {
  return row.occurred_at ?? row.synced_at;
}

export function compareMetaChangesByEventTimeDesc(
  a: Pick<MetaStructureChangeRow, "occurred_at" | "synced_at" | "id">,
  b: Pick<MetaStructureChangeRow, "occurred_at" | "synced_at" | "id">,
): number {
  const ta = Date.parse(getMetaChangeEventIso(a));
  const tb = Date.parse(getMetaChangeEventIso(b));
  if (!Number.isNaN(ta) && !Number.isNaN(tb) && ta !== tb) return tb - ta;
  if (!Number.isNaN(ta) && Number.isNaN(tb)) return -1;
  if (Number.isNaN(ta) && !Number.isNaN(tb)) return 1;
  return b.id.localeCompare(a.id);
}

export function sortMetaChangesByEventTimeDesc<T extends MetaStructureChangeRow>(rows: T[]): T[] {
  return [...rows].sort(compareMetaChangesByEventTimeDesc);
}

export function groupMetaChangesByClientSorted(rows: MetaStructureChangeRow[]): [string, MetaStructureChangeRow[]][] {
  const map = new Map<string, MetaStructureChangeRow[]>();
  for (const row of rows) {
    const list = map.get(row.client_id) ?? [];
    list.push(row);
    map.set(row.client_id, list);
  }

  const grouped = [...map.entries()].map(([clientId, items]) => {
    const sorted = sortMetaChangesByEventTimeDesc(items);
    const latest = sorted[0] ? Date.parse(getMetaChangeEventIso(sorted[0])) : 0;
    return { clientId, items: sorted, latest };
  });

  grouped.sort((a, b) => {
    if (a.latest !== b.latest) return b.latest - a.latest;
    return b.items.length - a.items.length;
  });

  return grouped.map((g) => [g.clientId, g.items]);
}