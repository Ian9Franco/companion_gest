import { graphFetchAllPagesForAccount } from "@/lib/meta/accountGraph";
import {
  normalizeActId,
  parseCanonicalLeadCount,
  parseCanonicalPurchaseCount,
  parseLandingPageViews,
  parseLinkClicks,
  parseMessagingConversations,
  parsePurchaseValueFromActionValues,
} from "@/lib/meta/graph";
import type {
  ClientAd,
  ClientAdFormat,
  ClientAdMessageTemplate,
  ClientAdSet,
} from "@/lib/types";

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
  created_time?: string;
};

export type MetaAdSetRow = {
  id: string;
  name?: string;
  campaign_id?: string;
  status?: string;
  effective_status?: string;
  daily_budget?: string;
  lifetime_budget?: string;
  created_time?: string;
  targeting?: {
    age_min?: number;
    age_max?: number;
    genders?: number[];
    geo_locations?: { cities?: { name: string }[]; countries?: string[] };
  };
};

type MetaStoryCallToAction = {
  type?: string;
  value?: {
    app_destination?: string;
    whatsapp_number?: string;
    link?: string;
    message?: string;
  };
};

export type MetaCreativeRow = {
  id?: string;
  thumbnail_url?: string;
  image_url?: string;
  title?: string;
  body?: string;
  call_to_action_type?: string;
  object_type?: string;
  effective_object_story_id?: string;
  asset_feed_spec?: Record<string, unknown>;
  object_story_spec?: {
    page_welcome_message?: unknown;
    link_data?: {
      link?: string;
      message?: string;
      name?: string;
      picture?: string;
      image_hash?: string;
      child_attachments?: Array<{
        page_welcome_message?: unknown;
        call_to_action?: MetaStoryCallToAction;
      }>;
      page_welcome_message?: unknown;
      call_to_action?: MetaStoryCallToAction;
    };
    video_data?: {
      video_id?: string;
      image_url?: string;
      message?: string;
      title?: string;
      page_welcome_message?: unknown;
      call_to_action?: MetaStoryCallToAction;
    };
    template_data?: {
      message?: string;
      name?: string;
      page_welcome_message?: unknown;
      call_to_action?: MetaStoryCallToAction;
    };
  };
};

export type MetaAdRow = {
  id: string;
  name?: string;
  status?: string;
  effective_status?: string;
  adset_id?: string;
  created_time?: string;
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
  frequency?: string;
};

export type AggregatedInsights = {
  spend: number;
  impressions: number;
  clicks: number;
  linkClicks: number;
  landingPageViews: number;
  purchases: number;
  messages: number;
  leads: number;
  roas: number | null;
};

const STRUCTURE_AD_STATUS_VALUES = [
  "ACTIVE",
  "DISAPPROVED",
  "WITH_ISSUES",
  "PENDING_REVIEW",
];

const ADS_STRUCTURE_FILTER = JSON.stringify([
  { field: "effective_status", operator: "IN", value: STRUCTURE_AD_STATUS_VALUES },
]);

const ALERT_AD_STATUSES = new Set(["DISAPPROVED", "WITH_ISSUES", "PENDING_REVIEW"]);

const CAMPAIGN_FIELDS =
  "id,name,status,effective_status,objective,daily_budget,lifetime_budget,start_time,stop_time,created_time";
const ADSET_FIELDS =
  "id,name,campaign_id,status,effective_status,daily_budget,lifetime_budget,created_time,targeting{age_min,age_max,genders,geo_locations}";
const AD_FIELDS =
  "id,name,status,effective_status,adset_id,created_time,creative{id,thumbnail_url,image_url,title,body,call_to_action_type,object_type,effective_object_story_id,asset_feed_spec,object_story_spec}";

function actPath(adAccountId: string, sub: string): string {
  return `${normalizeActId(adAccountId)}/${sub}`;
}

async function fetchByIdFilter<T>(
  adAccountId: string,
  edge: "campaigns" | "adsets",
  fields: string,
  ids: string[],
): Promise<T[]> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return [];
  const rows: T[] = [];
  const chunkSize = 40;
  for (let i = 0; i < unique.length; i += chunkSize) {
    const chunk = unique.slice(i, i + chunkSize);
    const filtering = JSON.stringify([{ field: "id", operator: "IN", value: chunk }]);
    const batch = await graphFetchAllPagesForAccount<T>(adAccountId, actPath(adAccountId, edge), {
      fields,
      filtering,
      limit: "100",
    });
    rows.push(...batch);
  }
  return rows;
}

export function partitionStructureAds(allAds: MetaAdRow[]): {
  activeAds: MetaAdRow[];
  alertAds: MetaAdRow[];
} {
  const activeAds: MetaAdRow[] = [];
  const alertAds: MetaAdRow[] = [];
  for (const row of allAds) {
    const st = (row.effective_status ?? row.status ?? "").toUpperCase();
    if (st === "ACTIVE") activeAds.push(row);
    else if (ALERT_AD_STATUSES.has(st)) alertAds.push(row);
  }
  return { activeAds, alertAds };
}

export async function fetchMetaAdsForStructure(adAccountId: string): Promise<MetaAdRow[]> {
  return graphFetchAllPagesForAccount<MetaAdRow>(adAccountId, actPath(adAccountId, "ads"), {
    fields: AD_FIELDS,
    filtering: ADS_STRUCTURE_FILTER,
    limit: "100",
  });
}

/** Active ads plus parent ad sets / campaigns (even if parent is not ACTIVE). */
export async function fetchActiveMetaStructure(adAccountId: string): Promise<{
  campaigns: MetaCampaignRow[];
  adSets: MetaAdSetRow[];
  ads: MetaAdRow[];
  alertAds: MetaAdRow[];
}> {
  const allAds = await fetchMetaAdsForStructure(adAccountId);
  const { activeAds: ads, alertAds } = partitionStructureAds(allAds);
  const adSetIds = [...new Set(ads.map((a) => a.adset_id).filter(Boolean) as string[])];
  const adSets = await fetchByIdFilter<MetaAdSetRow>(adAccountId, "adsets", ADSET_FIELDS, adSetIds);
  const campaignIds = [...new Set(adSets.map((s) => s.campaign_id).filter(Boolean) as string[])];
  const campaigns = await fetchByIdFilter<MetaCampaignRow>(
    adAccountId,
    "campaigns",
    CAMPAIGN_FIELDS,
    campaignIds,
  );
  return { campaigns, adSets, ads, alertAds };
}

export async function fetchInsightsAtLevel(
  adAccountId: string,
  level: "campaign" | "adset" | "ad",
  since: string,
  until: string,
  timeIncrement: "1" | "all_days" = "1",
  options?: { activeAdIds?: Set<string> },
): Promise<MetaEntityInsightRow[]> {
  const timeRange = JSON.stringify({ since, until });
  const idField =
    level === "campaign"
      ? "campaign_id"
      : level === "adset"
        ? "adset_id"
        : "campaign_id,ad_id";
  const rows = await graphFetchAllPagesForAccount<MetaEntityInsightRow>(
    adAccountId,
    actPath(adAccountId, "insights"),
    {
      level,
      fields: `${idField},spend,impressions,clicks,ctr,frequency,actions,action_values,purchase_roas,date_start,date_stop`,
      time_increment: timeIncrement,
      time_range: timeRange,
      limit: "100",
    },
  );
  if (level !== "ad" || !options?.activeAdIds?.size) return rows;
  // Conservar todos los anuncios activos O que tuvieron gasto (> 0) aunque estén pausados/archivados.
  return rows.filter(
    (r) => r.ad_id && (options.activeAdIds!.has(r.ad_id) || Number(r.spend ?? 0) > 0),
  );
}

export function parsePurchasesFromActions(
  actions: { action_type: string; value: string }[] | undefined,
): number {
  return parseCanonicalPurchaseCount(actions);
}

export function parseRoas(
  purchaseRoas: { action_type: string; value: string }[] | undefined,
): number | null {
  if (!purchaseRoas?.length) return null;
  for (const key of [
    "omni_purchase",
    "purchase",
    "offsite_conversion.fb_pixel_purchase",
    "onsite_web_purchase",
  ]) {
    const hit = purchaseRoas.find((r) => r.action_type === key);
    if (hit) {
      const v = Number(hit.value);
      if (Number.isFinite(v) && v > 0) return v;
    }
  }
  return null;
}

export function rollupAggregatedInsights(parts: AggregatedInsights[]): AggregatedInsights {
  const combined = aggregateInsightRows([]);
  for (const part of parts) {
    combined.spend += part.spend;
    combined.impressions += part.impressions;
    combined.clicks += part.clicks;
    combined.linkClicks += part.linkClicks;
    combined.landingPageViews += part.landingPageViews;
    combined.purchases += part.purchases;
    combined.messages += part.messages;
    combined.leads += part.leads;
  }
  let purchaseValue = 0;
  for (const part of parts) {
    if (part.roas != null && part.spend > 0) {
      purchaseValue += part.roas * part.spend;
    }
  }
  combined.roas =
    combined.spend > 0 && purchaseValue > 0 ? purchaseValue / combined.spend : null;
  return combined;
}

export function aggregateInsightRows(rows: MetaEntityInsightRow[]): AggregatedInsights {
  let spend = 0;
  let impressions = 0;
  let clicks = 0;
  let linkClicks = 0;
  let landingPageViews = 0;
  let purchases = 0;
  let messages = 0;
  let leads = 0;
  let purchaseValueAttributed = 0;

  for (const row of rows) {
    const rowSpend = Number(row.spend ?? 0);
    spend += rowSpend;
    impressions += Number(row.impressions ?? 0);
    clicks += Number(row.clicks ?? 0);
    linkClicks += parseLinkClicks(row.actions);
    landingPageViews += parseLandingPageViews(row.actions);
    purchases += parsePurchasesFromActions(row.actions);
    messages += parseMessagingConversations(row.actions);
    leads += parseCanonicalLeadCount(row.actions);
    const roas = parseRoas(row.purchase_roas);
    if (roas != null && rowSpend > 0) {
      purchaseValueAttributed += roas * rowSpend;
    } else {
      purchaseValueAttributed += parsePurchaseValueFromActionValues(row.action_values);
    }
  }

  const roas =
    spend > 0 && purchaseValueAttributed > 0 ? purchaseValueAttributed / spend : null;
  return {
    spend,
    impressions,
    clicks,
    linkClicks,
    landingPageViews,
    purchases,
    messages,
    leads,
    roas,
  };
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

function asRecord(v: unknown): Record<string, unknown> | null {
  if (!v) return null;
  if (typeof v === "string") {
    const trimmed = v.trim();
    if (!trimmed.startsWith("{")) return null;
    try {
      const parsed: unknown = JSON.parse(trimmed);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  if (typeof v === "object" && !Array.isArray(v)) {
    return v as Record<string, unknown>;
  }
  return null;
}

function asNonEmptyString(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const s = v.trim();
  return s ? s : undefined;
}

function findNestedStringByKeys(
  root: Record<string, unknown>,
  keys: string[],
  depth = 0,
): string | undefined {
  if (depth > 4) return undefined;
  for (const key of keys) {
    const val = root[key];
    if (typeof val === "string" && val.trim()) return val.trim();
    if (typeof val === "number") return String(val);
  }
  for (const val of Object.values(root)) {
    const rec = asRecord(val);
    if (!rec) continue;
    const found = findNestedStringByKeys(rec, keys, depth + 1);
    if (found) return found;
  }
  return undefined;
}

/**
 * Extrae la plantilla de mensaje (nombre/título, ID, texto de bienvenida y preguntas frecuentes)
 * desde `object_story_spec` sin realizar llamadas adicionales a Graph API.
 */
export function extractMessageTemplate(
  creative?: MetaCreativeRow,
): ClientAdMessageTemplate | undefined {
  const oss = creative?.object_story_spec;
  const link = oss?.link_data;
  const video = oss?.video_data;
  const tpl = oss?.template_data;
  const childWithWelcome = Array.isArray(link?.child_attachments)
    ? link.child_attachments.find((c) => Boolean(c?.page_welcome_message))
    : undefined;
  const childWithCtaWelcome = Array.isArray(link?.child_attachments)
    ? link.child_attachments.find((c) => {
        const val = asRecord(c?.call_to_action?.value);
        return Boolean(val?.page_welcome_message);
      })
    : undefined;
  const childWithCta = Array.isArray(link?.child_attachments)
    ? link.child_attachments.find((c) => Boolean(c?.call_to_action))
    : undefined;

  const ctaObj =
    link?.call_to_action ??
    video?.call_to_action ??
    tpl?.call_to_action ??
    childWithCtaWelcome?.call_to_action ??
    childWithCta?.call_to_action;

  const assetFeed = asRecord(creative?.asset_feed_spec);
  const assetFeedCtaWithWelcome = Array.isArray(assetFeed?.call_to_actions)
    ? assetFeed.call_to_actions.find((c) => {
        const rec = asRecord(c);
        const val = asRecord(rec?.value);
        return Boolean(val?.page_welcome_message);
      })
    : undefined;
  const assetFeedCtaValue = asRecord(asRecord(assetFeedCtaWithWelcome)?.value);
  const assetFeedAdditionalData = asRecord(assetFeed?.additional_data);

  const linkCtaValue = asRecord(link?.call_to_action?.value);
  const videoCtaValue = asRecord(video?.call_to_action?.value);
  const tplCtaValue = asRecord(tpl?.call_to_action?.value);
  const childCtaValue = asRecord(childWithCtaWelcome?.call_to_action?.value);

  const rawWelcome =
    link?.page_welcome_message ??
    video?.page_welcome_message ??
    tpl?.page_welcome_message ??
    linkCtaValue?.page_welcome_message ??
    videoCtaValue?.page_welcome_message ??
    tplCtaValue?.page_welcome_message ??
    childWithWelcome?.page_welcome_message ??
    childCtaValue?.page_welcome_message ??
    oss?.page_welcome_message ??
    assetFeedCtaValue?.page_welcome_message ??
    assetFeedAdditionalData?.page_welcome_message;
  const ctaType = (creative?.call_to_action_type ?? ctaObj?.type ?? "").toUpperCase();
  const appDest = (ctaObj?.value?.app_destination ?? "").toUpperCase();

  let source: ClientAdMessageTemplate["source"];
  if (ctaType.includes("WHATSAPP") || appDest.includes("WHATSAPP") || ctaObj?.value?.whatsapp_number) {
    source = "whatsapp";
  } else if (appDest.includes("INSTAGRAM")) {
    source = "instagram";
  } else if (appDest.includes("MESSENGER") || ctaType === "SEND_MESSAGE") {
    source = "messenger";
  }

  const parsedRoot = asRecord(rawWelcome);
  const parsed =
    parsedRoot &&
    (asRecord(parsedRoot.instagram_welcome_message) ??
      asRecord(parsedRoot.messenger_welcome_message) ??
      asRecord(parsedRoot.whatsapp_welcome_message) ??
      parsedRoot);
  let name: string | undefined;
  let id: string | undefined;
  let text: string | undefined;
  const iceBreakers: string[] = [];

  if (parsed) {
    name =
      findNestedStringByKeys(parsed, [
        "template_name",
        "welcome_message_template_name",
        "name",
        "title",
      ]) ??
      (parsedRoot
        ? findNestedStringByKeys(parsedRoot, [
            "template_name",
            "welcome_message_template_name",
            "name",
            "title",
          ])
        : undefined);

    id =
      findNestedStringByKeys(parsed, [
        "welcome_message_flow_id",
        "template_id",
        "message_template_id",
        "ice_breakers_template_id",
        "id",
      ]) ??
      (parsedRoot
        ? findNestedStringByKeys(parsedRoot, [
            "welcome_message_flow_id",
            "template_id",
            "message_template_id",
            "ice_breakers_template_id",
            "id",
          ])
        : undefined);

    const msg = asRecord(parsed.message);
    const greeting = asRecord(parsed.greeting);
    const visual = asRecord(parsed.visual_editor);
    const visualMsg = asRecord(visual?.message);
    const landing = asRecord(parsed.landing_screen_welcome_message);
    const landingText = asRecord(landing?.text_format);
    const landingMsg = asRecord(landingText?.message);
    const autofill = asRecord(parsed.autofill_message);

    text =
      asNonEmptyString(msg?.text) ??
      asNonEmptyString(visualMsg?.text) ??
      asNonEmptyString(landingMsg?.text) ??
      asNonEmptyString(greeting?.text) ??
      asNonEmptyString(autofill?.content) ??
      asNonEmptyString(parsed.text) ??
      asNonEmptyString(parsed.welcome_message) ??
      asNonEmptyString(parsed.greeting_text) ??
      asNonEmptyString(ctaObj?.value?.message);

    const rawSurface = (
      findNestedStringByKeys(parsed, ["media_type", "surface"]) ?? ""
    ).toUpperCase();
    if (!source) {
      if (rawSurface.includes("WHATSAPP")) source = "whatsapp";
      else if (rawSurface.includes("INSTAGRAM")) source = "instagram";
      else if (rawSurface.includes("MESSENGER")) source = "messenger";
    }

    const userEdit = asRecord(parsed.user_edit_data);
    const candidates = [
      parsed.ice_breakers,
      parsed.quick_replies,
      parsed.frequently_asked_questions,
      parsedRoot?.ice_breakers,
      parsedRoot?.quick_replies,
      msg?.quick_replies,
      msg?.ice_breakers,
      landingMsg?.ice_breakers,
      userEdit?.ice_breakers,
      userEdit?.quick_replies,
    ];
    for (const list of candidates) {
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        if (typeof item === "string" && item.trim()) {
          iceBreakers.push(item.trim());
          continue;
        }
        const rec = asRecord(item);
        const label =
          asNonEmptyString(rec?.title) ??
          asNonEmptyString(rec?.question) ??
          asNonEmptyString(rec?.text) ??
          asNonEmptyString(rec?.content);
        if (label) iceBreakers.push(label);
      }
    }
  } else if (typeof rawWelcome === "string" && rawWelcome.trim()) {
    text = rawWelcome.trim();
  } else if (ctaObj?.value?.message) {
    text = asNonEmptyString(ctaObj.value.message);
  }

  const uniqueIceBreakers = [...new Set(iceBreakers)].slice(0, 6);
  if (!name && !id && assetFeed) {
    // `additional_data` y `message_extensions` pueden contener referencias o textos de plantillas.
    if (assetFeedAdditionalData) {
      name = findNestedStringByKeys(assetFeedAdditionalData, [
        "template_name",
        "welcome_message_template_name",
        "name",
        "title",
      ]);
      id = findNestedStringByKeys(assetFeedAdditionalData, [
        "welcome_message_flow_id",
        "template_id",
        "message_template_id",
        "ice_breakers_template_id",
      ]);
      if (!text) {
        text = findNestedStringByKeys(assetFeedAdditionalData, [
          "text",
          "welcome_message",
          "greeting_text",
        ]);
      }
    }
    const msgExts = Array.isArray(assetFeed.message_extensions)
      ? assetFeed.message_extensions
      : [];
    for (const ext of msgExts) {
      const rec = asRecord(ext);
      if (!rec) continue;
      if (!name) {
        name = findNestedStringByKeys(rec, [
          "template_name",
          "welcome_message_template_name",
          "name",
          "title",
        ]);
      }
      if (!id) {
        id = findNestedStringByKeys(rec, [
          "welcome_message_flow_id",
          "template_id",
          "message_template_id",
          "ice_breakers_template_id",
          "id",
        ]);
      }
      if (!text) {
        text = findNestedStringByKeys(rec, [
          "text",
          "welcome_message",
          "greeting_text",
          "content",
        ]);
      }
    }
    if (!name) {
      name = findNestedStringByKeys(assetFeed, [
        "template_name",
        "welcome_message_template_name",
      ]);
    }
    if (!id) {
      id = findNestedStringByKeys(assetFeed, [
        "welcome_message_flow_id",
        "template_id",
        "message_template_id",
        "ice_breakers_template_id",
      ]);
    }
  }
  if (!name && !id && !text && uniqueIceBreakers.length === 0) return undefined;

  return {
    ...(name ? { name } : {}),
    ...(id ? { id } : {}),
    ...(text ? { text } : {}),
    ...(uniqueIceBreakers.length > 0 ? { iceBreakers: uniqueIceBreakers } : {}),
    ...(source ? { source } : {}),
  };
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