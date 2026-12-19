import { describe, expect, it } from "vitest";
import {
  initialIslandMachineState,
  isExpandedMode,
  reduceIslandMachine,
  type IslandMachineAction,
  type IslandMachineState,
} from "./islandStateMachine";

describe("reduceIslandMachine", () => {
  it("closes and clears hover", () => {
    const state: IslandMachineState = {
      expandedMode: "agenda",
      hoverWidened: true,
    };
    const next = reduceIslandMachine(state, { type: "CLOSE" });
    expect(next.expandedMode).toBeNull();
    expect(next.hoverWidened).toBe(false);
  });

  it("toggles modes without passing through compact", () => {
    let state = initialIslandMachineState();
    state = reduceIslandMachine(state, { type: "SET_MODE", mode: "agenda" });
    state = reduceIslandMachine(state, { type: "SET_MODE", mode: "spotify" });
    state = reduceIslandMachine(state, { type: "SET_MODE", mode: "menu" });
    expect(state.expandedMode).toBe("menu");
  });

  it("toggle search matches external island events", () => {
    let state = reduceIslandMachine(initialIslandMachineState(), { type: "TOGGLE_SEARCH" });
    expect(state.expandedMode).toBe("search");
    state = reduceIslandMachine(state, { type: "TOGGLE_SEARCH" });
    expect(state.expandedMode).toBeNull();
  });

  it("toggle newtask opens and closes", () => {
    let state = reduceIslandMachine(initialIslandMachineState(), { type: "TOGGLE_NEWTASK" });
    expect(state.expandedMode).toBe("newtask");
    state = reduceIslandMachine(state, { type: "TOGGLE_NEWTASK" });
    expect(state.expandedMode).toBeNull();
  });

  it("TOGGLE_MODE closes when same mode including menu", () => {
    let state = reduceIslandMachine(initialIslandMachineState(), {
      type: "TOGGLE_MODE",
      mode: "menu",
    });
    expect(state.expandedMode).toBe("menu");
    state = reduceIslandMachine(state, { type: "TOGGLE_MODE", mode: "menu" });
    expect(state.expandedMode).toBeNull();
  });

  it("validates expanded modes and ignores unknown actions", () => {
    expect(isExpandedMode("menu")).toBe(true);
    expect(isExpandedMode("unknown")).toBe(false);
    const state = initialIslandMachineState();
    const same = reduceIslandMachine(state, { type: "INVALID" } as unknown as IslandMachineAction);
    expect(same).toBe(state);
  });
});
