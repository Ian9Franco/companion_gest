"use client";

import React, { useRef, useState } from "react";
import { ExternalLink, Globe, Plus, Share2, Trash2 } from "lucide-react";
import {
  Client,
  ClientDossier,
  ClientPlatformLink,
  ClientWebsiteLink,
} from "@/lib/types";
import {
  formatDossierSocialsSnapshot,
  formatDossierWebsitesSnapshot,
} from "@/lib/dossierLinkHistory";

const PLATFORM_OPTIONS = [
  { id: "Instagram", bg: "var(--ui-accent-soft)", fg: "var(--ui-accent-ink)" },
  { id: "Facebook", bg: "#DBEAFE", fg: "#1E40AF" },
  { id: "LinkedIn", bg: "#E0F2FE", fg: "#075985" },
  { id: "TikTok", bg: "#F4F4F5", fg: "#18181B" },
  { id: "YouTube", bg: "#FEE2E2", fg: "#991B1B" },
  { id: "X / Twitter", bg: "#F4F4F5", fg: "#18181B" },
  { id: "Brevo", bg: "#DCFCE7", fg: "#166534" },
  { id: "Tokko Broker", bg: "#FEF3C7", fg: "#92400E" },
  { id: "Meta Business", bg: "#DBEAFE", fg: "#1D4ED8" },
  { id: "Google Ads", bg: "#FEF9C3", fg: "#854D0E" },
  { id: "Tiendanube", bg: "#E0E7FF", fg: "#3730A3" },
  { id: "Shopify", bg: "#DCFCE7", fg: "#14532D" },
  { id: "WordPress", bg: "#E0F2FE", fg: "#0C4A6E" },
  { id: "Google Drive", bg: "#FEF3C7", fg: "#78350F" },
  { id: "Otra plataforma", bg: "#F2EFE9", fg: "#44403C" },
] as const;

function normalizeHref(raw: string): string {
  const clean = raw.trim();
  if (!clean) return "";
  return /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
}

function makeLinkId(prefix: string): string {
  return `${prefix}_${
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10)
  }`;
}

interface ClientDigitalLinksPanelProps {
  client: Client;
  dossier: ClientDossier;
  onUpdateClientWebsite: (websiteUrl: string) => void;
  onUpdateDossier: (next: ClientDossier) => void;
  onRecordDiff?: (sectionLabel: string, prevText: string, nextText: string) => void;
}

/**
 * Gestión de múltiples sitios web, perfiles de redes sociales y plataformas
 * externas (IG, FB, LinkedIn, Brevo, Tokko, Meta Business, etc.) en la ficha del cliente.
 */
export function ClientDigitalLinksPanel({
  client,
  dossier,
  onUpdateClientWebsite,
  onUpdateDossier,
  onRecordDiff,
}: ClientDigitalLinksPanelProps) {
  const mainSiteSnapshotRef = useRef(client.websiteUrl ?? "");
  const [siteLabel, setSiteLabel] = useState("");
  const [siteUrl, setSiteUrl] = useState("");
  const [platform, setPlatform] = useState<string>("Instagram");
  const [platformLabel, setPlatformLabel] = useState("");
  const [platformUrl, setPlatformUrl] = useState("");

  const extraWebsites: ClientWebsiteLink[] = dossier.websites ?? [];
  const socialLinks: ClientPlatformLink[] = dossier.socialLinks ?? [];

  const handleAddWebsite = (e: React.FormEvent) => {
    e.preventDefault();
    const href = normalizeHref(siteUrl);
    if (!href) return;
    const item: ClientWebsiteLink = {
      id: makeLinkId("web"),
      label: siteLabel.trim() || "Sitio adicional",
      url: href,
    };
    const prev = formatDossierWebsitesSnapshot(client, dossier);
    const nextDossier = { ...dossier, websites: [...extraWebsites, item] };
    onUpdateDossier(nextDossier);
    onRecordDiff?.(
      "Resumen · Sitios web",
      prev,
      formatDossierWebsitesSnapshot(client, nextDossier),
    );
    setSiteLabel("");
    setSiteUrl("");
  };

  const handleRemoveWebsite = (id: string) => {
    const prev = formatDossierWebsitesSnapshot(client, dossier);
    const nextDossier = {
      ...dossier,
      websites: extraWebsites.filter((w) => w.id !== id),
    };
    onUpdateDossier(nextDossier);
    onRecordDiff?.(
      "Resumen · Sitios web",
      prev,
      formatDossierWebsitesSnapshot(client, nextDossier),
    );
  };

  const handleAddSocial = (e: React.FormEvent) => {
    e.preventDefault();
    const href = normalizeHref(platformUrl);
    if (!href) return;
    const item: ClientPlatformLink = {
      id: makeLinkId("soc"),
      platform,
      label: platformLabel.trim() || undefined,
      url: href,
    };
    const prev = formatDossierSocialsSnapshot(dossier);
    const nextDossier = { ...dossier, socialLinks: [...socialLinks, item] };
    onUpdateDossier(nextDossier);
    onRecordDiff?.(
      "Resumen · Redes y plataformas",
      prev,
      formatDossierSocialsSnapshot(nextDossier),
    );
    setPlatformLabel("");
    setPlatformUrl("");
  };

  const handleRemoveSocial = (id: string) => {
    const prev = formatDossierSocialsSnapshot(dossier);
    const nextDossier = {
      ...dossier,
      socialLinks: socialLinks.filter((s) => s.id !== id),
    };
    onUpdateDossier(nextDossier);
    onRecordDiff?.(
      "Resumen · Redes y plataformas",
      prev,
      formatDossierSocialsSnapshot(nextDossier),
    );
  };

  const commitMainWebsiteHistory = (nextUrl: string) => {
    const prev = mainSiteSnapshotRef.current;
    const normalized = nextUrl.trim();
    if (prev.trim() === normalized) return;
    onRecordDiff?.(
      "Resumen · Sitio web principal",
      prev.trim() ? `principal: ${prev.trim()}` : "(vacío)",
      normalized ? `principal: ${normalized}` : "(vacío)",
    );
    mainSiteSnapshotRef.current = normalized;
  };

  return (
    <div className="space-y-5">
      {/* Sitios Web (Principal + Múltiples adicionales) */}
      <div className="space-y-2.5">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#5C5A55] inline-flex items-center gap-1.5">
          <Globe className="w-3.5 h-3.5" /> Sitios Web del Cliente
        </h2>

        <div className="flex items-center gap-2">
          <input
            type="url"
            value={client.websiteUrl ?? ""}
            onFocus={() => {
              mainSiteSnapshotRef.current = client.websiteUrl ?? "";
            }}
            onChange={(e) => onUpdateClientWebsite(e.target.value)}
            onBlur={(e) => commitMainWebsiteHistory(e.target.value)}
            placeholder="Sitio principal (https://...)"
            className="flex-1 rounded-xl bg-[var(--bg-canvas)] border border-[#E6E2D8] px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#141413]"
          />
          {client.websiteUrl && (
            <a
              href={normalizeHref(client.websiteUrl)}
              target="_blank"
              rel="noreferrer"
              title="Abrir sitio principal"
              className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-canvas)] border border-[#E6E2D8] hover:border-[#141413] px-3 py-2 text-xs font-bold text-[#3B82F6] shrink-0"
            >
              <span>Abrir</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>

        {extraWebsites.length > 0 && (
          <div className="space-y-1.5">
            {extraWebsites.map((site) => (
              <div
                key={site.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-bold text-[#141413] truncate">{site.label}</p>
                  <p className="text-[11px] font-mono text-[#5C5A55] truncate">
                    {site.url}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <a
                    href={normalizeHref(site.url)}
                    target="_blank"
                    rel="noreferrer"
                    title={`Abrir ${site.label}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-white border border-[#E6E2D8] hover:border-[#141413] px-2.5 py-1 text-[11px] font-bold text-[#3B82F6]"
                  >
                    <span>Ir</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <button
                    type="button"
                    onClick={() => handleRemoveWebsite(site.id)}
                    title="Eliminar sitio"
                    className="w-7 h-7 rounded-lg hover:bg-[#FAD4C0] text-[#9A968E] hover:text-[#7C2D12] flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleAddWebsite} className="flex flex-wrap gap-1.5 pt-1">
          <input
            type="text"
            value={siteLabel}
            onChange={(e) => setSiteLabel(e.target.value)}
            placeholder="Etiqueta (ej. Tienda, Landing)"
            className="w-36 rounded-xl border border-[#E6E2D8] px-2.5 py-1.5 text-xs"
          />
          <input
            type="text"
            value={siteUrl}
            onChange={(e) => setSiteUrl(e.target.value)}
            placeholder="https://otro-sitio.com"
            className="flex-1 min-w-[140px] rounded-xl border border-[#E6E2D8] px-2.5 py-1.5 text-xs font-mono"
          />
          <button
            type="submit"
            disabled={!siteUrl.trim()}
            title="Agregar sitio web"
            className="w-8 h-8 rounded-full bg-[#141413] text-white flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-35"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>

      {/* Redes Sociales & Plataformas (IG, FB, LinkedIn, Brevo, Tokko, etc.) */}
      <div className="space-y-2.5 pt-3 border-t border-[#E6E2D8]">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#5C5A55] inline-flex items-center gap-1.5">
          <Share2 className="w-3.5 h-3.5" /> Redes & Plataformas
        </h2>

        {socialLinks.length > 0 ? (
          <div className="space-y-1.5">
            {socialLinks.map((item) => {
              const style =
                PLATFORM_OPTIONS.find((p) => p.id === item.platform) ??
                PLATFORM_OPTIONS[PLATFORM_OPTIONS.length - 1];
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] px-3 py-2 text-xs"
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <span
                      className="keep-light rounded-md px-2 py-0.5 text-[10px] font-extrabold shrink-0"
                      style={{ backgroundColor: style.bg, color: style.fg }}
                    >
                      {item.platform}
                    </span>
                    <div className="min-w-0">
                      {item.label && (
                        <p className="font-bold text-[#141413] truncate">
                          {item.label}
                        </p>
                      )}
                      <p className="text-[11px] font-mono text-[#5C5A55] truncate">
                        {item.url}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <a
                      href={normalizeHref(item.url)}
                      target="_blank"
                      rel="noreferrer"
                      title={`Abrir ${item.platform}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-white border border-[#E6E2D8] hover:border-[#141413] px-2.5 py-1 text-[11px] font-bold text-[#3B82F6]"
                    >
                      <span>Abrir</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() => handleRemoveSocial(item.id)}
                      title="Eliminar perfil / plataforma"
                      className="w-7 h-7 rounded-lg hover:bg-[#FAD4C0] text-[#9A968E] hover:text-[#7C2D12] flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-[11px] text-[#9A968E]">
            Agregá perfiles de redes (IG, FB, LinkedIn) o plataformas (Brevo, Tokko, Tiendanube, etc.).
          </p>
        )}

        <form onSubmit={handleAddSocial} className="space-y-1.5 pt-1">
          <div className="flex flex-wrap gap-1.5">
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
              className="rounded-xl border border-[#E6E2D8] px-2.5 py-1.5 text-xs font-semibold"
            >
              {PLATFORM_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.id}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={platformLabel}
              onChange={(e) => setPlatformLabel(e.target.value)}
              placeholder="@usuario o cuenta (opcional)"
              className="flex-1 min-w-[130px] rounded-xl border border-[#E6E2D8] px-2.5 py-1.5 text-xs"
            />
          </div>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={platformUrl}
              onChange={(e) => setPlatformUrl(e.target.value)}
              placeholder="https://instagram.com/... o panel Brevo / Tokko"
              className="flex-1 min-w-0 rounded-xl border border-[#E6E2D8] px-2.5 py-1.5 text-xs font-mono"
            />
            <button
              type="submit"
              disabled={!platformUrl.trim()}
              title="Agregar red o plataforma"
              className="inline-flex items-center gap-1 rounded-xl bg-[#141413] text-white px-3 py-1.5 text-xs font-bold cursor-pointer shrink-0 disabled:opacity-35"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Sumar</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
