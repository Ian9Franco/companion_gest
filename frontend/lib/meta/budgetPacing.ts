import type { ClientDossier } from "@/lib/types";

export type ParsedMonthlyBudget = {
  amount: number;
  currency: string;
};

/** Best-effort parse of free-text marketing budget (ARS/USD/EUR, punto o coma miles). */
export function parseMarketingBudgetFromDossier(
  dossier: ClientDossier,
): ParsedMonthlyBudget | null {
  const structured = dossier.budget;
  if (
    structured?.totalAmount != null &&
    Number.isFinite(structured.totalAmount) &&
    structured.totalAmount > 0
  ) {
    return { amount: structured.totalAmount, currency: structured.currency || "ARS" };
  }

  const raw = dossier.marketingBudget?.trim();
  if (!raw) return null;
  return parseMarketingBudgetText(raw);
}

export function parseMarketingBudgetText(raw: string): ParsedMonthlyBudget | null {
  const text = raw.trim();
  if (!text) return null;

  let currency = "ARS";
  if (/\bUSD\b|US\$|\u0024\s*(?=.*USD)/i.test(text) || text.includes("US$")) currency = "USD";
  else if (/\bEUR\b|€/i.test(text)) currency = "EUR";

  // Si el texto incluye múltiples plataformas (ej. "META: $1M - TT: $100K"),
  // priorizamos el bloque de Meta en lugar de concatenar todos los dígitos.
  const metaSegmentMatch = text.match(/\bmeta\b\s*[:=-]?\s*([^;\n|]+?)(?=\s*(?:-|\/|\btt\b|\btiktok\b|\bgoogle\b|\bgg\b|\big\b|\byoutube\b|$))/i);
  const target = metaSegmentMatch ? metaSegmentMatch[1].trim() : text;

  const tokenMatch = target.match(/([\d.,]+)\s*(mm|m|millones?|mill[oó]n|k|mil)?\b/i);
  if (!tokenMatch) return null;

  let numStr = tokenMatch[1];
  const suffix = (tokenMatch[2] ?? "").toLowerCase();

  if (numStr.includes(",") && numStr.includes(".")) {
    const lastComma = numStr.lastIndexOf(",");
    const lastDot = numStr.lastIndexOf(".");
    if (lastComma > lastDot) {
      numStr = numStr.replace(/\./g, "").replace(",", ".");
    } else {
      numStr = numStr.replace(/,/g, "");
    }
  } else if (numStr.includes(",")) {
    const parts = numStr.split(",");
    numStr = parts.length === 2 && parts[1].length <= 2 ? parts.join(".") : parts.join("");
  } else if (numStr.includes(".")) {
    const parts = numStr.split(".");
    if (
      parts.length > 1 &&
      parts[parts.length - 1].length === 3 &&
      parts.every((p) => p.length <= 3) &&
      !suffix
    ) {
      numStr = parts.join("");
    }
  }

  let amount = Number(numStr);
  if (!Number.isFinite(amount) || amount <= 0) return null;

  if (suffix === "m" || suffix === "mm" || suffix.startsWith("mill")) {
    amount *= 1_000_000;
  } else if (suffix === "k" || suffix === "mil") {
    amount *= 1_000;
  }

  return { amount, currency };
}

export type BudgetPacingStatus = "on_track" | "underspending" | "overspending" | "unknown";

export type BudgetPacingSummary = {
  budget: ParsedMonthlyBudget;
  mtdSpend: number;
  spendCurrency: string;
  monthElapsedPct: number;
  spendPctOfBudget: number;
  dailyRunRate: number;
  projectedMonthSpend: number;
  status: BudgetPacingStatus;
  daysInMonth: number;
  dayOfMonth: number;
};

function daysInMonthUtc(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

export function computeBudgetPacing(
  budget: ParsedMonthlyBudget,
  mtdSpend: number,
  spendCurrency: string,
  now = new Date(),
): BudgetPacingSummary {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const dim = daysInMonthUtc(year, month);
  const dom = now.getUTCDate();
  const monthElapsedPct = (dom / dim) * 100;
  const spendPctOfBudget = budget.amount > 0 ? (mtdSpend / budget.amount) * 100 : 0;
  const dailyRunRate = dom > 0 ? mtdSpend / dom : 0;
  const projectedMonthSpend = dailyRunRate * dim;

  let status: BudgetPacingStatus = "unknown";
  if (budget.amount > 0) {
    const tolerance = 12;
    if (spendPctOfBudget > monthElapsedPct + tolerance) status = "overspending";
    else if (spendPctOfBudget < monthElapsedPct - tolerance) status = "underspending";
    else status = "on_track";
  }

  return {
    budget,
    mtdSpend,
    spendCurrency,
    monthElapsedPct,
    spendPctOfBudget,
    dailyRunRate,
    projectedMonthSpend,
    status,
    daysInMonth: dim,
    dayOfMonth: dom,
  };
}