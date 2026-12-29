import { getMetaApiVersion } from "@/lib/meta/config";
import { getMetaCredentialContext, type MetaGraphRuntime } from "@/lib/meta/credentials";
import {
  graphFetch,
  graphFetchAllPages,
  graphFetchObject,
  normalizeActId,
  type GraphPage,
  type MetaAdAccountRow,
  type MetaInsightDay,
  MetaApiError,
} from "@/lib/meta/graph";
import {
  formatMetaErrorMessage,
  isMetaAccountAccessError,
  isMetaRateLimitError,
  isMetaTokenExpiredError,
} from "@/lib/meta/tokens";

const GRAPH = "https://graph.facebook.com";

function graphUrl(path: string, params: Record<string, string> = {}): string {
  const version = getMetaApiVersion();
  const url = new URL(`${GRAPH}/${version}/${path.replace(/^\//, "")}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return url.toString();
}

function graphOptions(token: string): { token: string; runtime?: MetaGraphRuntime } {
  return { token, runtime: getMetaCredentialContext()?.runtime };
}

type GraphOp<T> = (token: string) => Promise<T>;

export function isAccountAllowedForToken(
  token: string,
  actId: string,
  allowlistMap?: Map<string, Set<string> | null>,
): boolean {
  if (!allowlistMap) return true;
  const allowlist = allowlistMap.get(token);
  if (!allowlist) return true;
  return allowlist.has(normalizeActId(actId));
}

/** Try the credentials authorized for the current sync or account listing. */
export async function withAdAccountGraph<T>(
  adAccountId: string,
  op: GraphOp<T>,
): Promise<T> {
  const act = normalizeActId(adAccountId);
  const context = getMetaCredentialContext();
  if (!context?.tokens.length) {
    throw new MetaApiError("No hay tokens de Meta configurados en el servidor", 503);
  }

  const eligibleTokens = context.tokens.filter((token) =>
    isAccountAllowedForToken(token, act, context.tokenAllowedAccounts),
  );
  if (!eligibleTokens.length) {
    throw new MetaApiError(
      `La cuenta ${act} está omitida en la configuración de tokens de este flavor.`,
      403,
    );
  }

  const cached = context.accountTokens.get(act);
  const ordered =
    cached && eligibleTokens.includes(cached)
      ? [cached, ...eligibleTokens.filter((token) => token !== cached)]
      : eligibleTokens;
  let lastErr: MetaApiError | undefined;

  for (let i = 0; i < ordered.length; i++) {
    const token = ordered[i];
    try {
      const result = await op(token);
      context.accountTokens.set(act, token);
      return result;
    } catch (e) {
      if (!(e instanceof MetaApiError)) throw e;
      lastErr = e;
      if (e.rateLimited) throw e;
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
    const initial = graphUrl(path, params);
    const options = graphOptions(token);
    const rows: T[] = [];
    let next: string | undefined = initial;
    for (let i = 0; i < 80 && next; i++) {
      const page: GraphPage<T> = await graphFetch<T>(next, options);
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
    const url = graphUrl(path, params);
    return graphFetchObject<T>(url, graphOptions(token));
  });
}

export async function listMetaAdAccountsForToken(
  token: string,
  runtime?: MetaGraphRuntime,
): Promise<MetaAdAccountRow[]> {
  const initial = graphUrl("me/adaccounts", {
    fields: "id,name,account_id,currency,account_status",
    limit: "100",
  });
  return graphFetchAllPages<MetaAdAccountRow>(initial, {
    token,
    runtime: runtime ?? getMetaCredentialContext()?.runtime,
  });
}

/** Union of ad accounts visible to credentials in the active flavor (deduped by act_ id). */
export async function listMetaAdAccountsUnion(): Promise<MetaAdAccountRow[]> {
  const ctx = getMetaCredentialContext();
  const byId = new Map<string, MetaAdAccountRow>();
  for (const token of ctx?.tokens ?? []) {
    try {
      const accounts = await listMetaAdAccountsForToken(token);
      for (const row of accounts) {
        const id = normalizeActId(row.id);
        if (!isAccountAllowedForToken(token, id, ctx?.tokenAllowedAccounts)) continue;
        if (!byId.has(id)) byId.set(id, { ...row, id });
      }
    } catch (e) {
      if (
        e instanceof MetaApiError &&
        (isMetaTokenExpiredError(e.code) ||
          e.rateLimited ||
          isMetaRateLimitError(e.code, e.message, e.status))
      ) {
        throw e;
      }
      // Ignore non-fatal partial list failures; union still returns other token's accounts.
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
      fields: "spend,impressions,clicks,ctr,actions,date_start,date_stop",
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
  extra_data?: string | Record<string, unknown>;
};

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

export type MetaAccountRecommendationRow = {
  recommendation_signature?: string;
  type?: string;
  object_ids?: string[];
  importance?: string;
  title?: string;
  message?: string;
};

/**
 * Fetches Meta Ads Manager recommendations (`/{ad_account_id}/recommendations`).
 * Returns an empty array if the API omits or rejects optional fields.
 */
export async function fetchAccountRecommendations(
  adAccountId: string,
): Promise<MetaAccountRecommendationRow[]> {
  const account = normalizeActId(adAccountId);
  const res = await graphGetObjectForAccount<{ data?: MetaAccountRecommendationRow[] }>(
    adAccountId,
    `${account}/recommendations`,
    {
      fields: "recommendation_signature,type,object_ids,importance,title,message",
      limit: "50",
    },
  );
  return Array.isArray(res.data) ? res.data : [];
}