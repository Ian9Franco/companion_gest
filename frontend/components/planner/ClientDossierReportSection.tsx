"use client";

import type { Client } from "@/lib/types";
import { formatServiceFrequency } from "@/lib/types";
import type { MonthlyPdfDossierSection } from "@/lib/monthlyReport";
import {
  adsTrackingForReportPeriod,
  clientMarketingBudgetLine,
  clientPublicLinks,
  formatStructuredBudgetSummary,
  hasClientDossierCommercialBlock,
  hasClientDossierNarrative,
} from "@/lib/clientReportDossier";

type ThemeBorder = { border: string; accentBg: string; accentFg: string };

function ReportSubheading({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="font-editorial text-xs font-extrabold uppercase tracking-wider text-[#5C5A55] mb-2">
      {children}
    </h3>
  );
}

function TextBlock({ title, body }: { title: string; body: string }) {
  return (
    <div className="pdf-allow-break rounded-xl border border-[#E6E2D8] bg-[#FAF8F3] p-3 space-y-1">
      <p className="text-[10px] font-extrabold uppercase tracking-wide text-[#9A968E]">{title}</p>
      <p className="text-[11.5px] leading-relaxed text-[#141413] whitespace-pre-wrap">{body}</p>
    </div>
  );
}

/**
 * Bloques de la ficha 360 aptos para el cliente (sin contactos, mails ni IDs internos).
 */
export function ClientDossierReportSection({
  client,
  agencyName,
  monthLabel,
  year,
  theme,
  sections,
}: {
  client: Client;
  agencyName: string;
  monthLabel: string;
  year: number;
  theme: ThemeBorder;
  sections: Record<MonthlyPdfDossierSection, boolean>;
}) {
  const d = client.dossier;
  const links = clientPublicLinks(d);
  const campaigns = (d.activeCampaigns ?? []).filter((c) => c.status === "activa");
  const adsRows = adsTrackingForReportPeriod(d, monthLabel, year);
  const services = (d.services ?? []).filter((s) => s.active !== false);
  const structuredBudget = formatStructuredBudgetSummary(d.budget);

  const showCommercial = hasClientDossierCommercialBlock(client);
  const showNarrative = hasClientDossierNarrative(d);
  const serviceFeeLabel = d.serviceFee?.trim();
  const showAgencyServiceFeeLine = Boolean(serviceFeeLabel) && services.length === 0;

  const showSummaryBlock =
    sections.accountSummary &&
    (client.industryCategory ||
      (d.locations?.length ?? 0) > 0 ||
      Boolean(d.marketingBudget?.trim()) ||
      Boolean(formatStructuredBudgetSummary(d.budget)) ||
      links.length > 0 ||
      showAgencyServiceFeeLine);

  const showStrategyBlock =
    sections.strategy &&
    showNarrative &&
    (d.brief?.trim() || d.communicationStrategy?.trim() || d.activePromos?.trim());

  const showServicesBlock = sections.contractedServices && services.length > 0;
  const showCampaignsBlock = sections.adCampaigns && campaigns.length > 0;
  const showAdsBlock = sections.adPerformance && adsRows.length > 0;

  if (!showSummaryBlock && !showStrategyBlock && !showServicesBlock && !showCampaignsBlock && !showAdsBlock) {
    return null;
  }

  return (
    <div className="space-y-4 print:space-y-3">
      {showSummaryBlock && (
      <div className="pdf-allow-break">
        <ReportSubheading>Resumen de cuenta (ficha 360)</ReportSubheading>
        <div
          className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-3 rounded-2xl border p-3 sm:p-4"
          style={{ borderColor: theme.border, backgroundColor: "#FAF8F3" }}
        >
          <div className="space-y-2 text-[11.5px]">
            <p>
              <span className="font-extrabold text-[#141413]">Rubro: </span>
              <span className="text-[#5C5A55]">{client.industryCategory || "—"}</span>
            </p>
            {d.locations?.length > 0 && (
              <p>
                <span className="font-extrabold text-[#141413]">Ubicaciones: </span>
                <span className="text-[#5C5A55]">{d.locations.join(" · ")}</span>
              </p>
            )}
            <p>
              <span className="font-extrabold text-[#141413]">Inversión en pauta / marketing: </span>
              <span className="text-[#5C5A55]">{clientMarketingBudgetLine(d)}</span>
            </p>
            {structuredBudget && d.marketingBudget?.trim() && (
              <p className="text-[10.5px] text-[#5C5A55]">Detalle presupuesto: {structuredBudget}</p>
            )}
            {showAgencyServiceFeeLine && (
              <p>
                <span className="font-extrabold text-[#141413]">Servicio {agencyName}: </span>
                <span className="text-[#5C5A55]">{serviceFeeLabel}</span>
              </p>
            )}
          </div>
          <div className="space-y-1.5 text-[11px]">
            {links.length > 0 ? (
              <>
                <p className="font-extrabold text-[#141413]">Presencia digital</p>
                <ul className="space-y-1">
                  {links.map((row) => (
                    <li key={`${row.label}-${row.url}`} className="break-all">
                      <span className="font-semibold text-[#141413]">{row.label}: </span>
                      <span className="text-[#5C5A55]">{row.url}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="text-[#9A968E]">Sin enlaces públicos cargados en la ficha.</p>
            )}
          </div>
        </div>
      </div>
      )}

      {showStrategyBlock && (
        <div className="pdf-allow-break space-y-2">
          <ReportSubheading>Estrategia y foco del período</ReportSubheading>
          <div className="grid grid-cols-1 gap-2.5">
            {d.brief?.trim() && <TextBlock title="Brief" body={d.brief.trim()} />}
            {d.communicationStrategy?.trim() && (
              <TextBlock title="Estrategia de comunicación" body={d.communicationStrategy.trim()} />
            )}
            {d.activePromos?.trim() && (
              <TextBlock title="Promociones y campañas vigentes" body={d.activePromos.trim()} />
            )}
          </div>
        </div>
      )}

      {showServicesBlock && (
        <div className="pdf-allow-break">
          <ReportSubheading>Servicios contratados ({services.length})</ReportSubheading>
          <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-2.5">
            {services.map((service) => (
              <div
                key={service.id}
                className="pdf-keep-together rounded-xl border p-3 space-y-1"
                style={{ borderColor: theme.border, backgroundColor: "#FFFFFF" }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#141413]">{service.type}</span>
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] font-bold shrink-0"
                    style={{ backgroundColor: theme.accentBg, color: theme.accentFg }}
                  >
                    {formatServiceFrequency(service)}
                  </span>
                </div>
                {service.customLabel?.trim() && (
                  <p className="text-[11px] font-semibold text-[#141413]">{service.customLabel}</p>
                )}
                {service.monthlyRate != null && service.monthlyRate > 0 && (
                  <p className="text-[10.5px] font-mono text-[#5C5A55]">
                    Honorario referencia: ARS {service.monthlyRate.toLocaleString("es-AR")} / mes
                  </p>
                )}
                {service.notes?.trim() && (
                  <p className="text-[10.5px] text-[#5C5A55] leading-snug">{service.notes.trim()}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {showCampaignsBlock && (
        <div className="pdf-allow-break">
          <ReportSubheading>Campañas de pauta activas</ReportSubheading>
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full text-left text-[11px] border-collapse">
              <thead>
                <tr className="border-b text-[10px] uppercase tracking-wider text-[#9A968E]">
                  <th className="py-2 pr-2">Campaña</th>
                  <th className="py-2 pr-2">Canal</th>
                  <th className="py-2 pr-2">Presupuesto</th>
                  <th className="py-2">Objetivo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E2D8]">
                {campaigns.map((c) => (
                  <tr key={c.id} className="break-inside-avoid">
                    <td className="py-2 pr-2 font-bold text-[#141413]">{c.name}</td>
                    <td className="py-2 pr-2 text-[#5C5A55]">{c.channel}</td>
                    <td className="py-2 pr-2 font-mono tabular-nums">
                      {c.monthlyBudget || c.dailyBudget || "—"}
                    </td>
                    <td className="py-2 text-[#5C5A55]">{c.objective?.trim() || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showAdsBlock && (
        <div>
          <ReportSubheading>Inversión y rendimiento en pauta</ReportSubheading>
          <div className="space-y-2">
            {adsRows.map((row) => (
              <div
                key={row.id}
                className="rounded-xl border px-3 py-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px]"
                style={{ borderColor: theme.border }}
              >
                <span className="font-extrabold text-[#141413]">{row.channel}</span>
                <span className="text-[#5C5A55]">{row.period}</span>
                <span className="font-mono font-bold text-[#141413]">{row.spend || "—"}</span>
                {row.notes?.trim() && (
                  <span className="text-[#5C5A55] w-full">{row.notes.trim()}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}