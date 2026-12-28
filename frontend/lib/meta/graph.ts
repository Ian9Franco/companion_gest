import type { MetaGraphRuntime } from "@/lib/meta/credentials";
import {
  metaUsageCooldownMessage,
  parseMetaUsageHeaders,
  shouldThrottleMetaUsage,
  stripAccessTokenFromUrl,
} from "@/lib/meta/metaUsage";
import { isMetaRateLimitError } from "@/lib/meta/tokens";

export type MetaAdAccountRow = {
  id: string;
  name: string;
  account_id?: string;
  currency?: string;
  account_status?: number;
};

export type MetaInsightDay = {
  date_start: string;
  date_stop: string;
  spend?: string;
  impressions?: string;
  reach?: string;
  clicks?: string;
  ctr?: string;
  cpc?: string;
  cpm?: string;
  frequency?: string;
  actions?: { action_type: string; value: string }[];
  action_values?: { action_type: string; value: string }[];
  purchase_roas?: { action_type: string; value: string }[];
  account_currency?: string;
};

export const META_PURCHASE_ACTION_PRIORITY = [
  "omni_purchase",
  "purchase",
  "offsite_conversion.fb_pixel_purchase",
  "onsite_web_purchase",
] as const;

export const META_LEAD_ACTION_PRIORITY = [
  "lead",
  "offsite_conversion.fb_pixel_lead",
  "onsite_conversion.lead_grouped",
] as const;

export const META_MESSAGING_ACTION_PRIORITY = [
  "onsite_conversion.messaging_conversation_started_7d",
  "onsite_conversion.total_messaging_connection",
  "onsite_conversion.messaging_first_reply",
] as const;

export const META_RESULTS_ACTION_PRIORITY = [
  ...META_PURCHASE_ACTION_PRIORITY,
  ...META_LEAD_ACTION_PRIORITY,
  ...META_MESSAGING_ACTION_PRIORITY,
] as const;

type MetaActionRow = { action_type: string; value: string };

function pickCanonicalActionValue(
  rows: MetaActionRow[] | undefined,
  priority: readonly string[],
): number {
  if (!rows?.length) return 0;
  for (const key of priority) {
    const hit = rows.find((a) => a.action_type === key);
    if (hit) {
      const n = Number(hit.value);
      return Number.isFinite(n) ? n : 0;
    }
  }
  return 0;
}

export function parseCanonicalPurchaseCount(actions: MetaActionRow[] | undefined): number {
  return pickCanonicalActionValue(actions, META_PURCHASE_ACTION_PRIORITY);
}

export function parseCanonicalLeadCount(actions: MetaActionRow[] | undefined): number {
  return pickCanonicalActionValue(actions, META_LEAD_ACTION_PRIORITY);
}

export function parseMessagingConversations(actions: MetaActionRow[] | undefined): number {
  return pickCanonicalActionValue(actions, META_MESSAGING_ACTION_PRIORITY);
}

export function parseLinkClicks(actions: MetaActionRow[] | undefined): number {
  return pickCanonicalActionValue(actions, ["link_click"]);
}

export function parseLandingPageViews(actions: MetaActionRow[] | undefined): number {
  return pickCanonicalActionValue(actions, ["landing_page_view"]);
}

export function parsePurchaseValueFromActionValues(
  actionValues: MetaActionRow[] | undefined,
): number {
  return pickCanonicalActionValue(actionValues, META_PURCHASE_ACTION_PRIORITY);
}

export function parseRoasFromInsight(
  purchaseRoas: MetaActionRow[] | undefined,
): number | null {
  const v = pickCanonicalActionValue(purchaseRoas, META_PURCHASE_ACTION_PRIORITY);
  return v > 0 ? v : null;
}

export class MetaApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: number,
    public subcode?: number,
    public rateLimited = false,
  ) {
    super(message);
    this.name = "MetaApiError";
  }
}

export type GraphPage<T> = {
  data?: T[];
  paging?: { next?: string };
  error?: { message: string; code?: number; error_subcode?: number };
};

export type GraphFetchOptions = {
  token?: string;
  runtime?: MetaGraphRuntime;
  attempt?: number;
};

function applyUsageHeaders(headers: Headers, runtime?: MetaGraphRuntime): void {
  if (!runtime) return;
  const usage = parseMetaUsageHeaders(headers);
  runtime.peakUsagePct = Math.max(runtime.peakUsagePct, usage.maxPct);
  if (shouldThrottleMetaUsage(usage)) {
    runtime.rateLimited = true;
    runtime.cooldownMessage = metaUsageCooldownMessage(usage);
  }
}

function assertCanCallGraph(runtime?: MetaGraphRuntime): void {
  if (runtime?.rateLimited) {
    throw new MetaApiError(
      runtime.cooldownMessage ?? "Sync pausado por límites de uso de Meta",
      429,
      17,
      undefined,
      true,
    );
  }
}

type GraphErrorBody = {
  error?: { message: string; code?: number; error_subcode?: number };
};

async function graphFetchResponse(
  url: string,
  options: GraphFetchOptions = {},
): Promise<Response> {
  const { token, runtime } = options;
  assertCanCallGraph(runtime);

  const safeUrl = stripAccessTokenFromUrl(url);
  const headers: HeadersInit = { Accept: "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(safeUrl, { cache: "no-store", headers });
  applyUsageHeaders(res.headers, runtime);

  if (runtime?.rateLimited) {
    throw new MetaApiError(
      runtime.cooldownMessage ?? "Sync pausado por límites de uso de Meta",
      429,
      17,
      undefined,
      true,
    );
  }
  return res;
}

function throwIfGraphError(
  res: Response,
  body: GraphErrorBody,
  options: GraphFetchOptions,
  url: string,
): void {
  const { attempt = 0 } = options;
  if (res.ok && !body.error) return;
  const code = body.error?.code;
  const msg = body.error?.message || `Meta API error (${res.status})`;
  const rateLimited = isMetaRateLimitError(code, msg, res.status);
  if (!rateLimited && (res.status === 429 || code === 32) && attempt < 1) {
    throw { retry: true as const };
  }
  throw new MetaApiError(msg, res.status, code, body.error?.error_subcode, rateLimited);
}

export async function graphFetchObject<T>(
  url: string,
  options: GraphFetchOptions = {},
): Promise<T> {
  const attempt = options.attempt ?? 0;
  try {
    const res = await graphFetchResponse(url, { ...options, attempt });
    const body = (await res.json().catch(() => ({}))) as T & GraphErrorBody;
    throwIfGraphError(res, body, { ...options, attempt }, url);
    return body;
  } catch (e) {
    if (e && typeof e === "object" && "retry" in e) {
      await new Promise((r) => setTimeout(r, 1500));
      return graphFetchObject(url, { ...options, attempt: attempt + 1 });
    }
    throw e;
  }
}

export async function graphFetch<T>(
  url: string,
  options: GraphFetchOptions = {},
): Promise<GraphPage<T>> {
  const attempt = options.attempt ?? 0;
  try {
    const res = await graphFetchResponse(url, { ...options, attempt });
    const body = (await res.json().catch(() => ({}))) as GraphPage<T>;
    throwIfGraphError(res, body, { ...options, attempt }, url);
    return body;
  } catch (e) {
    if (e && typeof e === "object" && "retry" in e) {
      await new Promise((r) => setTimeout(r, 1500));
      return graphFetch(url, { ...options, attempt: attempt + 1 });
    }
    throw e;
  }
}

export async function graphFetchAllPages<T>(
  initialUrl: string,
  options: GraphFetchOptions = {},
  maxPages = 80,
): Promise<T[]> {
  const rows: T[] = [];
  let next: string | undefined = stripAccessTokenFromUrl(initialUrl);
  for (let i = 0; i < maxPages && next; i++) {
    const page: GraphPage<T> = await graphFetch<T>(next, options);
    rows.push(...(page.data ?? []));
    next = page.paging?.next
      ? stripAccessTokenFromUrl(page.paging.next)
      : undefined;
  }
  return rows;
}

export function normalizeActId(id: string): string {
  const trimmed = id.trim();
  if (trimmed.startsWith("act_")) return trimmed;
  return `act_${trimmed.replace(/\D/g, "")}`;
}

export function parseActionsSummary(
  actions: MetaActionRow[] | undefined,
): {
  results: number;
  conversions: number;
  purchases: number;
  leads: number;
  messages: number;
  linkClicks: number;
  landingPageViews: number;
} {
  if (!actions?.length) {
    return {
      results: 0,
      conversions: 0,
      purchases: 0,
      leads: 0,
      messages: 0,
      linkClicks: 0,
      landingPageViews: 0,
    };
  }

  const purchases = parseCanonicalPurchaseCount(actions);
  const leads = parseCanonicalLeadCount(actions);
  const messages = parseMessagingConversations(actions);
  const linkClicks = parseLinkClicks(actions);
  const landingPageViews = parseLandingPageViews(actions);
  // No mezclar purchases + leads en `conversions`: `conversions` queda estrictamente como compras.
  const conversions = purchases;

  // No usar fallback a clics: `results` solo toma acciones de conversión/mensajería.
  const results = pickCanonicalActionValue(actions, META_RESULTS_ACTION_PRIORITY);

  return { results, conversions, purchases, leads, messages, linkClicks, landingPageViews };
}