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

export function parsePurchaseValueFromActionValues(
  actionValues: { action_type: string; value: string }[] | undefined,
): number {
  if (!actionValues?.length) return 0;
  let total = 0;
  for (const a of actionValues) {
    if (
      a.action_type === "purchase" ||
      a.action_type === "omni_purchase" ||
      a.action_type.includes("purchase")
    ) {
      total += Number(a.value) || 0;
    }
  }
  return total;
}

export function parseRoasFromInsight(
  purchaseRoas: { action_type: string; value: string }[] | undefined,
): number | null {
  if (!purchaseRoas?.length) return null;
  const hit = purchaseRoas.find((r) => r.action_type.includes("purchase")) ?? purchaseRoas[0];
  const v = Number(hit?.value);
  return Number.isFinite(v) && v > 0 ? v : null;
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
  actions: { action_type: string; value: string }[] | undefined,
): { results: number; conversions: number } {
  if (!actions?.length) return { results: 0, conversions: 0 };
  const priority = [
    "purchase",
    "omni_purchase",
    "offsite_conversion.fb_pixel_purchase",
    "lead",
    "offsite_conversion.fb_pixel_lead",
    "onsite_conversion.messaging_conversation_started_7d",
    "link_click",
  ];
  let results = 0;
  let conversions = 0;
  for (const a of actions) {
    const n = Number(a.value);
    if (!Number.isFinite(n)) continue;
    if (a.action_type.includes("purchase") || a.action_type === "lead") {
      conversions += n;
    }
  }
  for (const key of priority) {
    const hit = actions.find((a) => a.action_type === key || a.action_type.includes(key));
    if (hit) {
      results = Number(hit.value) || 0;
      break;
    }
  }
  if (!results && conversions) results = conversions;
  return { results, conversions };
}