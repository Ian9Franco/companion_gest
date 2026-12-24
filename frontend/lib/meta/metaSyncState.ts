export type MetaSyncRunStatus = "idle" | "running" | "done" | "error";

export type MetaSyncProgress = {
  status: MetaSyncRunStatus;
  completed: number;
  total: number;
  currentClientName: string;
  percent: number;
  succeededCount: number;
  failedCount: number;
  errorSummary?: string;
  /** Epoch ms when status became `done` (for brief success UI). */
  doneShownAt?: number;
};

export const initialMetaSyncProgress = (): MetaSyncProgress => ({
  status: "idle",
  completed: 0,
  total: 0,
  currentClientName: "",
  percent: 0,
  succeededCount: 0,
  failedCount: 0,
});

export type MetaSyncAction =
  | { type: "reset" }
  | { type: "start_batch"; total: number }
  | { type: "client_start"; clientName: string; index: number; total: number }
  | { type: "client_result"; ok: boolean; cooldown?: boolean; unconfigured?: boolean }
  | { type: "finish" }
  | { type: "dismiss_done" };

export function metaSyncPercent(completed: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((completed / total) * 100)));
}

export function reduceMetaSyncProgress(
  state: MetaSyncProgress,
  action: MetaSyncAction,
): MetaSyncProgress {
  switch (action.type) {
    case "reset":
      return initialMetaSyncProgress();
    case "start_batch":
      return {
        ...initialMetaSyncProgress(),
        status: "running",
        total: action.total,
        currentClientName: "",
        percent: 0,
      };
    case "client_start":
      return {
        ...state,
        status: "running",
        total: action.total,
        currentClientName: action.clientName,
        completed: action.index,
        percent: metaSyncPercent(action.index, action.total),
      };
    case "client_result": {
      const completed = state.completed + 1;
      const succeededCount = state.succeededCount + (action.ok ? 1 : 0);
      const failedCount = state.failedCount + (action.ok ? 0 : 1);
      return {
        ...state,
        completed,
        succeededCount,
        failedCount,
        percent: metaSyncPercent(completed, state.total),
        errorSummary: action.unconfigured
          ? "Sin token de Meta conectado para este flavor"
          : action.cooldown && !action.ok
            ? "Algunos clientes en cooldown de 90s"
            : state.errorSummary,
      };
    }
    case "finish":
      return {
        ...state,
        status: state.failedCount > 0 && state.succeededCount === 0 ? "error" : "done",
        currentClientName: "",
        percent: 100,
        doneShownAt: Date.now(),
      };
    case "dismiss_done":
      return initialMetaSyncProgress();
    default:
      return state;
  }
}