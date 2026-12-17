import { getMetaApiVersion } from "@/lib/meta/config";
import {
  graphFetch,
  graphFetchAllPages,
  normalizeActId,
  type GraphPage,
  type MetaAdAccountRow,
  type MetaInsightDay,
  MetaApiError,
} from "@/lib/meta/graph";
import {
  formatMetaErrorMessage,
  getMetaTokenCandidates,
  isMetaAccountAccessError,
  isMetaTokenExpiredError,
  type MetaTokenKind,
} from "@/lib/meta/tokens";

const GRAPH = "https://graph.facebook.com";

const accountTokenCache = new Map<string, MetaTokenKind>();

/** Clear per-run token cache (call at start of cron / manual sync). */
export function resetMetaAccountTokenCache(): void {
  accountTokenCache.clear();
}

function graphUrlWithToken(
  path: string,
  token: string,
  params: Record<string, string> = {},
): string {
  const version = getMetaApiVersion();
  const url = new URL(`${GRAPH}/${version}/${path.replace(/^\//, "")}`);
  url.searchParams.set("access_token", token);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return url.toString();
}

function cacheToken(accountId: string, kind: MetaTokenKind): void {
  accountTokenCache.set(normalizeActId(accountId), kind);
}

function getCachedTokenKind(accountId: string): MetaTokenKind | undefined {
  return accountTokenCache.get(normalizeActId(accountId));
}

function tokenByKind(kind: MetaTokenKind): string | undefined {
  return getMetaTokenCandidates().find((c) => c.kind === kind)?.token;
}

type GraphOp<T> = (token: string) => Promise<T>;

/**
 * Run a Graph operation for an ad account, preferring META_SYSTEM_USER_TOKEN
 * and falling back to META_USER_TOKEN on access errors. Caches the winner per act_ id.
 */
export async function withAdAccountGraph<T>(
  adAccountId: string,
  op: GraphOp<T>,
): Promise<T> {
  const act = normalizeActId(adAccountId);
  const candidates = getMetaTokenCandidates();
  if (!candidates.length) {
    throw new MetaApiError("No hay tokens de Meta configurados en el servidor", 503);
  }

  const cached = getCachedTokenKind(act);
  if (cached) {
    const token = tokenByKind(cached);
    if (token) return op(token);
  }

  let lastErr: MetaApiError | undefined;
  const ordered = [...candidates];

  for (let i = 0; i < ordered.length; i++) {
    const { kind, token } = ordered[i];
    try {
      const result = await op(token);
      cacheToken(act, kind);
      return result;
    } catch (e) {
      if (!(e instanceof MetaApiError)) throw e;
      lastErr = e;
      const canTryNext = i < ordered.length - 1;
      if (isMetaTokenExpiredError(e.code) && canTryNext) continue;
      if (isMetaAccountAccessError(e.code, e.subcode) && canTryNext) continue;
      if (isMetaTokenExpiredError(e.code) && !canTryNext) {
        throw new MetaApiError(formatMetaErrorMessage(e), e.status, e.code, e.subcode);
      }
      throw e;
    }
  }

  throw lastErr ?? new MetaApiError("No se pudo acceder a la cuenta de Meta", 502);
}

export async function graphFetchAllPagesForAccount<T>(
  adAccountId: string,
  path: string,
  params: Record<string, string>,
): Promise<T[]> {
  return withAdAccountGraph(adAccountId, async (token) => {
    const initial = graphUrlWithToken(path, token, params);
    const rows: T[] = [];
    let next: string | undefined = initial;
    for (let i = 0; i < 80 && next; i++) {
      const page: GraphPage<T> = await graphFetch<T>(next);
      rows.push(...(page.data ?? []));
      next = page.paging?.next;
    }
    return rows;
  });
}

export async function graphGetObjectForAccount<T>(
  adAccountId: string,
  path: string,
  params: Record<string, string>,
): Promise<T> {
  return withAdAccountGraph(adAccountId, async (token) => {
    const url = graphUrlWithToken(path, token, params);
    const res = await fetch(url, { cache: "no-store" });
    const body = (await res.json().catch(() => ({}))) as T & {
      error?: { message: string; code?: number; error_subcode?: number };
    };
    if (!res.ok || body.error) {
      throw new MetaApiError(
        body.error?.message || `Meta API error (${res.status})`,
        res.status,
        body.error?.code,
        body.error?.error_subcode,
      );
    }
    return body;
  });
}

export async function listMetaAdAccountsForToken(token: string): Promise<MetaAdAccountRow[]> {
  const initial = graphUrlWithToken("me/adaccounts", token, {
    fields: "id,name,account_id,currency,account_status",
    limit: "100",
  });
  return graphFetchAllPages<MetaAdAccountRow>(initial);
}

/** Union of ad accounts visible to system + user tokens (deduped by act_ id). */
export async function listMetaAdAccountsUnion(): Promise<MetaAdAccountRow[]> {
  const byId = new Map<string, MetaAdAccountRow>();
  for (const { token } of getMetaTokenCandidates()) {
    try {
      const accounts = await listMetaAdAccountsForToken(token);
      for (const row of accounts) {
        const id = normalizeActId(row.id);
        if (!byId.has(id)) byId.set(id, { ...row, id });
      }
    } catch {
      // Ignore partial list failures; union still returns other token's accounts.
    }
  }
  return [...byId.values()].sort((a, b) =>
    (a.name || a.id).localeCompare(b.name || b.id, "es"),
  );
}

export async function fetchAccountDailyInsights(
  adAccountId: string,
  since: string,
  until: string,
): Promise<MetaInsightDay[]> {
  const account = normalizeActId(adAccountId);
  const timeRange = JSON.stringify({ since, until });
  return graphFetchAllPagesForAccount<MetaInsightDay>(adAccountId, `${account}/insights`, {
    fields:
      "spend,impressions,reach,clicks,ctr,cpc,cpm,frequency,actions,action_values,purchase_roas,date_start,date_stop,account_currency",
    time_increment: "1",
    time_range: timeRange,
    level: "account",
    limit: "100",
  });
}

export type MetaAccountMetaRow = {
  currency?: string;
  account_status?: number;
  disable_reason?: number;
  balance?: string;
  amount_spent?: string;
  spend_cap?: string;
};

/** Single lightweight GET on the ad account (replaces currency-only fetch). */
export async function fetchAccountMeta(adAccountId: string): Promise<MetaAccountMetaRow> {
  const account = normalizeActId(adAccountId);
  return graphGetObjectForAccount<MetaAccountMetaRow>(adAccountId, account, {
    fields:
      "currency,account_status,disable_reason,balance,amount_spent,spend_cap",
  });
}

export async function fetchAccountCurrency(adAccountId: string): Promise<string> {
  const row = await fetchAccountMeta(adAccountId);
  return row.currency ?? "USD";
}

export type MetaPlacementInsightRow = {
  publisher_platform?: string;
  platform_position?: string;
  spend?: string;
  impressions?: string;
  clicks?: string;
  ctr?: string;
  actions?: { action_type: string; value: string }[];
  date_start?: string;
  date_stop?: string;
};

/** One account-level insights call with placement breakdown (throttle at sync layer). */
export async function fetchAccountPlacementInsights(
  adAccountId: string,
  since: string,
  until: string,
): Promise<MetaPlacementInsightRow[]> {
  const account = normalizeActId(adAccountId);
  const timeRange = JSON.stringify({ since, until });
  return graphFetchAllPagesForAccount<MetaPlacementInsightRow>(
    adAccountId,
    `${account}/insights`,
    {
      fields:
        "spend,impressions,clicks,ctr,actions,publisher_platform,platform_position,date_start,date_stop",
      time_range: timeRange,
      breakdowns: "publisher_platform,platform_position",
      time_increment: "all_days",
      level: "account",
      limit: "100",
    },
  );
}

export type MetaAccountActivityRow = {
  event_type?: string;
  event_time?: string;
  actor_name?: string;
  object_id?: string;
  object_name?: string;
  /** Meta JSON string or object with old_value / new_value when available. */
  extra_data?: string | Record<string, unknown>;
};

/**
 * Best-effort read-only lookup of recent ad account activity (requires ads_read)
 * to attribute structure changes to the actor when Meta exposes it.
 */
export async function fetchRecentAccountActivities(
  adAccountId: string,
  sinceUnixSeconds: number,
): Promise<MetaAccountActivityRow[]> {
  const account = normalizeActId(adAccountId);
  const res = await graphGetObjectForAccount<{ data?: MetaAccountActivityRow[] }>(
    adAccountId,
    `${account}/activities`,
    {
      fields: "event_type,event_time,actor_name,object_id,object_name,extra_data",
      since: String(sinceUnixSeconds),
      limit: "100",
    },
  );
  return res.data ?? [];
}