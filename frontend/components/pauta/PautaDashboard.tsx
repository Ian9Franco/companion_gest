"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, BrainCircuit, CheckCircle2, ExternalLink, Megaphone, PauseCircle, Search } from "lucide-react";
import { openAiPromptDrawer } from "@/lib/ai/aiDrawerEvents";
import { EdgeLightButton } from "@/components/ui/EdgeLight";
import { useAppStore } from "@/lib/store";

type ClientAdStatusSummary = {
  id: string;
  name: string;
  activeCampaignsCount: number;
  pausedCampaignsCount: number;
  totalAds: number;
  activeAds: number;
  alertAds: number;
  hasMetaSynced: boolean;
  lastUpdated?: string;
};

const ALERT_STATUSES = new Set(["DISAPPROVED", "WITH_ISSUES", "PENDING_REVIEW", "CON ERRORES", "RECHAZADO"]);

function isAlertStatus(status: string | undefined): boolean {
  const s = (status ?? "").trim().toUpperCase();
  return ALERT_STATUSES.has(s) || s.includes("DISAPPROV") || s.includes("ISSUE") || s.includes("ERROR");
}

function isActiveStatus(status: string | undefined): boolean {
  const s = (status ?? "").trim().toUpperCase();
  return s === "ACTIVE" || s === "ACTIVA" || s === "ACTIVO";
}

export function PautaDashboard() {
  const { clients } = useAppStore();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "alerts">("all");

  const summaries = useMemo<ClientAdStatusSummary[]>(() => {
    return clients
      .filter((c) => !c.archivedAt)
      .map((client) => {
        const campaigns = client.dossier?.activeCampaigns ?? [];
        let activeCampaignsCount = 0;
        let pausedCampaignsCount = 0;
        let totalAds = 0;
        let activeAds = 0;
        let alertAds = 0;
        let hasMetaSynced = false;

        for (const camp of campaigns) {
          if (camp.metaSynced) hasMetaSynced = true;
          if (isActiveStatus(camp.status)) activeCampaignsCount += 1;
          else pausedCampaignsCount += 1;

          for (const set of camp.adSets ?? []) {
            if (set.metaSynced) hasMetaSynced = true;
            for (const ad of set.ads ?? []) {
              if (ad.metaSynced) hasMetaSynced = true;
              totalAds += 1;
              if (isActiveStatus(ad.status)) activeAds += 1;
              if (isAlertStatus(ad.status)) alertAds += 1;
            }
          }
        }

        return {
          id: client.id,
          name: client.name,
          activeCampaignsCount,
          pausedCampaignsCount,
          totalAds,
          activeAds,
          alertAds,
          hasMetaSynced,
        };
      })
      .sort((a, b) => {
        if (b.alertAds !== a.alertAds) return b.alertAds - a.alertAds;
        if (b.activeCampaignsCount !== a.activeCampaignsCount) {
          return b.activeCampaignsCount - a.activeCampaignsCount;
        }
        return a.name.localeCompare(b.name, "es");
      });
  }, [clients]);

  const kpis = useMemo(() => {
    return {
      clientsWithActive: summaries.filter((s) => s.activeCampaignsCount > 0).length,
      totalActiveAds: summaries.reduce((acc, s) => acc + s.activeAds, 0),
      clientsWithAlerts: summaries.filter((s) => s.alertAds > 0).length,
      totalAlertAds: summaries.reduce((acc, s) => acc + s.alertAds, 0),
    };
  }, [summaries]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return summaries.filter((s) => {
      if (filter === "active" && s.activeCampaignsCount === 0) return false;
      if (filter === "alerts" && s.alertAds === 0) return false;
      if (q && !s.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [filter, search, summaries]);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-black tracking-tight text-[var(--text-primary)] inline-flex items-center gap-2.5">
            <Megaphone className="w-6 h-6 text-[var(--ui-accent-ink)]" />
            Pauta (Meta Ads)
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Vista global del estado de campañas y anuncios por cliente, separada del Planificador orgánico.
          </p>
        </div>

        <EdgeLightButton
          type="button"
          variant="surface"
          size="sm"
          onClick={() =>
            openAiPromptDrawer({
              scope: "portfolio",
              portfolioPreset: "cartera_priorizacion",
            })
          }
          className="rounded-xl"
        >
          <BrainCircuit className="w-3.5 h-3.5" style={{ color: "var(--ui-accent-ink)" }} />
          Brief cartera IA
        </EdgeLightButton>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Clientes con pauta activa
          </p>
          <p className="mt-1 text-2xl font-black text-[var(--text-primary)]">
            {kpis.clientsWithActive}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Anuncios activos
          </p>
          <p className="mt-1 text-2xl font-black text-[var(--text-primary)]">
            {kpis.totalActiveAds}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Anuncios con alerta
          </p>
          <p className="mt-1 text-2xl font-black text-amber-600 dark:text-amber-400">
            {kpis.totalAlertAds}
          </p>
          {kpis.clientsWithAlerts > 0 && (
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              en {kpis.clientsWithAlerts} {kpis.clientsWithAlerts === 1 ? "cliente" : "clientes"}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div data-tour="ads" className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "all" as const, label: `Todos (${summaries.length})` },
            { id: "active" as const, label: `Con pauta activa (${kpis.clientsWithActive})` },
            { id: "alerts" as const, label: `Con alertas (${kpis.clientsWithAlerts})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-full px-3 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
                filter === tab.id
                  ? "bg-[var(--text-primary)] text-[var(--bg-surface)] border-[var(--text-primary)]"
                  : "bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <label className="relative min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar cliente..."
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-8 pr-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)]"
          />
        </label>
      </div>

      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[10.5px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-3 px-4">Cliente</th>
                <th className="py-3 px-4">Estado</th>
                <th className="py-3 px-4">Campañas</th>
                <th className="py-3 px-4">Anuncios</th>
                <th className="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 px-4 text-center text-[var(--text-muted)]">
                    No hay clientes que coincidan con el filtro actual.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-[var(--bg-canvas)]/60 transition-colors">
                    <td className="py-3 px-4 font-bold text-[var(--text-primary)]">
                      {item.name}
                    </td>
                    <td className="py-3 px-4">
                      {item.alertAds > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 border border-amber-500/25 px-2 py-0.5 text-[10.5px] font-bold text-amber-800 dark:text-amber-300">
                          <AlertTriangle className="w-3 h-3" />
                          {item.alertAds} con alerta
                        </span>
                      ) : item.activeCampaignsCount > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 text-[10.5px] font-bold text-emerald-800 dark:text-emerald-300">
                          <CheckCircle2 className="w-3 h-3" />
                          Activa
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-muted)] border border-[var(--border-subtle)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--text-muted)]">
                          <PauseCircle className="w-3 h-3" />
                          {item.pausedCampaignsCount > 0 ? "Pausada" : "Sin campañas"}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-[var(--text-secondary)]">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {item.activeCampaignsCount}
                      </span>{" "}
                      activa(s)
                      {item.pausedCampaignsCount > 0 && (
                        <span className="text-[var(--text-muted)]">
                          {" "}· {item.pausedCampaignsCount} pausada(s)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-[var(--text-secondary)]">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {item.activeAds}
                      </span>{" "}
                      / {item.totalAds} activos
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            openAiPromptDrawer({
                              scope: "client",
                              clientId: item.id,
                              preset: "pauta_diagnostico",
                            })
                          }
                          title={`Diagnosticar ${item.name} en tu IA`}
                          aria-label={`Diagnosticar ${item.name} en tu IA`}
                          className="inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1.5 text-[var(--text-primary)] hover:border-[var(--ui-accent-border)] cursor-pointer transition-colors"
                        >
                          <BrainCircuit
                            className="w-3 h-3"
                            style={{ color: "var(--ui-accent-ink)" }}
                          />
                        </button>
                        <Link
                          href={`/clients/${item.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                        >
                          Abrir dossier
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
