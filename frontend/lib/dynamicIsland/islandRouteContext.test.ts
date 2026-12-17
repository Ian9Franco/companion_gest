import { describe, expect, it } from "vitest";
import type { Client } from "@/lib/types";
import { resolveRouteIslandSnapshot } from "./islandRouteContext";

function client(partial: Pick<Client, "id" | "name"> & Partial<Client>): Client {
  return {
    industry: "x",
    palette: "amber",
    nextMilestone: "",
    memberIds: [],
    industryCategory: "Retail",
    archivedAt: null,
    ...partial,
  } as Client;
}

const base = {
  clients: [client({ id: "c1", name: "Acme" })],
  tasks: [],
  resources: [],
  messages: [],
  channelReads: {},
  notifications: [],
  currentUserId: "u1",
  dateLabel: "17 dic",
  todayTaskCount: 0,
};

describe("resolveRouteIslandSnapshot", () => {
  it("describes dashboard", () => {
    const snap = resolveRouteIslandSnapshot({ ...base, pathname: "/" });
    expect(snap.section).toBe("dashboard");
    expect(snap.label).toContain("Hoy");
  });

  it("describes client detail", () => {
    const snap = resolveRouteIslandSnapshot({
      ...base,
      pathname: "/clients/c1",
    });
    expect(snap.section).toBe("client-detail");
    expect(snap.label).toBe("Acme");
  });

  it("counts active clients on list", () => {
    const snap = resolveRouteIslandSnapshot({ ...base, pathname: "/clients" });
    expect(snap.detail).toBe("1 activo");
  });
});