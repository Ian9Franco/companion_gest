import { describeAccountStatus } from "@/lib/meta/healthAlerts";
import { graphGetObjectForAccount } from "@/lib/meta/accountGraph";
import { withMetaFlavorCredentialsAsync } from "@/lib/meta/credentials";
import { normalizeActId } from "@/lib/meta/graph";
import { META_CLIENT_COOLDOWN_MS, msUntilCooldownEnds } from "@/lib/meta/metaSyncCooldown";
import { syncMetaAdMetrics } from "@/lib/meta/sync";
import type { getSupabaseAdminClient } from "@/lib/supabase/admin";
import type { FlavorClientRecord } from "./intelligenceHandlers";

type AdminDb = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

export type RawMetaAccountHealth = {
  account_status?: number;
  disable_reason?: number;
  balance?: string | number;
  amount_spent?: string | number;
  spend_cap?: string | number;
  currency?: string;
  synced_at?: string;
  funding_source_details?: {
    id?: string;
    display_string?: string;
    type?: number;
  };
};

export interface FormattedMetaAccountHealth {
  accountStatusCode: number | null;
  accountStatusLabel: string;
  isActive: boolean;
  hasDebtOrBillingIssue: boolean;
  disableReason: number | null;
  currency: string;
  /** Saldo adeudado o corriente informado por Meta (ya convertido de centavos). */
  balance: number | null;
  /** Gasto acumulado histórico informado por Meta (ya convertido de centavos). */
  amountSpent: number | null;
  /** Límite total de gasto configurado en la cuenta (`null` si no tiene tope). */
  spendCap: number | null;
  /** Texto del medio de pago / saldo prepago cuando Meta lo expone. */
  fundingDisplay: string | null;
  syncedAt: string | null;
}

const DISABLE_REASON_LABELS: Record<number, string> = {
  0: "Ninguno",
  1: "Incumplimiento de políticas de anuncios",
  2: "Revisión de integridad de IP",
  3: "Revisión de pago / riesgo de facturación",
  4: "Cuenta comercial cerrada",
  5: "Actividad inusual",
  6: "Revisión de integridad comercial",
  7: "Desactivación permanente",
  8: "Cuenta de revendedor no utilizada",
  9: "Cuenta de usuario no utilizada",
};

export function parseMetaMinorUnits(raw: string | number | undefined | null): number | null {
  if (raw == null || raw === "") return null;
  const num = Number(raw);
  if (!Number.isFinite(num)) return null;
  return Math.round(num) / 100;
}

export function formatAccountHealthSnapshot(
  raw: RawMetaAccountHealth | null | undefined,
): FormattedMetaAccountHealth | null {
  if (!raw || typeof raw !== "object") return null;
  const statusCode =
    typeof raw.account_status === "number" && Number.isFinite(raw.account_status)
      ? raw.account_status
      : null;
  const disableReason =
    typeof raw.disable_reason === "number" && raw.disable_reason !== 0
      ? raw.disable_reason
      : null;
  const rawSpendCap = parseMetaMinorUnits(raw.spend_cap);
  const spendCap = rawSpendCap != null && rawSpendCap > 0 ? rawSpendCap : null;
  const currency = typeof raw.currency === "string" && raw.currency.trim() ? raw.currency.trim().toUpperCase() : "ARS";
  const fundingDisplay =
    typeof raw.funding_source_details?.display_string === "string" &&
    raw.funding_source_details.display_string.trim()
      ? raw.funding_source_details.display_string.trim()
      : null;

  return {
    accountStatusCode: statusCode,
    accountStatusLabel: statusCode != null ? describeAccountStatus(statusCode) : "Desconocido",
    isActive: statusCode === 1,
    hasDebtOrBillingIssue: statusCode === 3 || statusCode === 9 || disableReason === 3,
    disableReason,
    currency,
    balance: parseMetaMinorUnits(raw.balance),
    amountSpent: parseMetaMinorUnits(raw.amount_spent),
    spendCap,
    fundingDisplay,
    syncedAt: typeof raw.synced_at === "string" ? raw.synced_at : null,
  };
}

export function describeDisableReason(code: number | null): string | null {
  if (code == null || code === 0) return null;
  return DISABLE_REASON_LABELS[code] ?? `Motivo Meta #${code}`;
}

export async function handleGetClientMetaBilling(
  db: AdminDb,
  client: FlavorClientRecord,
  args: Record<string, unknown>,
  options: { canPersist?: boolean } = {},
) {
  const canPersist = options.canPersist === true;
  const preferLive = args.live !== false;

  const { data: links, error } = await db
    .from("client_ad_account_links")
    .select("id, external_account_id, name, last_synced_at, last_error, account_health, meta_alerts")
    .eq("client_id", client.id)
    .eq("flavor_id", client.flavor_id)
    .eq("source", "meta")
    .eq("active", true);

  if (error) throw new Error(error.message);
  if (!links || links.length === 0) {
    return {
      client: { id: client.id, name: client.name },
      accounts: [],
      message: "Este cliente no tiene cuentas de Meta Ads vinculadas en Companion.",
    };
  }

  const accounts: Array<Record<string, unknown>> = [];

  for (const link of links) {
    const cachedHealth = formatAccountHealthSnapshot(
      link.account_health as RawMetaAccountHealth | null,
    );
    let liveHealth: FormattedMetaAccountHealth | null = null;
    let liveError: string | null = null;

    if (preferLive) {
      try {
        const rawLive = await withMetaFlavorCredentialsAsync(
          db,
          client.flavor_id,
          () => {
            const act = normalizeActId(String(link.external_account_id));
            return graphGetObjectForAccount<RawMetaAccountHealth>(act, act, {
              fields:
                "currency,account_status,disable_reason,balance,amount_spent,spend_cap,funding_source_details",
            });
          },
        );
        const nowIso = new Date().toISOString();
        const mergedRaw: RawMetaAccountHealth = { ...rawLive, synced_at: nowIso };
        liveHealth = formatAccountHealthSnapshot(mergedRaw);

        // Solo persistir caché si el token tiene scope `clients:write` (nunca escribir con `clients:read`).
        if (canPersist) {
          await db
            .from("client_ad_account_links")
            .update({
              account_health: mergedRaw,
              updated_at: nowIso,
            })
            .eq("id", link.id);
        }
      } catch (e) {
        liveError = e instanceof Error ? e.message : String(e);
      }
    }

    const effective = liveHealth ?? cachedHealth;
    accounts.push({
      externalAccountId: link.external_account_id,
      name: link.name,
      source: liveHealth ? "meta_live" : "cache",
      liveError,
      lastMetricsSyncedAt: link.last_synced_at,
      lastSyncError: link.last_error,
      billing: effective
        ? {
            ...effective,
            disableReasonLabel: describeDisableReason(effective.disableReason),
          }
        : null,
      officialAlerts: Array.isArray(link.meta_alerts) ? link.meta_alerts : [],
    });
  }

  return {
    client: { id: client.id, name: client.name },
    accounts,
    limitations:
      "Meta Graph API expone estado de cuenta (`Activa` vs. `Deuda / sin liquidar`), saldo actual (`balance`), gastado acumulado (`amountSpent`), tope (`spendCap`) y medio de pago / saldo prepago (`fundingDisplay`). No entrega comprobantes PDF individuales de pagos bancarios o Mercado Pago hasta que Meta liquida el saldo.",
  };
}

export async function handleRefreshClientMetaAds(
  db: AdminDb,
  client: FlavorClientRecord,
  args: Record<string, unknown>,
) {
  const rawDays = Number(args.days);
  const days = Number.isFinite(rawDays)
    ? Math.min(90, Math.max(1, Math.round(rawDays)))
    : 30;

  const { data: links, error } = await db
    .from("client_ad_account_links")
    .select("id, external_account_id, name, last_synced_at, last_error, account_health, meta_alerts")
    .eq("client_id", client.id)
    .eq("flavor_id", client.flavor_id)
    .eq("source", "meta")
    .eq("active", true);

  if (error) throw new Error(error.message);
  if (!links || links.length === 0) {
    return {
      ok: false,
      client: { id: client.id, name: client.name },
      message: "Este cliente no tiene cuentas de Meta Ads vinculadas.",
    };
  }

  // Respeta el cooldown de 90s por cliente para proteger cuota/rate limits de Meta.
  const latestSyncAt = links
    .map((l) => (typeof l.last_synced_at === "string" ? l.last_synced_at : null))
    .filter((v): v is string => Boolean(v))
    .sort()
    .pop();

  const waitMs = msUntilCooldownEnds(latestSyncAt, META_CLIENT_COOLDOWN_MS);
  if (waitMs > 0) {
    return {
      ok: true,
      skippedCooldown: true,
      retryAfterSeconds: Math.ceil(waitMs / 1000),
      message: `Sincronización reciente detectada. Esperá ${Math.ceil(waitMs / 1000)}s para volver a consultar a Meta.`,
      accounts: links.map((l) => ({
        externalAccountId: l.external_account_id,
        name: l.name,
        lastSyncedAt: l.last_synced_at,
        billing: formatAccountHealthSnapshot(l.account_health as RawMetaAccountHealth | null),
        officialAlerts: Array.isArray(l.meta_alerts) ? l.meta_alerts : [],
      })),
    };
  }

  const syncResult = await syncMetaAdMetrics(
    db,
    { flavor: client.flavor_id },
    { clientId: client.id, days, limit: Math.min(5, links.length) },
  );

  const { data: freshLinks } = await db
    .from("client_ad_account_links")
    .select("id, external_account_id, name, last_synced_at, last_error, account_health, meta_alerts")
    .eq("client_id", client.id)
    .eq("flavor_id", client.flavor_id)
    .eq("source", "meta")
    .eq("active", true);

  return {
    ok: syncResult.succeeded > 0 || !syncResult.configured,
    skippedCooldown: false,
    configured: syncResult.configured,
    days: syncResult.days,
    succeeded: syncResult.succeeded,
    failed: syncResult.failed,
    rateLimited: syncResult.rateLimited,
    tokenExpired: syncResult.tokenExpired ?? false,
    syncAccounts: syncResult.accounts.map((a) => ({
      externalAccountId: a.externalAccountId,
      ok: a.ok,
      rowsUpserted: a.rowsUpserted,
      structureOk: a.structureOk,
      structureChangesCount: a.structureChanges?.length ?? 0,
      error: a.error ?? null,
    })),
    accounts: (freshLinks ?? []).map((l) => ({
      externalAccountId: l.external_account_id,
      name: l.name,
      lastSyncedAt: l.last_synced_at,
      lastError: l.last_error,
      billing: formatAccountHealthSnapshot(l.account_health as RawMetaAccountHealth | null),
      officialAlerts: Array.isArray(l.meta_alerts) ? l.meta_alerts : [],
    })),
  };
}
