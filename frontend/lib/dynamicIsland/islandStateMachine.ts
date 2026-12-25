export type ExpandedMode = "agenda" | "spotify" | "search" | "newtask" | "menu" | "api";

export type IslandMachineState = {
  expandedMode: ExpandedMode | null;
  hoverWidened: boolean;
};

export const initialIslandMachineState = (): IslandMachineState => ({
  expandedMode: null,
  hoverWidened: false,
});

export type IslandMachineAction =
  | { type: "CLOSE" }
  | { type: "SET_HOVER_WIDENED"; widened: boolean }
  | { type: "SET_MODE"; mode: ExpandedMode | null }
  | { type: "TOGGLE_MODE"; mode: ExpandedMode }
  | { type: "TOGGLE_SEARCH" }
  | { type: "TOGGLE_NEWTASK" };

const MODES: ExpandedMode[] = ["agenda", "spotify", "search", "newtask", "menu", "api"];

export function isExpandedMode(value: string): value is ExpandedMode {
  return (MODES as string[]).includes(value);
}

/** Transiciones que el reducer rechaza (devuelve el estado anterior). */
export function isIslandActionAllowed(
  state: IslandMachineState,
  action: IslandMachineAction,
): boolean {
  switch (action.type) {
    case "CLOSE":
    case "SET_HOVER_WIDENED":
    case "SET_MODE":
    case "TOGGLE_MODE":
    case "TOGGLE_SEARCH":
    case "TOGGLE_NEWTASK":
      return true;
    default:
      return false;
  }
}

export function reduceIslandMachine(
  state: IslandMachineState,
  action: IslandMachineAction,
): IslandMachineState {
  if (!isIslandActionAllowed(state, action)) return state;

  switch (action.type) {
    case "CLOSE":
      return { ...state, expandedMode: null, hoverWidened: false };
    case "SET_HOVER_WIDENED":
      return { ...state, hoverWidened: action.widened };
    case "SET_MODE":
      return { ...state, expandedMode: action.mode };
    case "TOGGLE_MODE":
      return {
        ...state,
        expandedMode: state.expandedMode === action.mode ? null : action.mode,
      };
    case "TOGGLE_SEARCH":
      return {
        ...state,
        expandedMode: state.expandedMode === "search" ? null : "search",
      };
    case "TOGGLE_NEWTASK":
      return {
        ...state,
        expandedMode: state.expandedMode === "newtask" ? null : "newtask",
      };
    default:
      return state;
  }
}