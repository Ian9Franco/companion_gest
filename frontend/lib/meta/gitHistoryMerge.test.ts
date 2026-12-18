import { describe, expect, it } from "vitest";
import type { ClientDossierHistoryEntry } from "@/lib/types";
import type { MetaStructureChangeRow } from "./changeFormat";
import {
  countMetaChangeKinds,
  filterMetaRowsByKind,
  mergeGitHistoryItems,
} from "./gitHistoryMerge";

function dossierEntry(partial: Partial<ClientDossierHistoryEntry>): ClientDossierHistoryEntry {
  return {
    id: "d1",
    clientId: "c1",
    sectionLabel: "Marketing & Ads",
    authorName: "Ian",
    previousText: "antes",
    newText: "después",
    createdAt: "2026-12-15T18:00:00.000Z",
    ...partial,
  };
}

function metaRow(partial: Partial<MetaStructureChangeRow>): MetaStructureChangeRow {
  return {
    id: "m1",
    client_id: "c1",
    flavor_id: "f1",
    sync_date: "2026-12-15",
    occurred_at: "2026-12-15T19:00:00.000Z",
    synced_at: "2026-12-15T20:00:00.000Z",
    change_kind: "changed",
    entity_level: "campaign",
    external_id: "120",
    entity_name: "Campaña test",
    changed_fields: null,
    field_diffs: null,
    actor_name: null,
    ...partial,
  };
}

describe("mergeGitHistoryItems", () => {
  it("intercala ficha y Meta Ads por fecha descendente", () => {
    const merged = mergeGitHistoryItems(
      [
        dossierEntry({ id: "d-old", createdAt: "2026-12-10T10:00:00.000Z" }),
        dossierEntry({ id: "d-new", createdAt: "2026-12-16T10:00:00.000Z" }),
      ],
      [
        metaRow({ id: "m-mid", occurred_at: "2026-12-14T10:00:00.000Z" }),
        metaRow({ id: "m-newest", occurred_at: "2026-12-17T10:00:00.000Z" }),
      ],
    );
    expect(merged.map((i) => i.id)).toEqual(["m-newest", "d-new", "m-mid", "d-old"]);
    expect(merged.map((i) => i.origin)).toEqual(["meta", "dossier", "meta", "dossier"]);
  });

  it("usa occurred_at (event_time real) antes que synced_at", () => {
    const merged = mergeGitHistoryItems(
      [dossierEntry({ id: "d1", createdAt: "2026-12-15T19:30:00.000Z" })],
      [
        metaRow({
          id: "m1",
          occurred_at: "2026-12-15T19:00:00.000Z",
          synced_at: "2026-12-15T23:00:00.000Z",
        }),
      ],
    );
    expect(merged.map((i) => i.id)).toEqual(["d1", "m1"]);
  });

  it("cae a synced_at cuando occurred_at es null (filas legacy)", () => {
    const merged = mergeGitHistoryItems(
      [dossierEntry({ id: "d1", createdAt: "2026-12-15T18:00:00.000Z" })],
      [metaRow({ id: "m1", occurred_at: null, synced_at: "2026-12-15T19:00:00.000Z" })],
    );
    expect(merged.map((i) => i.id)).toEqual(["m1", "d1"]);
  });

  it("ante empate de fecha gana Meta Ads y ordena por id descendente", () => {
    const at = "2026-12-15T19:00:00.000Z";
    const merged = mergeGitHistoryItems(
      [dossierEntry({ id: "d1", createdAt: at })],
      [metaRow({ id: "m-b", occurred_at: at }), metaRow({ id: "m-a", occurred_at: at })],
    );
    expect(merged.map((i) => i.id)).toEqual(["m-b", "m-a", "d1"]);
  });

  it("deja las fechas inválidas al final", () => {
    const merged = mergeGitHistoryItems(
      [dossierEntry({ id: "d-bad", createdAt: "no-es-fecha" })],
      [metaRow({ id: "m1" })],
    );
    expect(merged.map((i) => i.id)).toEqual(["m1", "d-bad"]);
  });

  it("funciona con una sola fuente vacía", () => {
    expect(mergeGitHistoryItems([], [])).toEqual([]);
    expect(mergeGitHistoryItems([dossierEntry({ id: "d1" })], []).map((i) => i.id)).toEqual([
      "d1",
    ]);
    expect(mergeGitHistoryItems([], [metaRow({ id: "m1" })]).map((i) => i.id)).toEqual(["m1"]);
  });
});

describe("countMetaChangeKinds / filterMetaRowsByKind", () => {
  const rows = [
    metaRow({ id: "1", change_kind: "added" }),
    metaRow({ id: "2", change_kind: "added" }),
    metaRow({ id: "3", change_kind: "changed" }),
    metaRow({ id: "4", change_kind: "deactivated" }),
  ];

  it("cuenta por tipo", () => {
    expect(countMetaChangeKinds(rows)).toEqual({ added: 2, changed: 1, deactivated: 1 });
    expect(countMetaChangeKinds([])).toEqual({ added: 0, changed: 0, deactivated: 0 });
  });

  it("filtra por tipo y 'all' devuelve todo", () => {
    expect(filterMetaRowsByKind(rows, "all")).toHaveLength(4);
    expect(filterMetaRowsByKind(rows, "added").map((r) => r.id)).toEqual(["1", "2"]);
    expect(filterMetaRowsByKind(rows, "deactivated").map((r) => r.id)).toEqual(["4"]);
  });
});
