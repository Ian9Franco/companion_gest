"use client";

import React from "react";
import type { ClientAdResults } from "@/lib/types";

export function MetaAdResultsChips({
  results,
  objective,
}: {
  results: ClientAdResults;
  objective?: string;
}) {
  const key = (objective ?? "").toUpperCase();
  const showMessages = key.includes("MESSAGE") || Boolean(results.messages);
  const showLeads = key.includes("LEAD") || Boolean(results.leads);
  const showPurchases =
    key.includes("SALE") ||
    key.includes("CONVERSION") ||
    Boolean(results.purchases);

  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-[var(--border-subtle)] text-[10px] font-mono font-bold tabular-nums">
      <span className="rounded bg-[var(--bg-muted)] border border-[var(--border-subtle)] px-1.5 py-0.5 text-[var(--text-secondary)]">
        {results.period}
      </span>
      {results.spend && (
        <span className="keep-light rounded bg-[#DBEAFE] text-[#1E3A8A] px-1.5 py-0.5">
          Gasto: {results.spend}
        </span>
      )}
      {results.impressions && (
        <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[var(--text-primary)]">
          Imp: {results.impressions}
        </span>
      )}
      {results.clicks && (
        <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[var(--text-primary)]">
          Clics: {results.clicks}
        </span>
      )}
      {results.ctr && (
        <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[var(--text-primary)]">
          CTR: {results.ctr}
        </span>
      )}
      {showMessages && results.messages && (
        <span className="rounded ui-accent-soft px-1.5 py-0.5">Mensajes: {results.messages}</span>
      )}
      {showMessages && results.costPerMessage && (
        <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[var(--text-primary)]">
          Costo/msg: {results.costPerMessage}
        </span>
      )}
      {showLeads && results.leads && (
        <span className="keep-light rounded bg-[#E0E7FF] text-[#312E81] px-1.5 py-0.5">
          Leads: {results.leads}
        </span>
      )}
      {showLeads && results.costPerLead && (
        <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[var(--text-primary)]">
          CPL: {results.costPerLead}
        </span>
      )}
      {results.resultsCount &&
        results.resultsLabel &&
        (results.resultsLabel !== "Compras" || results.purchases) && (
          <span className="keep-light rounded bg-[#DCFCE7] text-[#14532D] px-1.5 py-0.5">
            {results.resultsLabel}: {results.resultsCount}
          </span>
        )}
      {showPurchases && results.purchases && (
        <span className="keep-light rounded bg-[#DCFCE7] text-[#14532D] px-1.5 py-0.5">
          Compras: {results.purchases}
        </span>
      )}
      {results.costPerPurchase && (
        <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[var(--text-primary)]">
          CPA: {results.costPerPurchase}
        </span>
      )}
      {results.roas && (showPurchases || results.purchases) && (
        <span className="keep-light rounded bg-[#FEF3C7] text-[#92400E] px-1.5 py-0.5">
          ROAS: {results.roas}
        </span>
      )}
    </div>
  );
}
