import {
  currentPeriodMonth,
  isCircuitOpen,
  isQuotaExhausted,
  usagePercentage,
  withBackoffRetry,
  type ProviderUsageStore,
} from "@/lib/instagram-providers/quota";
import {
  normalizeHandle,
  type ExtractionAttempt,
  type InstagramProvider,
  type InstagramProviderName,
  type NormalizedInstagramPost,
  type NormalizedInstagramProfile,
  type ProviderCallResult,
  type ProviderOperation,
} from "@/lib/instagram-providers/types";

/**
 * Prioridad por defecto para competidores:
 * Bright Data (principal) → Apify (fallback).
 * InstaGapi se reserva exclusivamente para el botón manual "Buscar historias hoy"
 * para proteger su cupo gratuito de 30 requests/mes.
 */
export const DEFAULT_COMPETITOR_PRIORITY: InstagramProviderName[] = [
  "bright_data",
  "apify",
];

export type ManagerCallContext = {
  flavorId: string;
  clientId?: string | null;
  competitorId?: string | null;
};

export type ManagerCallOutcome<T> = {
  data: T;
  provider: InstagramProviderName;
  unitsConsumed: number;
  itemsReturned: number;
  alertTriggered: boolean;
  attempts: ExtractionAttempt[];
};

export type InstagramProviderManagerOptions = {
  priorityOrder?: InstagramProviderName[];
  usageStore?: ProviderUsageStore;
  retriesPerProvider?: number;
  retryBaseDelayMs?: number;
  onQuotaAlert?: (info: {
    provider: InstagramProviderName;
    usedUnits: number;
    quotaLimit: number;
    pct: number;
  }) => void;
};

export class AllProvidersFailedError extends Error {
  readonly attempts: ExtractionAttempt[];

  constructor(message: string, attempts: ExtractionAttempt[]) {
    super(message);
    this.name = "AllProvidersFailedError";
    this.attempts = attempts;
  }
}

export class InstagramProviderManager {
  private readonly providers: Map<InstagramProviderName, InstagramProvider>;
  private readonly priorityOrder: InstagramProviderName[];
  private readonly usageStore?: ProviderUsageStore;
  private readonly retriesPerProvider: number;
  private readonly retryBaseDelayMs: number;
  private readonly onQuotaAlert?: InstagramProviderManagerOptions["onQuotaAlert"];

  constructor(
    providers: InstagramProvider[],
    options: InstagramProviderManagerOptions = {},
  ) {
    this.providers = new Map(providers.map((p) => [p.name, p]));
    this.priorityOrder = options.priorityOrder ?? DEFAULT_COMPETITOR_PRIORITY;
    this.usageStore = options.usageStore;
    this.retriesPerProvider = options.retriesPerProvider ?? 1;
    this.retryBaseDelayMs = options.retryBaseDelayMs ?? 400;
    this.onQuotaAlert = options.onQuotaAlert;
  }

  getConfiguredProviders(): InstagramProviderName[] {
    return this.priorityOrder.filter((name) => this.providers.get(name)?.isConfigured());
  }

  async getProfile(
    username: string,
    context?: ManagerCallContext,
  ): Promise<ManagerCallOutcome<NormalizedInstagramProfile>> {
    return this.executeWithFallback(
      "profile",
      username,
      (provider) => provider.getProfile(username),
      context,
    );
  }

  async getPosts(
    username: string,
    options: { limit?: number } = {},
    context?: ManagerCallContext,
  ): Promise<ManagerCallOutcome<NormalizedInstagramPost[]>> {
    return this.executeWithFallback(
      "posts",
      username,
      (provider) => provider.getPosts(username, options),
      context,
    );
  }

  private async executeWithFallback<T>(
    operation: ProviderOperation,
    username: string,
    invoke: (provider: InstagramProvider) => Promise<ProviderCallResult<T>>,
    context?: ManagerCallContext,
  ): Promise<ManagerCallOutcome<T>> {
    const handle = normalizeHandle(username);
    const periodMonth = currentPeriodMonth();
    const attempts: ExtractionAttempt[] = [];

    for (const providerName of this.priorityOrder) {
      const provider = this.providers.get(providerName);
      if (!provider || !provider.isConfigured()) continue;

      const usageState = this.usageStore
        ? await this.usageStore.getUsage(providerName, {
            unitType: provider.unitType,
            quotaLimit: provider.defaultMonthlyQuota,
            periodMonth,
          })
        : null;

      if (usageState && isCircuitOpen(usageState)) {
        const attempt: ExtractionAttempt = {
          provider: providerName,
          operation,
          status: "skipped_circuit",
          unitsConsumed: 0,
          itemsReturned: 0,
          durationMs: 0,
          errorMessage: `Circuit breaker abierto hasta ${usageState.circuitOpenUntil}`,
        };
        attempts.push(attempt);
        if (this.usageStore && context) {
          await this.usageStore.logRun({
            ...context,
            instagramUsername: handle,
            ...attempt,
          });
        }
        continue;
      }

      if (usageState && isQuotaExhausted(usageState)) {
        const attempt: ExtractionAttempt = {
          provider: providerName,
          operation,
          status: "skipped_quota",
          unitsConsumed: 0,
          itemsReturned: 0,
          durationMs: 0,
          errorMessage: `Cuota mensual agotada (${usageState.usedUnits}/${usageState.quotaLimit} ${usageState.unitType})`,
        };
        attempts.push(attempt);
        if (this.usageStore && context) {
          await this.usageStore.logRun({
            ...context,
            instagramUsername: handle,
            ...attempt,
          });
        }
        continue;
      }

      const startedAt = Date.now();
      try {
        const result = await withBackoffRetry(() => invoke(provider), {
          retries: this.retriesPerProvider,
          baseDelayMs: this.retryBaseDelayMs,
        });
        const durationMs = Date.now() - startedAt;

        let alertTriggered = false;
        if (this.usageStore && usageState) {
          const updated = await this.usageStore.recordSuccess(
            usageState,
            result.unitsConsumed,
          );
          alertTriggered = updated.alertJustTriggered;
          if (alertTriggered && this.onQuotaAlert) {
            this.onQuotaAlert({
              provider: providerName,
              usedUnits: updated.state.usedUnits,
              quotaLimit: updated.state.quotaLimit,
              pct: usagePercentage(updated.state.usedUnits, updated.state.quotaLimit),
            });
          }
        }

        const attempt: ExtractionAttempt = {
          provider: providerName,
          operation,
          status: "success",
          unitsConsumed: result.unitsConsumed,
          itemsReturned: result.itemsReturned,
          durationMs,
        };
        attempts.push(attempt);

        if (this.usageStore && context) {
          await this.usageStore.logRun({
            ...context,
            instagramUsername: handle,
            ...attempt,
          });
        }

        return {
          data: result.data,
          provider: providerName,
          unitsConsumed: result.unitsConsumed,
          itemsReturned: result.itemsReturned,
          alertTriggered,
          attempts,
        };
      } catch (err) {
        const durationMs = Date.now() - startedAt;
        const message = err instanceof Error ? err.message : String(err);

        if (this.usageStore && usageState) {
          await this.usageStore.recordFailure(usageState, message);
        }

        const attempt: ExtractionAttempt = {
          provider: providerName,
          operation,
          status: "error",
          unitsConsumed: 0,
          itemsReturned: 0,
          durationMs,
          errorMessage: message,
        };
        attempts.push(attempt);

        if (this.usageStore && context) {
          await this.usageStore.logRun({
            ...context,
            instagramUsername: handle,
            ...attempt,
          });
        }
      }
    }

    const summary =
      attempts.length === 0
        ? "No hay proveedores de Instagram configurados."
        : attempts
            .map((a) => `${a.provider}: ${a.status}${a.errorMessage ? ` (${a.errorMessage})` : ""}`)
            .join(" | ");

    throw new AllProvidersFailedError(
      `Todos los proveedores fallaron para @${handle} (${operation}): ${summary}`,
      attempts,
    );
  }
}
