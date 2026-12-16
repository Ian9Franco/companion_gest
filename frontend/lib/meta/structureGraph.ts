import { graphFetchAllPages, graphUrl } from "@/lib/meta/graph";
import type { ClientAd, ClientAdFormat, ClientAdSet } from "@/lib/types";

export type MetaCampaignRow = {
  id: string;
  name?: string;
  status?: string;
  effective_status?: string;
  objective?: string;
  daily_budget?: string;
  lifetime_budget?: string;
  start_time?: string;
  stop_time?: string;
};

export type MetaAdSetRow = {
  id: string;
  name?: string;
  campaign_id?: string;
  status?: string;
  effective_status?: string;
  daily_budget?: string;
  lifetime_budget?: string;
  targeting?: {
    age_min?: number;
    age_max?: number;
    genders?: number[];
    geo_locations?: { cities?: { name: string }[]; countries?: string[] };
  };
};

export type MetaCreativeRow = {
  id?: string;
  title?: string;
  body?: string;
  call_to_action_type?: string;
  object_type?: string;
  object_story_spec?: {
    link_data?: { link?: string; message?: string; name?: string; child_attachments?: unknown[] };
    video_data?: { message?: string; title?: string };
  };
};

export type MetaAdRow = {
  id: string;
  name?: string;
  status?: string;
  effective_status?: string;
  adset_id?: string;
  creative?: MetaCreativeRow;
};

export type MetaEntityInsightRow = {
  campaign_id?: string;
  adset_id?: string;
  ad_id?: string;
  date_start: string;
  date_stop: string;
  spend?: string;
  impressions?: string;
  clicks?: string;
  ctr?: string;
  actions?: { action_type: string; value: string }[];
  action_values?: { action_type: string; value: string }[];
  purchase_roas?: { action_type: string; value: string }[];
};

export type AggregatedInsights = {
  spend: number;
  impressions: number;
  clicks: number;
  purchases: number;
  roas: number | null;
};

const ENTITY_FILTER = JSON.stringify([
  { field: "effective_status", operator: "IN", value: ["ACTIVE", "PAUSED", "ARCHIVED", "IN_PROCESS"] },
]);

function actId(adAccountId: string): string {
  return adAccountId.startsWith("act_") ? adAccountId : `act_${adAccountId}`;
}

export async function fetchMetaCampaigns(adAccountId: string): Promise<MetaCampaignRow[]> {
  const url = graphUrl(`${actId(adAccountId)}/campaigns`, {
    fields: "id,name,status,effective_status,objective,daily_budget,lifetime_budget,start_time,stop_time",
    filtering: ENTITY_FILTER,
    limit: "100",
  });
  return graphFetchAllPages<MetaCampaignRow>(url);
}

export async function fetchMetaAdSets(adAccountId: string): Promise<MetaAdSetRow[]> {
  const url = graphUrl(`${actId(adAccountId)}/adsets`, {
    fields:
      "id,name,campaign_id,status,effective_status,daily_budget,lifetime_budget,targeting{age_min,age_max,genders,geo_locations}",
    filtering: ENTITY_FILTER,
    limit: "100",
  });
  return graphFetchAllPages<MetaAdSetRow>(url);
}

export async function fetchMetaAds(adAccountId: string): Promise<MetaAdRow[]> {
  const url = graphUrl(`${actId(adAccountId)}/ads`, {
    fields:
      "id,name,status,effective_status,adset_id,creative{id,title,body,call_to_action_type,object_type,object_story_spec}",
    filtering: ENTITY_FILTER,
    limit: "100",
  });
  return graphFetchAllPages<MetaAdRow>(url);
}

export async function fetchInsightsAtLevel(
  adAccountId: string,
  level: "campaign" | "adset" | "ad",
  since: string,
  until: string,
  timeIncrement: "1" | "all_days" = "1",
): Promise<MetaEntityInsightRow[]> {
  const timeRange = JSON.stringify({ since, until });
  const idField = level === "campaign" ? "campaign_id" : level === "adset" ? "adset_id" : "ad_id";
  const url = graphUrl(`${actId(adAccountId)}/insights`, {
    level,
    fields: `${idField},spend,impressions,clicks,ctr,actions,action_values,purchase_roas,date_start,date_stop`,
    time_increment: timeIncrement,
    time_range: timeRange,
    limit: "100",
  });
  return graphFetchAllPages<MetaEntityInsightRow>(url);
}

export function parsePurchasesFromActions(
  actions: { action_type: string; value: string }[] | undefined,
): number {
  if (!actions?.length) return 0;
  let total = 0;
  for (const a of actions) {
    if (
      a.action_type === "purchase" ||
      a.action_type === "omni_purchase" ||
      a.action_type.includes("fb_pixel_purchase")
    ) {
      total += Number(a.value) || 0;
    }
  }
  return total;
}

export function parseRoas(
  purchaseRoas: { action_type: string; value: string }[] | undefined,
): number | null {
  if (!purchaseRoas?.length) return null;
  const hit = purchaseRoas.find((r) => r.action_type.includes("purchase")) ?? purchaseRoas[0];
  const v = Number(hit?.value);
  return Number.isFinite(v) && v > 0 ? v : null;
}

export function aggregateInsightRows(rows: MetaEntityInsightRow[]): AggregatedInsights {
  let spend = 0;
  let impressions = 0;
  let clicks = 0;
  let purchases = 0;
  let roasSum = 0;
  let roasWeight = 0;

  for (const row of rows) {
    const rowSpend = Number(row.spend ?? 0);
    spend += rowSpend;
    impressions += Number(row.impressions ?? 0);
    clicks += Number(row.clicks ?? 0);
    purchases += parsePurchasesFromActions(row.actions);
    const roas = parseRoas(row.purchase_roas);
    if (roas != null && rowSpend > 0) {
      roasSum += roas * rowSpend;
      roasWeight += rowSpend;
    }
  }

  const roas = roasWeight > 0 ? roasSum / roasWeight : null;
  return { spend, impressions, clicks, purchases, roas };
}

export function ctrFromAgg(agg: AggregatedInsights): number {
  if (agg.impressions <= 0) return 0;
  return (agg.clicks / agg.impressions) * 100;
}

export function formatMetaMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency: currency || "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `$${amount.toFixed(2)}`;
  }
}

export function formatMetaBudgetCents(cents: string | undefined, currency: string): string | undefined {
  if (!cents) return undefined;
  const n = Number(cents);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return `${formatMetaMoney(n / 100, currency)}/día`;
}

export function metaStartDate(iso: string | undefined): string | undefined {
  if (!iso) return undefined;
  return iso.slice(0, 10);
}

export function summarizeTargeting(t?: MetaAdSetRow["targeting"]): string | undefined {
  if (!t) return undefined;
  const parts: string[] = [];
  if (t.age_min || t.age_max) {
    parts.push(`${t.age_min ?? "?"}-${t.age_max ?? "65+"} años`);
  }
  const cities = t.geo_locations?.cities?.map((c) => c.name).filter(Boolean);
  if (cities?.length) parts.push(cities.slice(0, 3).join(", "));
  else if (t.geo_locations?.countries?.length) {
    parts.push(t.geo_locations.countries.join(", "));
  }
  return parts.length ? parts.join(" · ") : undefined;
}

export function mapMetaObjective(objective?: string): string {
  const key = (objective ?? "").toUpperCase();
  if (key.includes("SALE") || key.includes("CONVERSION")) return "Ventas / Conversiones";
  if (key.includes("MESSAGE")) return "Mensajes (WhatsApp / IG)";
  if (key.includes("TRAFFIC") || key.includes("LINK_CLICK")) return "Tráfico";
  if (key.includes("LEAD")) return "Clientes potenciales (Leads)";
  if (key.includes("AWARENESS") || key.includes("REACH")) return "Reconocimiento";
  if (key.includes("ENGAGEMENT")) return "Interacción";
  return objective ? objective.replace(/_/g, " ") : "Ventas / Conversiones";
}

export function mapMetaCampaignStatus(effective?: string, status?: string): "activa" | "pausada" {
  const s = (effective || status || "").toUpperCase();
  if (s === "ACTIVE") return "activa";
  return "pausada";
}

export function mapMetaAdStatus(effective?: string): ClientAd["status"] {
  const s = (effective ?? "").toUpperCase();
  if (s === "ACTIVE") return "activo";
  if (s === "PAUSED") return "pausado";
  return "borrador";
}

export function mapMetaAdSetStatus(effective?: string): ClientAdSet["status"] {
  const s = (effective ?? "").toUpperCase();
  return s === "ACTIVE" ? "activo" : "pausado";
}

export function mapMetaAdFormat(creative?: MetaCreativeRow): ClientAdFormat {
  const objectType = (creative?.object_type ?? "").toUpperCase();
  if (objectType.includes("VIDEO")) return "Video";
  if (creative?.object_story_spec?.video_data) return "Video";
  const children = creative?.object_story_spec?.link_data?.child_attachments;
  if (Array.isArray(children) && children.length > 1) return "Carrusel";
  if (objectType.includes("CATALOG") || objectType.includes("PRODUCT")) return "Catálogo";
  return "Imagen";
}

export function mapMetaCta(type?: string): string {
  const t = (type ?? "").toUpperCase();
  const map: Record<string, string> = {
    SHOP_NOW: "Comprar",
    BUY_NOW: "Comprar",
    LEARN_MORE: "Más información",
    SIGN_UP: "Registrarse",
    CONTACT_US: "Contactar",
    SEND_MESSAGE: "Enviar mensaje",
    WHATSAPP_MESSAGE: "WhatsApp",
    GET_OFFER: "Obtener oferta",
  };
  return map[t] ?? (type ? type.replace(/_/g, " ") : "Comprar");
}

export function extractCreativeCopy(creative?: MetaCreativeRow): {
  headline: string;
  primaryText: string;
  url: string;
} {
  const link = creative?.object_story_spec?.link_data;
  const video = creative?.object_story_spec?.video_data;
  return {
    headline: creative?.title || link?.name || video?.title || "",
    primaryText: creative?.body || link?.message || video?.message || "",
    url: link?.link || "",
  };
}

export function formatInsightPeriodLabel(since: string, until: string): string {
  if (since.slice(0, 7) === until.slice(0, 7)) {
    const d1 = Number(since.slice(8, 10));
    const d2 = Number(until.slice(8, 10));
    const mon = new Date(since + "T12:00:00Z").toLocaleString("es-AR", {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
    return `${d1}-${d2} ${mon}`;
  }
  const fmt = (iso: string) => {
    const d = new Date(iso + "T12:00:00Z");
    const day = d.getUTCDate();
    const mon = d.toLocaleString("es-AR", { month: "short", timeZone: "UTC" });
    return `${day} ${mon} ${d.getUTCFullYear()}`;
  };
  return `${fmt(since)} · ${fmt(until)}`;
}

export function groupInsightsByEntity(
  rows: MetaEntityInsightRow[],
  idKey: "campaign_id" | "adset_id" | "ad_id",
): Map<string, MetaEntityInsightRow[]> {
  const map = new Map<string, MetaEntityInsightRow[]>();
  for (const row of rows) {
    const id = row[idKey];
    if (!id) continue;
    const list = map.get(id) ?? [];
    list.push(row);
    map.set(id, list);
  }
  return map;
}