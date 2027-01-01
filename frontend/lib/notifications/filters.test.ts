import { describe, expect, it } from "vitest";
import {
  hrefTargetsTask,
  isPlainChatMessage,
  isRealMention,
  isVisibleUnreadNotification,
} from "./filters";

describe("notification filters", () => {
  it("detects real mentions by @ or title keyword", () => {
    expect(isRealMention({ title: "Mensaje", body: "Hola @ian" })).toBe(true);
    expect(isRealMention({ title: "Te mencionaron", body: "revisá esto" })).toBe(true);
    expect(isRealMention({ title: "Nueva tarea", body: "Diseño post" })).toBe(false);
  });

  it("hides plain team chat messages but keeps mentions and meet invites", () => {
    expect(
      isPlainChatMessage({
        title: "Mensaje directo",
        body: "hola",
        href: "/team?channel=1",
        kind: "team_message",
      }),
    ).toBe(true);
    expect(
      isPlainChatMessage({
        title: "Mensaje en General",
        body: "@ian mirá esto",
        href: "/team?channel=1",
        kind: "team_message",
      }),
    ).toBe(false);
    expect(
      isPlainChatMessage({
        title: "Reunión",
        body: "sumate",
        href: "/team",
        kind: "meet_invite",
      }),
    ).toBe(false);
  });

  it("counts only unread visible notifications for the current user", () => {
    const base = {
      title: "Tarea asignada",
      body: "Nueva portada",
      href: "/tasks?task=t1",
      kind: "task_assigned",
      recipientId: "u1",
      read: false,
    };
    expect(isVisibleUnreadNotification(base, "u1")).toBe(true);
    expect(isVisibleUnreadNotification({ ...base, read: true }, "u1")).toBe(false);
    expect(isVisibleUnreadNotification(base, "u2")).toBe(false);
    expect(
      isVisibleUnreadNotification(
        {
          ...base,
          kind: "team_message",
          title: "Mensaje directo",
          href: "/team?channel=dm1",
        },
        "u1",
      ),
    ).toBe(false);
  });

  it("matches task query parameter exactly without prefix collisions", () => {
    expect(hrefTargetsTask("/tasks?task=12", "12")).toBe(true);
    expect(hrefTargetsTask("/tasks?task=123", "12")).toBe(false);
    expect(hrefTargetsTask("/tasks?foo=1&task=abc&comment=9#top", "abc")).toBe(true);
    expect(hrefTargetsTask("/planner", "12")).toBe(false);
  });
});
