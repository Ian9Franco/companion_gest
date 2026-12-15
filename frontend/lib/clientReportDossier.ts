import type { Client, ClientDossier, ClientStructuredBudget } from "@/lib/types";

export function formatStructuredBudgetSummary(budget?: ClientStructuredBudget): string | null {
  if (!budget) return null;
  const chunks: string[] = [];
  if (budget.totalAmount != null && Number.isFinite(budget.totalAmount)) {
    chunks.push(
      `Presupuesto total: ${budget.currency} ${budget.totalAmount.toLocaleString("es-AR")}`
    );
  }
  if (budget.dailyAmount != null && Number.isFinite(budget.dailyAmount)) {
    chunks.push(
      `Diario: ${budget.currency} ${budget.dailyAmount.toLocaleString("es-AR")}`
    );
  }
  if (budget.spentToDate != null && Number.isFinite(budget.spentToDate)) {
    chunks.push(
      `Invertido a la fecha: ${budget.currency} ${budget.spentToDate.toLocaleString("es-AR")}`
    );
  }
  if (budget.fromDate || budget.toDate) {
    chunks.push(
      `Vigencia: ${[budget.fromDate, budget.toDate].filter(Boolean).join(" → ")}`
    );
  }
  if (budget.notes?.trim()) chunks.push(budget.notes.trim());
  return chunks.length > 0 ? chunks.join(" · ") : null;
}

export function clientMarketingBudgetLine(dossier: ClientDossier): string {
  const text = dossier.marketingBudget?.trim();
  if (text) return text;
  const structured = formatStructuredBudgetSummary(dossier.budget);
  if (structured) return structured;
  return "Sin definir";
}

export function clientPublicLinks(
  dossier: ClientDossier
): { label: string; url: string }[] {
  const out: { label: string; url: string }[] = [];
  for (const site of dossier.websites ?? []) {
    const url = site.url?.trim();
    if (!url) continue;
    out.push({ label: site.label?.trim() || "Sitio web", url });
  }
  for (const profile of dossier.socialLinks ?? []) {
    const url = profile.url?.trim();
    if (!url) continue;
    const label = [profile.platform, profile.label].filter(Boolean).join(" — ") || "Red social";
    out.push({ label, url });
  }
  return out;
}

/** Entradas de ads relevantes al período del informe (texto libre en `period`). */
export function adsTrackingForReportPeriod(
  dossier: ClientDossier,
  monthLabel: string,
  year: number
): typeof dossier.adsTracking {
  const needle = monthLabel.toLowerCase().slice(0, 3);
  const yearStr = String(year);
  const matched = (dossier.adsTracking ?? []).filter((row) => {
    const p = row.period.toLowerCase();
    return p.includes(yearStr) && (p.includes(needle) || p.includes(monthLabel.toLowerCase()));
  });
  if (matched.length > 0) return matched;
  return (dossier.adsTracking ?? []).slice(0, 4);
}

export function hasClientDossierNarrative(dossier: ClientDossier): boolean {
  return Boolean(
    dossier.brief?.trim() ||
      dossier.communicationStrategy?.trim() ||
      dossier.activePromos?.trim()
  );
}

export function hasClientDossierCommercialBlock(client: Client): boolean {
  const d = client.dossier;
  return Boolean(
    d.marketingBudget?.trim() ||
      d.serviceFee?.trim() ||
      d.budget?.totalAmount ||
      (d.activeCampaigns ?? []).length > 0 ||
      (d.adsTracking ?? []).length > 0 ||
      clientPublicLinks(d).length > 0 ||
      (d.locations ?? []).length > 0
  );
}