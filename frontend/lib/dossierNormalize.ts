import type {
  ClientContact,
  ClientDossier,
  ClientPlatformLink,
  ClientServiceItem,
  ClientWebsiteLink,
} from "@/lib/types";

function linkId(prefix: string, index: number): string {
  return `${prefix}_${index}`;
}

/** Quita enlaces legacy sin URL (ej. socialLinks solo con `platform: "Brevo"`). */
export function normalizeWebsiteLinks(raw: unknown): ClientWebsiteLink[] {
  if (!Array.isArray(raw)) return [];
  const out: ClientWebsiteLink[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const entry = raw[i];
    if (typeof entry === "string") {
      const url = entry.trim();
      if (!url) continue;
      out.push({ id: linkId("web", i), label: "Sitio web", url });
      continue;
    }
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Partial<ClientWebsiteLink>;
    const url = typeof row.url === "string" ? row.url.trim() : "";
    if (!url) continue;
    out.push({
      id: typeof row.id === "string" && row.id ? row.id : linkId("web", i),
      label: typeof row.label === "string" && row.label.trim() ? row.label.trim() : "Sitio web",
      url,
    });
  }
  return out;
}

export function normalizeSocialLinks(raw: unknown): ClientPlatformLink[] {
  if (!Array.isArray(raw)) return [];
  const out: ClientPlatformLink[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const entry = raw[i];
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Partial<ClientPlatformLink>;
    const url = typeof row.url === "string" ? row.url.trim() : "";
    if (!url) continue;
    out.push({
      id: typeof row.id === "string" && row.id ? row.id : linkId("soc", i),
      platform:
        typeof row.platform === "string" && row.platform.trim()
          ? row.platform.trim()
          : "Otra plataforma",
      label: typeof row.label === "string" && row.label.trim() ? row.label.trim() : undefined,
      url,
    });
  }
  return out;
}

export function normalizeContacts(raw: unknown): ClientContact[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((c) => c && typeof c === "object")
    .map((c, i) => {
      const row = c as Partial<ClientContact>;
      return {
        id: typeof row.id === "string" && row.id ? row.id : linkId("ct", i),
        label: String(row.label ?? "Contacto"),
        phone: row.phone != null ? String(row.phone) : "",
        email: row.email != null ? String(row.email) : undefined,
      };
    });
}

export function normalizeServices(raw: unknown): ClientServiceItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((s) => s && typeof s === "object")
    .map((s) => {
      const row = s as ClientServiceItem;
      const parsed =
        typeof row.monthlyRate === "number"
          ? row.monthlyRate
          : typeof row.monthlyRate === "string"
            ? Number(String(row.monthlyRate).replace(/[^\d.,-]/g, "").replace(",", "."))
            : NaN;
      const monthlyRate = Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
      return { ...row, monthlyRate };
    });
}

export function dossierHref(raw: unknown): string | null {
  const url = typeof raw === "string" ? raw.trim() : "";
  if (!url) return null;
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

export function formatDossierMoney(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value.toLocaleString("es-AR");
  }
  if (typeof value === "string" && value.trim()) {
    const n = Number(value.replace(/[^\d.,-]/g, "").replace(",", "."));
    if (Number.isFinite(n)) return n.toLocaleString("es-AR");
  }
  return null;
}

/** Normaliza campos de array del dossier que en Fanger suelen venir incompletos. */
export function patchDossierFields(raw: Partial<ClientDossier>): Partial<ClientDossier> {
  return {
    ...raw,
    contacts: normalizeContacts(raw.contacts),
    locations: Array.isArray(raw.locations)
      ? raw.locations.map((l) => String(l)).filter(Boolean)
      : [],
    websites: normalizeWebsiteLinks(raw.websites),
    socialLinks: normalizeSocialLinks(raw.socialLinks),
    services: normalizeServices(raw.services),
  };
}