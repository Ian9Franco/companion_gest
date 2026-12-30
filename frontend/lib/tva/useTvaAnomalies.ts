"use client";

import { useEffect, useMemo, useState } from "react";
import type { Client } from "@/lib/types";

export type TvaAnomalySeverity = "critical" | "warning";

export interface TvaAnomaly {
  id: string;
  severity: TvaAnomalySeverity;
  nodeId: string;
  source: string;
  title: string;
  detail: string;
}

type QuotaProviderSnap = {
  configured?: boolean;
  pct?: number;
  usedUsd?: number;
  limitUsd?: number;
  usedUnits?: number;
  quotaLimit?: number;
};

type QuotaResponse = {
  ok?: boolean;
  providers?: {
    apify?: QuotaProviderSnap;
    instagapi?: QuotaProviderSnap;
    bright_data?: QuotaProviderSnap;
  };
};

type MetaCredResponse = {
  source?: "db" | "env" | "legacy" | "none";
  status?: string;
  credentials?: Array<{ id?: string; label?: string; status?: string }>;
};

const ERROR_STATUS_RE = /DISAPPROVED|WITH_ISSUES|BILLING|UNSETTLED|DISABLED|ERROR|RESTRICTED|REJECTED/i;
const QUOTA_WARN_PCT = 80;
const QUOTA_CRIT_PCT = 95;

function collectClientAdAnomalies(clients: Client[]): TvaAnomaly[] {
  const anomalies: TvaAnomaly[] = [];
  for (const client of clients) {
    if (client.archivedAt) continue;
    let errorCount = 0;
    let sampleLabel = "";

    for (const campaign of client.dossier?.activeCampaigns ?? []) {
      if (campaign.metaEffectiveStatus && ERROR_STATUS_RE.test(campaign.metaEffectiveStatus)) {
        errorCount++;
        if (!sampleLabel) sampleLabel = `${campaign.name} (${campaign.metaEffectiveStatus})`;
      }
      for (const adSet of campaign.adSets ?? []) {
        if (adSet.metaEffectiveStatus && ERROR_STATUS_RE.test(adSet.metaEffectiveStatus)) {
          errorCount++;
          if (!sampleLabel) sampleLabel = `${adSet.name} (${adSet.metaEffectiveStatus})`;
        }
        for (const ad of adSet.ads ?? []) {
          if (ad.metaEffectiveStatus && ERROR_STATUS_RE.test(ad.metaEffectiveStatus)) {
            errorCount++;
            if (!sampleLabel) sampleLabel = `${ad.name} (${ad.metaEffectiveStatus})`;
          }
        }
      }
    }

    if (errorCount > 0) {
      anomalies.push({
        id: `client-meta-err-${client.id}`,
        severity: "critical",
        nodeId: "leaf-db-meta",
        source: "Meta Ads",
        title: `${client.name}: ${errorCount} alerta${errorCount === 1 ? "" : "s"} de entrega`,
        detail: sampleLabel || "Revisar estado de campañas o anuncios en la ficha del cliente.",
      });
    }
  }
  return anomalies;
}

/**
 * Reúne anomalías reales de la Sagrada Línea del Tiempo:
 * - Token de Meta ausente, vencido o revocado.
 * - Cuotas de Apify / InstaGapi / Bright Data cerca o al límite.
 * - Errores de entrega / facturación en anuncios de clientes.
 */
export function useTvaAnomalies(params: {
  flavorId: string | null | undefined;
  clients: Client[];
  metaTokenExpired?: boolean;
}) {
  const { flavorId, clients, metaTokenExpired } = params;
  const [quota, setQuota] = useState<QuotaResponse["providers"] | null>(null);
  const [quotaError, setQuotaError] = useState<string | null>(null);
  const [metaCred, setMetaCred] = useState<MetaCredResponse | null>(null);
  const [metaCredError, setMetaCredError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/instagram-providers/quota", { cache: "no-store" })
      .then(async (res) => {
        if (cancelled) return;
        if (!res.ok) {
          setQuotaError(`HTTP ${res.status} al consultar cuotas`);
          return;
        }
        const data = (await res.json()) as QuotaResponse | null;
        if (cancelled) return;
        if (data?.ok && data.providers) {
          setQuota(data.providers);
          setQuotaError(null);
        } else {
          setQuotaError("Sin datos de cuota disponibles");
        }
      })
      .catch(() => {
        if (!cancelled) setQuotaError("No se pudo conectar a /api/instagram-providers/quota");
      });
    return () => {
      cancelled = true;
    };
  }, [flavorId]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/meta/credentials", { cache: "no-store" })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 403) {
          setMetaCredError(null);
          return;
        }
        if (!res.ok) {
          setMetaCredError(`HTTP ${res.status} al verificar token de Meta`);
          return;
        }
        const data = (await res.json()) as MetaCredResponse | null;
        if (!cancelled && data) {
          setMetaCred(data);
          setMetaCredError(null);
        }
      })
      .catch(() => {
        if (!cancelled) setMetaCredError("No se pudo verificar /api/meta/credentials");
      });
    return () => {
      cancelled = true;
    };
  }, [flavorId]);

  const anomalies = useMemo<TvaAnomaly[]>(() => {
    const list: TvaAnomaly[] = [];

    // 1. Token de Meta ausente, revocado o error de verificación
    const invalidCreds = (metaCred?.credentials ?? []).filter((c) => c.status === "invalid");
    if (metaTokenExpired || metaCred?.status === "invalid" || invalidCreds.length > 0) {
      const label = invalidCreds[0]?.label?.trim();
      list.push({
        id: "meta-token-invalid",
        severity: "critical",
        nodeId: "branch-meta-graph",
        source: "Meta Token",
        title: "Token de Meta vencido o revocado",
        detail: label
          ? `Revisá la credencial "${label}" en Clientes → Conectar Meta Ads.`
          : "Reconectá el token en Clientes → Conectar Meta Ads.",
      });
    } else if (metaCred?.source === "none") {
      list.push({
        id: "meta-token-missing",
        severity: "warning",
        nodeId: "branch-meta-graph",
        source: "Meta Token",
        title: "Token de Meta no configurado",
        detail: "Esta agencia todavía no tiene un token de Meta conectado.",
      });
    } else if (metaCredError) {
      list.push({
        id: "meta-cred-error",
        severity: "warning",
        nodeId: "branch-meta-graph",
        source: "Meta Token",
        title: "No se pudo validar token de Meta",
        detail: metaCredError,
      });
    }

    // 2. Cuotas y estado de proveedores IG (Apify / InstaGapi / Bright Data)
    if (quotaError) {
      list.push({
        id: "quota-fetch-error",
        severity: "warning",
        nodeId: "branch-ig-apify",
        source: "IG Providers",
        title: "Error consultando cuotas de IG",
        detail: quotaError,
      });
    } else if (quota) {
      const entries: Array<{
        key: string;
        label: string;
        snap?: QuotaProviderSnap;
        format: (s: QuotaProviderSnap) => string;
      }> = [
        {
          key: "apify",
          label: "Apify",
          snap: quota.apify,
          format: (s) => `US$ ${(s.usedUsd ?? 0).toFixed(2)} / ${(s.limitUsd ?? 0).toFixed(2)}`,
        },
        {
          key: "instagapi",
          label: "InstaGapi",
          snap: quota.instagapi,
          format: (s) => `${s.usedUnits ?? 0} / ${s.quotaLimit ?? 0} req`,
        },
        {
          key: "bright_data",
          label: "Bright Data",
          snap: quota.bright_data,
          format: (s) => `${s.usedUnits ?? 0} / ${s.quotaLimit ?? 0} reg`,
        },
      ];

      const unconfigured: string[] = [];
      for (const entry of entries) {
        const s = entry.snap;
        if (!s?.configured) {
          unconfigured.push(entry.label);
          continue;
        }
        const pct = typeof s.pct === "number" ? s.pct : 0;
        if (pct >= QUOTA_CRIT_PCT) {
          list.push({
            id: `quota-crit-${entry.key}`,
            severity: "critical",
            nodeId: "branch-ig-apify",
            source: entry.label,
            title: `${entry.label} al límite (${Math.round(pct)}%)`,
            detail: `${entry.format(s)} consumidos en el ciclo actual.`,
          });
        } else if (pct >= QUOTA_WARN_PCT) {
          list.push({
            id: `quota-warn-${entry.key}`,
            severity: "warning",
            nodeId: "branch-ig-apify",
            source: entry.label,
            title: `${entry.label} cerca del límite (${Math.round(pct)}%)`,
            detail: `${entry.format(s)} consumidos en el ciclo actual.`,
          });
        }
      }

      if (unconfigured.length > 0) {
        list.push({
          id: "ig-providers-unconfigured",
          severity: unconfigured.length === entries.length ? "critical" : "warning",
          nodeId: "branch-ig-apify",
          source: "IG 3rd-Party",
          title:
            unconfigured.length === entries.length
              ? "Sin API keys de IG configuradas"
              : `Proveedor${unconfigured.length === 1 ? "" : "es"} sin API key`,
          detail: `Sin configurar: ${unconfigured.join(", ")}.`,
        });
      }
    }

    // 3. Errores de entrega en anuncios de clientes
    list.push(...collectClientAdAnomalies(clients));

    // Críticas primero
    return list.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "critical" ? -1 : 1));
  }, [clients, metaCred, metaCredError, metaTokenExpired, quota, quotaError]);

  const severityByNode = useMemo(() => {
    const map = new Map<string, TvaAnomalySeverity>();
    for (const a of anomalies) {
      const prev = map.get(a.nodeId);
      if (!prev || a.severity === "critical") {
        map.set(a.nodeId, a.severity);
      }
    }
    return map;
  }, [anomalies]);

  const hasCritical = anomalies.some((a) => a.severity === "critical");

  return { anomalies, severityByNode, hasCritical };
}
