import { getMetaApiVersion, getMetaSystemUserToken } from "@/lib/meta/config";

const GRAPH = "https://graph.facebook.com";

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
  "link_click",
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
  ) {
    super(message);
    this.name = "MetaApiError";
  }
}

function apiBase() {
  const token = getMetaSystemUserToken();
  if (!token) throw new MetaApiError("META_SYSTEM_USER_TOKEN no configurado", 503);
  return { token, version: getMetaApiVersion() };
}

export type GraphPage<T> = {
  data?: T[];
  paging?: { next?: string };
  error?: { message: string; code?: number; error_subcode?: number };
};

export async function graphFetch<T>(url: string, attempt = 0): Promise<GraphPage<T>> {
  const res = await fetch(url, { cache: "no-store" });
  const body = (await res.json().catch(() => ({}))) as GraphPage<T>;

  if (!res.ok || body.error) {
    const code = body.error?.code;
    const msg = body.error?.message || `Meta API error (${res.status})`;
    const isHardRateLimit =
      code === 4 ||
      code === 17 ||
      code === 80004 ||
      /user request limit reached/i.test(msg);
    if (!isHardRateLimit && (res.status === 429 || code === 32) && attempt < 1) {
      await new Promise((r) => setTimeout(r, 1500));
      return graphFetch(url, attempt + 1);
    }
    throw new MetaApiError(
      msg,
      res.status,
      code,
      body.error?.error_subcode,
    );
  }
  return body;
}

export function graphUrl(path: string, params: Record<string, string> = {}): string {
  const { token, version } = apiBase();
  const url = new URL(`${GRAPH}/${version}/${path.replace(/^\//, "")}`);
  url.searchParams.set("access_token", token);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return url.toString();
}

export async function listMetaAdAccounts(): Promise<MetaAdAccountRow[]> {
  const { listMetaAdAccountsUnion } = await import("@/lib/meta/accountGraph");
  return listMetaAdAccountsUnion();
}

export async function graphFetchAllPages<T>(
  initialUrl: string,
  maxPages = 80,
): Promise<T[]> {
  const rows: T[] = [];
  let next: string | undefined = initialUrl;
  for (let i = 0; i < maxPages && next; i++) {
    const page: GraphPage<T> = await graphFetch<T>(next);
    rows.push(...(page.data ?? []));
    next = page.paging?.next;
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
} {
  if (!actions?.length) {
    return { results: 0, conversions: 0, purchases: 0, leads: 0, messages: 0 };
  }

  const purchases = parseCanonicalPurchaseCount(actions);
  const leads = parseCanonicalLeadCount(actions);
  const messages = parseMessagingConversations(actions);
  const conversions = purchases + leads;

  let results = pickCanonicalActionValue(actions, META_RESULTS_ACTION_PRIORITY);
  if (!results && conversions > 0) results = conversions;

  return { results, conversions, purchases, leads, messages };
}