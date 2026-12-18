import { describe, expect, it } from "vitest";
import {
  initialIslandMachineState,
  reduceIslandMachine,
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
    expect(state.expandedMode).toBe("spotify");
  });

  it("toggle search matches external island events", () => {
    let state = reduceIslandMachine(initialIslandMachineState(), { type: "TOGGLE_SEARCH" });
    expect(state.expandedMode).toBe("search");
    state = reduceIslandMachine(state, { type: "TOGGLE_SEARCH" });
    expect(state.expandedMode).toBeNull();
  });

  it("toggle newtask", () => {
    let state = initialIslandMachineState();
    state = reduceIslandMachine(state, { type: "TOGGLE_NEWTASK" });
    expect(state.expandedMode).toBe("newtask");
  });

  it("TOGGLE_MODE closes when same mode", () => {
    let state = reduceIslandMachine(initialIslandMachineState(), {
      type: "TOGGLE_MODE",
      mode: "agenda",
    });
    expect(state.expandedMode).toBe("agenda");
    state = reduceIslandMachine(state, { type: "TOGGLE_MODE", mode: "agenda" });
    expect(state.expandedMode).toBeNull();
  });
});