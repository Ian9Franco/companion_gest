import { describe, expect, it } from "vitest";
import { isNewTaskShortcutEvent } from "./islandKeyboard";

describe("isNewTaskShortcutEvent", () => {
  const base = {
    key: "n",
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    repeat: false,
    defaultPrevented: false,
    editableTarget: false,
    externalModalOpen: false,
  };

  it("accepts plain n/N when no input or modal is active", () => {
    expect(isNewTaskShortcutEvent(base)).toBe(true);
    expect(isNewTaskShortcutEvent({ ...base, key: "N" })).toBe(true);
  });

  it("rejects modified keys, repeats, inputs, and open modals", () => {
    expect(isNewTaskShortcutEvent({ ...base, ctrlKey: true })).toBe(false);
    expect(isNewTaskShortcutEvent({ ...base, metaKey: true })).toBe(false);
    expect(isNewTaskShortcutEvent({ ...base, altKey: true })).toBe(false);
    expect(isNewTaskShortcutEvent({ ...base, repeat: true })).toBe(false);
    expect(isNewTaskShortcutEvent({ ...base, defaultPrevented: true })).toBe(false);
    expect(isNewTaskShortcutEvent({ ...base, editableTarget: true })).toBe(false);
    expect(isNewTaskShortcutEvent({ ...base, externalModalOpen: true })).toBe(false);
    expect(isNewTaskShortcutEvent({ ...base, key: "k" })).toBe(false);
  });
});
