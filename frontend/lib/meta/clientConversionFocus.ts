import type { Client } from "@/lib/types";

export type ClientConversionFocusKey =
  | "ecommerce"
  | "leads"
  | "reservas"
  | "contacto"
  | "trafico";

export type ClientConversionFocus = {
  key: ClientConversionFocusKey;
  label: string;
  shortLabel: string;
  accent: string;
  /** Razón breve mostrada en tooltip para explicar la detección automática. */
  reason: string;
  /** Orden sugerido de métricas para el gráfico diario. */
  preferredMetrics: Array<
    "spend" | "purchases" | "messages" | "leads" | "results" | "clicks" | "impressions" | "reach"
  >;
};

export interface ConversionSignals {
  purchases: number;
  leads: number;
  messages: number;
  roas: number | null;
  purchaseValue: number;
}

const FOCUS_META: Record<ClientConversionFocusKey, Omit<ClientConversionFocus, "reason">> = {
  ecommerce: {
    key: "ecommerce",
    label: "E-commerce / Ventas web",
    shortLabel: "E-commerce",
    accent: "#22C55E",
    preferredMetrics: ["spend", "purchases", "clicks", "impressions", "reach"],
  },
  leads: {
    key: "leads",
    label: "Sitio web / Formularios",
    shortLabel: "Formularios",
    accent: "#F59E0B",
    preferredMetrics: ["spend", "leads", "clicks", "impressions", "reach"],
  },
  reservas: {
    key: "reservas",
    label: "Reservas / Eventos",
    shortLabel: "Reservas",
    accent: "#8B5CF6",
    preferredMetrics: ["spend", "messages", "purchases", "clicks", "impressions", "reach"],
  },
  contacto: {
    key: "contacto",
    label: "Contacto / Mensajes",
    shortLabel: "Contacto",
    accent: "#8B5CF6",
    preferredMetrics: ["spend", "messages", "leads", "clicks", "impressions", "reach"],
  },
  trafico: {
    key: "trafico",
    label: "Tráfico / Alcance",
    shortLabel: "Tráfico",
    accent: "#0EA5E9",
    preferredMetrics: ["spend", "clicks", "impressions", "reach", "results"],
  },
};

/**
 * Identifica de forma inteligente el enfoque principal de conversión de un cliente
 * a partir de integraciones (Tiendanube, catálogo), rubro, objetivos de campaña y KPIs reales.
 */
export function detectClientConversionFocus(
  client: Pick<Client, "name" | "industryCategory" | "websiteUrl" | "dossier">,
  signals: ConversionSignals,
): ClientConversionFocus {
  const dossier = client.dossier;
  const industry = (client.industryCategory ?? "").toLowerCase();
  const name = (client.name ?? "").toLowerCase();
  const campaigns = dossier?.activeCampaigns ?? [];
  const objectives = campaigns.map((c) => (c.objective ?? "").toLowerCase()).join(" ");
  const campNames = campaigns.map((c) => (c.name ?? "").toLowerCase()).join(" ");
  const combinedText = `${name} ${industry} ${objectives} ${campNames}`;

  const hasTiendanube = Boolean(dossier?.integrations?.tiendanubeStoreId?.trim());
  const hasCatalog = Boolean(dossier?.integrations?.catalogId?.trim());
  const isEcommerceIndustry =
    /e-?commerce|tienda|indumentaria|shop|store|retail|moda|calzado/.test(industry);
  const isReservationIndustry =
    /gastronom|restauran|bar\b|club|disco|boliche|hotel|cabañ|turism|evento|turno|reserva/.test(
      combinedText,
    );
  const isLeadIndustry =
    /propiedad|inmobiliar|salud|clínic|clinic|arquitect|fintech|educac|seguro|b2b|estudio/.test(
      industry,
    );

  // 1. E-commerce fuerte: Tiendanube, catálogo, ROAS positivo o ventas dominantes.
  if (
    hasTiendanube ||
    (isEcommerceIndustry && (signals.purchases > 0 || (signals.roas ?? 0) > 0 || hasCatalog)) ||
    ((signals.roas ?? 0) > 0 && signals.purchases >= Math.max(1, signals.leads) && !isReservationIndustry)
  ) {
    const reasons: string[] = [];
    if (hasTiendanube) reasons.push("Tiendanube vinculado");
    if (hasCatalog) reasons.push("Catálogo Meta");
    if (signals.purchases > 0) reasons.push("Compras registradas");
    if ((signals.roas ?? 0) > 0) reasons.push("ROAS medido");
    if (isEcommerceIndustry) reasons.push(`Rubro ${client.industryCategory}`);
    return {
      ...FOCUS_META.ecommerce,
      reason: reasons.join(" · ") || "Orientado a ventas y ROAS",
    };
  }

  // 2. Sitio web / Formularios (Leads)
  if (
    (signals.leads > 0 && signals.leads >= signals.messages && signals.leads >= signals.purchases) ||
    (/lead|form|potencial/.test(objectives) && signals.messages === 0) ||
    (isLeadIndustry && signals.purchases === 0 && signals.messages === 0)
  ) {
    const reasons: string[] = [];
    if (signals.leads > 0) reasons.push("Leads / formularios activos");
    if (/lead|form|potencial/.test(objectives)) reasons.push("Campañas de clientes potenciales");
    if (isLeadIndustry) reasons.push(`Rubro ${client.industryCategory}`);
    return {
      ...FOCUS_META.leads,
      reason: reasons.join(" · ") || "Orientado a formularios y CPL",
    };
  }

  // 3. Reservas / Eventos (gastronomía, clubs, hoteles, turnos)
  if (isReservationIndustry && (signals.messages > 0 || signals.purchases > 0 || /msg|mensaj|reserva|mesa/.test(combinedText))) {
    return {
      ...FOCUS_META.reservas,
      reason: `Rubro ${client.industryCategory} · orientado a reservas/mensajes`,
    };
  }

  // 4. Contacto / Mensajes (WhatsApp / IG)
  if (signals.messages > 0 || /mensaj|msg|whatsapp|convers/.test(objectives)) {
    return {
      ...FOCUS_META.contacto,
      reason: signals.messages > 0 ? "Conversaciones / mensajes registrados" : "Campañas de mensajes",
    };
  }

  // 5. Fallback E-commerce por rubro aunque aún no haya ventas en la ventana
  if (isEcommerceIndustry) {
    return {
      ...FOCUS_META.ecommerce,
      reason: `Rubro ${client.industryCategory}`,
    };
  }

  // 6. Tráfico / Alcance
  return {
    ...FOCUS_META.trafico,
    reason: "Sin conversiones directas en la ventana seleccionada",
  };
}
