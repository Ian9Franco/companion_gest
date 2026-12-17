import { describe, expect, it, vi } from "vitest";
import { saveAudit } from "./workspace";

describe("saveAudit", () => {
  it("uses insert instead of upsert", async () => {
    const insert = vi.fn().mockResolvedValue({ error: null });
    const upsert = vi.fn();
    const supabase = {
      from: vi.fn(() => ({ insert, upsert })),
    } as unknown as Parameters<typeof saveAudit>[0];

    await saveAudit(supabase, "paloalto", {
      id: "11111111-1111-4111-8111-111111111111",
      section: "clients",
      actorName: "Test",
      action: "creó rubro",
      target: "Nuevo",
      detail: "",
      timestamp: "Hoy 12:00",
    });

    expect(insert).toHaveBeenCalledOnce();
    expect(upsert).not.toHaveBeenCalled();
  });
});