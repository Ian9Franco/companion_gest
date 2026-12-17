import { describe, expect, it } from "vitest";
import {
  formatChangeDetails,
  formatDossierStatusValue,
  groupRowsIntoEntityThreads,
  type MetaStructureChangeRow,
} from "./changeFormat";

function row(partial: Partial<MetaStructureChangeRow>): MetaStructureChangeRow {
  return {
    id: "1",
    client_id: "c",
    flavor_id: "f",
    sync_date: "2026-12-15",
    synced_at: "2026-12-15T19:00:00.000Z",
    change_kind: "changed",
    entity_level: "ad",
    external_id: "120",
    entity_name: "Test ad",
    changed_fields: null,
    field_diffs: null,
    actor_name: null,
    ...partial,
  };
}

describe("formatChangeDetails", () => {
  it("shows human status transition", () => {
    const details = formatChangeDetails(
      row({
        field_diffs: [{ field: "status", before: "borrador", after: "activo" }],
      }),
    );
    expect(details).toEqual(["Estado: En revisión → Activo"]);
  });

  it("replaces bare Estado with Meta wording", () => {
    const details = formatChangeDetails(
      row({
        changed_fields: ["status"],
        actor_name: "Meta",
      }),
    );
    expect(details).toEqual(["Cambio de estado (Meta)"]);
  });

  it("suggests approval when Meta activates without old value", () => {
    const details = formatChangeDetails(
      row({
        field_diffs: [{ field: "status", after: "activo" }],
        actor_name: "Meta",
      }),
    );
    expect(details).toEqual(["Aprobado por Meta"]);
  });
});

describe("groupRowsIntoEntityThreads", () => {
  it("groups same external_id and sorts chronologically", () => {
    const threads = groupRowsIntoEntityThreads([
      row({
        id: "b",
        change_kind: "changed",
        synced_at: "2026-12-15T19:00:00.000Z",
        actor_name: "Meta",
      }),
      row({
        id: "a",
        change_kind: "added",
        synced_at: "2026-12-15T18:57:00.000Z",
        actor_name: "Ian Franco",
      }),
    ]);
    expect(threads).toHaveLength(1);
    expect(threads[0].events.map((e) => e.id)).toEqual(["a", "b"]);
  });
});

describe("formatDossierStatusValue", () => {
  it("maps borrador to En revisión", () => {
    expect(formatDossierStatusValue("borrador")).toBe("En revisión");
  });
});