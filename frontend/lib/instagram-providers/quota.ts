import type {
  ExtractionRunStatus,
  InstagramProviderName,
  ProviderOperation,
  ProviderUnitType,
  ProviderUsageState,
} from "@/lib/instagram-providers/types";
import type { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { trackActivity } from "@/lib/activity/emitter";

type AdminDb = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

export const DEFAULT_ALERT_THRESHOLD_PCT = 80;
export const DEFAULT_CIRCUIT_FAILURE_THRESHOLD = 3;
export const DEFAULT_CIRCUIT_COOLDOWN_MS = 15 * 60 * 1000;

export function currentPeriodMonth(date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function usagePercentage(usedUnits: number, quotaLimit: number): number {
  if (quotaLimit <= 0) return 100;
  return Math.min(100, Math.round((usedUnits / quotaLimit) * 10000) / 100);
}

export function isAlertThresholdReached(
  usedUnits: number,
  quotaLimit: number,
  thresholdPct: number = DEFAULT_ALERT_THRESHOLD_PCT,
): boolean {
  return usagePercentage(usedUnits, quotaLimit) >= thresholdPct;
}

export function isQuotaExhausted(state: Pick<ProviderUsageState, "usedUnits" | "quotaLimit">): boolean {
  return state.usedUnits >= state.quotaLimit;
}

export function isCircuitOpen(
  state: Pick<ProviderUsageState, "circuitOpenUntil">,
  nowMs: number = Date.now(),
): boolean {
  if (!state.circuitOpenUntil) return false;
  const untilMs = new Date(state.circuitOpenUntil).getTime();
  if (Number.isNaN(untilMs)) return false;
  return untilMs > nowMs;
}

/**
 * Abre el circuit breaker al alcanzar `threshold` fallos consecutivos.
 * Cada fallo adicional duplica el cooldown hasta un máximo de 6 horas.
 */
export function nextCircuitOpenUntil(
  consecutiveFailures: number,
  threshold: number = DEFAULT_CIRCUIT_FAILURE_THRESHOLD,
  baseCooldownMs: number = DEFAULT_CIRCUIT_COOLDOWN_MS,
  nowMs: number = Date.now(),
): string | null {
  if (consecutiveFailures < threshold) return null;
  const exponent = Math.min(5, consecutiveFailures - threshold);
  const cooldownMs = Math.min(6 * 60 * 60 * 1000, baseCooldownMs * 2 ** exponent);
  return new Date(nowMs + cooldownMs).toISOString();
}

export async function withBackoffRetry<T>(
  fn: () => Promise<T>,
  options: {
    retries?: number;
    baseDelayMs?: number;
    shouldRetry?: (error: unknown) => boolean;
  } = {},
): Promise<T> {
  const retries = Math.max(0, options.retries ?? 1);
  const baseDelayMs = Math.max(0, options.baseDelayMs ?? 400);
  const shouldRetry =
    options.shouldRetry ??
    ((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      // No reintentar errores de configuración o autenticación (401/403).
      if (/falta |401|403|unauthorized|forbidden/i.test(msg)) return false;
      return true;
    });

  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt === retries || !shouldRetry(err)) break;
      const delayMs = baseDelayMs * 2 ** attempt;
      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  throw lastError;
}

export interface ProviderUsageStore {
  getUsage(
    provider: InstagramProviderName,
    defaults: { unitType: ProviderUnitType; quotaLimit: number; periodMonth: string },
  ): Promise<ProviderUsageState>;
  recordSuccess(
    state: ProviderUsageState,
    unitsConsumed: number,
  ): Promise<{ alertJustTriggered: boolean; state: ProviderUsageState }>;
  recordFailure(
    state: ProviderUsageState,
    errorMessage: string,
  ): Promise<ProviderUsageState>;
  logRun(run: {
    competitorId?: string | null;
    clientId?: string | null;
    flavorId: string;
    instagramUsername: string;
    provider: InstagramProviderName;
    operation: ProviderOperation;
    status: ExtractionRunStatus;
    unitsConsumed: number;
    itemsReturned: number;
    itemsNew?: number;
    durationMs: number;
    errorMessage?: string;
  }): Promise<void>;
}

function mapUsageRow(row: Record<string, unknown>): ProviderUsageState {
  return {
    provider: String(row.provider) as InstagramProviderName,
    periodMonth: String(row.period_month),
    unitType: String(row.unit_type) as ProviderUnitType,
    usedUnits: Number(row.used_units ?? 0),
    quotaLimit: Number(row.quota_limit ?? 0),
    alertThresholdPct: Number(row.alert_threshold_pct ?? DEFAULT_ALERT_THRESHOLD_PCT),
    alertTriggeredAt: row.alert_triggered_at != null ? String(row.alert_triggered_at) : null,
    consecutiveFailures: Number(row.consecutive_failures ?? 0),
    circuitOpenUntil: row.circuit_open_until != null ? String(row.circuit_open_until) : null,
    lastError: row.last_error != null ? String(row.last_error) : null,
    lastSuccessAt: row.last_success_at != null ? String(row.last_success_at) : null,
  };
}

export function createSupabaseUsageStore(db: AdminDb): ProviderUsageStore {
  return {
    async getUsage(provider, defaults) {
      const { data } = await db
        .from("instagram_provider_usage")
        .select("*")
        .eq("provider", provider)
        .eq("period_month", defaults.periodMonth)
        .maybeSingle();

      if (data) return mapUsageRow(data as Record<string, unknown>);

      return {
        provider,
        periodMonth: defaults.periodMonth,
        unitType: defaults.unitType,
        usedUnits: 0,
        quotaLimit: defaults.quotaLimit,
        alertThresholdPct: DEFAULT_ALERT_THRESHOLD_PCT,
        alertTriggeredAt: null,
        consecutiveFailures: 0,
        circuitOpenUntil: null,
        lastError: null,
        lastSuccessAt: null,
      };
    },

    async recordSuccess(state, unitsConsumed) {
      const now = new Date().toISOString();
      const nextUsed = state.usedUnits + Math.max(0, Math.round(unitsConsumed));
      const crossedThreshold = isAlertThresholdReached(
        nextUsed,
        state.quotaLimit,
        state.alertThresholdPct,
      );
      const alertJustTriggered = crossedThreshold && !state.alertTriggeredAt;
      const alertTriggeredAt = state.alertTriggeredAt ?? (crossedThreshold ? now : null);

      const nextState: ProviderUsageState = {
        ...state,
        usedUnits: nextUsed,
        alertTriggeredAt,
        consecutiveFailures: 0,
        circuitOpenUntil: null,
        lastError: null,
        lastSuccessAt: now,
      };

      await db.from("instagram_provider_usage").upsert(
        {
          provider: nextState.provider,
          period_month: nextState.periodMonth,
          unit_type: nextState.unitType,
          used_units: nextState.usedUnits,
          quota_limit: nextState.quotaLimit,
          alert_threshold_pct: nextState.alertThresholdPct,
          alert_triggered_at: nextState.alertTriggeredAt,
          consecutive_failures: 0,
          circuit_open_until: null,
          last_error: null,
          last_success_at: now,
          updated_at: now,
        },
        { onConflict: "provider,period_month" },
      );

      return { alertJustTriggered, state: nextState };
    },

    async recordFailure(state, errorMessage) {
      const nowMs = Date.now();
      const now = new Date(nowMs).toISOString();
      const consecutiveFailures = state.consecutiveFailures + 1;
      const circuitOpenUntil = nextCircuitOpenUntil(
        consecutiveFailures,
        DEFAULT_CIRCUIT_FAILURE_THRESHOLD,
        DEFAULT_CIRCUIT_COOLDOWN_MS,
        nowMs,
      );

      const nextState: ProviderUsageState = {
        ...state,
        consecutiveFailures,
        circuitOpenUntil,
        lastError: errorMessage.slice(0, 500),
      };

      await db.from("instagram_provider_usage").upsert(
        {
          provider: nextState.provider,
          period_month: nextState.periodMonth,
          unit_type: nextState.unitType,
          used_units: nextState.usedUnits,
          quota_limit: nextState.quotaLimit,
          alert_threshold_pct: nextState.alertThresholdPct,
          alert_triggered_at: nextState.alertTriggeredAt,
          consecutive_failures: nextState.consecutiveFailures,
          circuit_open_until: nextState.circuitOpenUntil,
          last_error: nextState.lastError,
          last_success_at: nextState.lastSuccessAt,
          updated_at: now,
        },
        { onConflict: "provider,period_month" },
      );

      return nextState;
    },

    async logRun(run) {
      const units = Math.max(0, Math.round(run.unitsConsumed));
      const isErr = run.status === "error";
      if (units > 0 || isErr) {
        trackActivity({
          flavor_id: run.flavorId,
          category: "quota",
          action: `quota.${run.provider}.used`,
          entity_type: run.competitorId ? "competitor" : "client",
          entity_id: run.competitorId ?? run.clientId ?? null,
          entity_label: run.instagramUsername ? `@${run.instagramUsername}` : run.provider,
          status: isErr ? "error" : "ok",
          error_message: run.errorMessage ?? null,
          source: "server",
          metadata: {
            provider: run.provider,
            operation: run.operation,
            units,
            itemsReturned: Math.max(0, Math.round(run.itemsReturned)),
            durationMs: Math.max(0, Math.round(run.durationMs)),
            clientId: run.clientId ?? null,
            competitorId: run.competitorId ?? null,
          },
        });
      }
      try {
        await db.from("instagram_extraction_runs").insert({
          competitor_id: run.competitorId ?? null,
          client_id: run.clientId ?? null,
          flavor_id: run.flavorId,
          instagram_username: run.instagramUsername,
          provider: run.provider,
          operation: run.operation,
          status: run.status,
          units_consumed: Math.max(0, Math.round(run.unitsConsumed)),
          items_returned: Math.max(0, Math.round(run.itemsReturned)),
          items_new: Math.max(0, Math.round(run.itemsNew ?? 0)),
          duration_ms: Math.max(0, Math.round(run.durationMs)),
          error_message: run.errorMessage?.slice(0, 500) ?? null,
        });
      } catch {
        /* extraction history is best-effort */
      }
    },
  };
}
