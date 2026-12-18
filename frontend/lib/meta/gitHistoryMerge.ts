import type { ClientDossierHistoryEntry } from "@/lib/types";
import type { MetaStructureChangeRow } from "@/lib/meta/changeFormat";
import { getMetaChangeEventIso } from "@/lib/meta/structureChangeSort";

/** Ítem del Historial Git unificado: commit de la ficha o evento real de Meta Ads. */
export type GitHistoryItem =
  | { origin: "dossier"; id: string; atIso: string; entry: ClientDossierHistoryEntry }
  | { origin: "meta"; id: string; atIso: string; row: MetaStructureChangeRow };

export type MetaChangeKindFilter = "all" | MetaStructureChangeRow["change_kind"];

export function countMetaChangeKinds(rows: MetaStructureChangeRow[]): {
  added: number;
  changed: number;
  deactivated: number;
} {
  let added = 0;
  let changed = 0;
  let deactivated = 0;
  for (const r of rows) {
    if (r.change_kind === "added") added++;
    else if (r.change_kind === "changed") changed++;
    else if (r.change_kind === "deactivated") deactivated++;
  }
  return { added, changed, deactivated };
}

export function filterMetaRowsByKind(
  rows: MetaStructureChangeRow[],
  filter: MetaChangeKindFilter,
): MetaStructureChangeRow[] {
  if (filter === "all") return rows;
  return rows.filter((r) => r.change_kind === filter);
}

/**
 * Intercala commits de la ficha y eventos de Meta Ads en un solo hilo
 * cronológico descendente (más nuevo primero). La fecha del evento Meta
 * es `occurred_at` (event_time real) o `synced_at` para filas legacy.
 * Fechas inválidas quedan al final; ante empate gana Meta Ads.
 */
export function mergeGitHistoryItems(
  dossierEntries: ClientDossierHistoryEntry[],
  metaRows: MetaStructureChangeRow[],
): GitHistoryItem[] {
  const items: GitHistoryItem[] = [
    ...dossierEntries.map((entry) => ({
      origin: "dossier" as const,
      id: entry.id,
      atIso: entry.createdAt ?? "",
      entry,
    })),
    ...metaRows.map((row) => ({
      origin: "meta" as const,
      id: row.id,
      atIso: getMetaChangeEventIso(row),
      row,
    })),
  ];

  items.sort((a, b) => {
    const ta = Date.parse(a.atIso);
    const tb = Date.parse(b.atIso);
    const aValid = !Number.isNaN(ta);
    const bValid = !Number.isNaN(tb);
    if (aValid && bValid && ta !== tb) return tb - ta;
    if (aValid && !bValid) return -1;
    if (!aValid && bValid) return 1;
    if (a.origin !== b.origin) return a.origin === "meta" ? -1 : 1;
    return b.id.localeCompare(a.id);
  });

  return items;
}
