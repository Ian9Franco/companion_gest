export type MetaSyncRunStatus = "idle" | "running" | "done" | "error";

export const META_TOKEN_EXPIRED_UI_MESSAGE =
  "El token de Meta venció o fue revocado. Renovalo en Configuración → Meta.";

export const META_UNCONFIGURED_UI_MESSAGE =
  "Sin token de Meta conectado para este flavor. Conectá el token en Configuración para sincronizar en vivo.";

export function isTokenExpiredErrorText(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const text = raw.toLowerCase();
  if (text.includes("token de meta venci")) return true;
  if (text.includes("session has expired")) return true;
  if (text.includes("error validating access token")) return true;
  if (text.includes("oauth") && (text.includes("expired") || text.includes("revoked"))) return true;
  return false;
}

export type MetaSyncApiAccountEntry = {
  ok?: boolean;
  error?: string;
  structureError?: string;
  tokenExpired?: boolean;
  rateLimited?: boolean;
};

export type MetaSyncApiPayload = {
  configured?: boolean;
  error?: string;
  retryAfterSec?: number;
  processed?: number;
  succeeded?: number;
  failed?: number;
  rateLimited?: boolean;
  rateLimitMessage?: string;
  tokenExpired?: boolean;
  accounts?: MetaSyncApiAccountEntry[];
  results?: MetaSyncApiAccountEntry[];
};

export type MetaSyncResponseClassification = {
  ok: boolean;
  cooldown: boolean;
  unconfigured: boolean;
  rateLimited: boolean;
  tokenExpired: boolean;
  partial: boolean;
  succeededCount: number;
  failedCount: number;
  message?: string;
  retryAfterSec?: number;
};

export function classifyMetaSyncResponse(
  resOk: boolean,
  status: number,
  json: MetaSyncApiPayload,
): MetaSyncResponseClassification {
  const entries = json.accounts ?? json.results ?? [];
  const unconfigured = json.configured === false;
  const tokenExpired =
    !unconfigured &&
    (Boolean(json.tokenExpired) || entries.some((entry) => Boolean(entry.tokenExpired)));
  const rateLimited =
    !unconfigured && !tokenExpired && (Boolean(json.rateLimited) || status === 429);
  const firstEntryError = entries
    .map((entry) => entry.error || entry.structureError)
    .find((msg): msg is string => Boolean(msg && msg.trim()));
  const succeededCount = typeof json.succeeded === "number" ? json.succeeded : resOk ? 1 : 0;
  const failedCount = typeof json.failed === "number" ? json.failed : resOk ? 0 : 1;

  if (unconfigured) {
    return {
      ok: false,
      cooldown: false,
      unconfigured: true,
      rateLimited: false,
      tokenExpired: false,
      partial: false,
      succeededCount: 0,
      failedCount: Math.max(1, failedCount),
      message: META_UNCONFIGURED_UI_MESSAGE,
      retryAfterSec: json.retryAfterSec,
    };
  }

  if (tokenExpired) {
    return {
      ok: false,
      cooldown: false,
      unconfigured: false,
      rateLimited: false,
      tokenExpired: true,
      partial: false,
      succeededCount: 0,
      failedCount: Math.max(1, failedCount),
      message: META_TOKEN_EXPIRED_UI_MESSAGE,
      retryAfterSec: json.retryAfterSec,
    };
  }

  if (rateLimited) {
    return {
      ok: false,
      cooldown: true,
      unconfigured: false,
      rateLimited: true,
      tokenExpired: false,
      partial: false,
      succeededCount,
      failedCount: Math.max(1, failedCount),
      message: json.rateLimitMessage || json.error,
      retryAfterSec: json.retryAfterSec,
    };
  }

  if (!resOk) {
    return {
      ok: false,
      cooldown: false,
      unconfigured: false,
      rateLimited: false,
      tokenExpired: false,
      partial: false,
      succeededCount,
      failedCount: Math.max(1, failedCount),
      message: firstEntryError || json.error || "Sync falló",
      retryAfterSec: json.retryAfterSec,
    };
  }

  if (failedCount > 0 && succeededCount === 0) {
    return {
      ok: false,
      cooldown: false,
      unconfigured: false,
      rateLimited: false,
      tokenExpired: false,
      partial: false,
      succeededCount: 0,
      failedCount,
      message: firstEntryError || json.error || "Fallaron todas las cuentas al sincronizar",
      retryAfterSec: json.retryAfterSec,
    };
  }

  if (failedCount > 0 && succeededCount > 0) {
    return {
      ok: true,
      cooldown: false,
      unconfigured: false,
      rateLimited: false,
      tokenExpired: false,
      partial: true,
      succeededCount,
      failedCount,
      message: firstEntryError || `${succeededCount} actualizados · ${failedCount} con error`,
      retryAfterSec: json.retryAfterSec,
    };
  }

  return {
    ok: true,
    cooldown: false,
    unconfigured: false,
    rateLimited: false,
    tokenExpired: false,
    partial: false,
    succeededCount,
    failedCount,
    retryAfterSec: json.retryAfterSec,
  };
}

export type MetaSyncProgress = {
  status: MetaSyncRunStatus;
  completed: number;
  total: number;
  currentClientName: string;
  percent: number;
  succeededCount: number;
  failedCount: number;
  partial?: boolean;
  tokenExpired?: boolean;
  unconfigured?: boolean;
  errorSummary?: string;
  /** Epoch ms when status became `done` or `error` (for brief UI feedback). */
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
  | {
      type: "client_result";
      ok: boolean;
      cooldown?: boolean;
      unconfigured?: boolean;
      tokenExpired?: boolean;
      partial?: boolean;
      errorMessage?: string;
    }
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
      const failedCount = state.failedCount + (action.ok && !action.partial ? 0 : 1);
      const tokenExpired = Boolean(state.tokenExpired || action.tokenExpired);
      const unconfigured = Boolean(state.unconfigured || action.unconfigured);
      const partial = Boolean(state.partial || action.partial);
      let errorSummary = state.errorSummary;
      if (action.tokenExpired) {
        errorSummary = META_TOKEN_EXPIRED_UI_MESSAGE;
      } else if (action.unconfigured) {
        errorSummary = "Sin token de Meta conectado para este flavor";
      } else if (action.cooldown && !action.ok) {
        errorSummary = errorSummary || "Algunos clientes en cooldown de 90s";
      } else if (!action.ok && action.errorMessage) {
        errorSummary = errorSummary || action.errorMessage;
      } else if (action.partial && action.errorMessage && !errorSummary) {
        errorSummary = action.errorMessage;
      }
      return {
        ...state,
        completed,
        succeededCount,
        failedCount,
        tokenExpired,
        unconfigured,
        partial,
        percent: metaSyncPercent(completed, state.total),
        errorSummary,
      };
    }
    case "finish": {
      const isError =
        Boolean(state.tokenExpired) ||
        Boolean(state.unconfigured) ||
        (state.failedCount > 0 && state.succeededCount === 0);
      const isPartial = !isError && (Boolean(state.partial) || state.failedCount > 0);
      return {
        ...state,
        status: isError ? "error" : "done",
        partial: isPartial,
        currentClientName: "",
        percent: 100,
        doneShownAt: Date.now(),
      };
    }
    case "dismiss_done":
      return initialMetaSyncProgress();
    default:
      return state;
  }
}