export function campaignObjectiveBadgeClass(objective: string): string {
  const o = objective.toLowerCase();
  if (o.includes("venta") || o.includes("sales") || o.includes("convers")) {
    return "meta-objective-badge meta-objective-badge--sales";
  }
  if (o.includes("traf") || o.includes("tráf") || o.includes("traffic")) {
    return "meta-objective-badge meta-objective-badge--traffic";
  }
  if (o.includes("interacc") || o.includes("engag") || o.includes("mensaj") || o.includes("messag")) {
    return "meta-objective-badge meta-objective-badge--engagement";
  }
  if (o.includes("lead") || o.includes("potencial") || o.includes("form")) {
    return "meta-objective-badge meta-objective-badge--leads";
  }
  return "meta-objective-badge meta-objective-badge--default";
}

export function makeId(prefix: string): string {
  return `${prefix}_${
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10)
  }`;
}

export const OBJECTIVES = [
  "Ventas / Conversiones",
  "Mensajes (WhatsApp / IG)",
  "Tráfico",
  "Clientes potenciales (Leads)",
  "Reconocimiento",
  "Interacción",
];

export function formatSyncedLabel(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString("es-AR", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function formatCreatedDate(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("es-AR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export const META_NEW_ENTITY_SURFACE =
  "bg-emerald-500/[0.07] border-emerald-500/30";

export const TEMPLATE_SOURCE_LABEL: Record<"whatsapp" | "instagram" | "messenger", string> = {
  whatsapp: "WhatsApp",
  instagram: "IG",
  messenger: "Messenger",
};

export type RemoteTemplateFlow = {
  id?: string;
  name?: string;
  welcome_message_sequence?:
    | {
        text?: string;
        message_text?: string;
        ice_breakers?: Array<{ question?: string; title?: string } | string>;
      }
    | string;
};

export function extractFlowDetails(flow: RemoteTemplateFlow): {
  name?: string;
  text?: string;
  iceBreakers: string[];
} {
  const seq = flow.welcome_message_sequence;
  let text: string | undefined;
  const iceBreakers: string[] = [];

  if (typeof seq === "string") {
    text = seq;
  } else if (seq && typeof seq === "object") {
    text = seq.text ?? seq.message_text;
    if (Array.isArray(seq.ice_breakers)) {
      for (const item of seq.ice_breakers) {
        if (typeof item === "string" && item.trim()) iceBreakers.push(item.trim());
        else if (item && typeof item === "object") {
          const q = item.question ?? item.title;
          if (q && q.trim()) iceBreakers.push(q.trim());
        }
      }
    }
  }

  return { name: flow.name, text, iceBreakers };
}
