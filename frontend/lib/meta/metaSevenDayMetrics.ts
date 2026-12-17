export type MetaSevenDayRollup = {
  metaSevenDaySpend?: string;
  metaSevenDayPurchases?: string;
  metaSevenDayMessages?: string;
  metaSevenDayLeads?: string;
  metaSevenDayRoas?: string;
};

/** Builds human-readable 7d metric snippets for campaign / ad set headers. */
export function metaSevenDayMetricParts(
  rollup: MetaSevenDayRollup,
  objective?: string,
): string[] {
  const key = (objective ?? "").toUpperCase();
  const parts: string[] = [];
  if (rollup.metaSevenDaySpend) parts.push(`7d: ${rollup.metaSevenDaySpend}`);

  const showMessages =
    key.includes("MESSAGE") || Boolean(rollup.metaSevenDayMessages);
  const showLeads = key.includes("LEAD") || Boolean(rollup.metaSevenDayLeads);
  const showPurchases =
    key.includes("SALE") ||
    key.includes("CONVERSION") ||
    Boolean(rollup.metaSevenDayPurchases);

  if (showMessages && rollup.metaSevenDayMessages) {
    parts.push(`Mensajes: ${rollup.metaSevenDayMessages}`);
  }
  if (showLeads && rollup.metaSevenDayLeads) {
    parts.push(`Leads: ${rollup.metaSevenDayLeads}`);
  }
  if (showPurchases && rollup.metaSevenDayPurchases) {
    parts.push(`Compras Meta: ${rollup.metaSevenDayPurchases}`);
  }
  if (rollup.metaSevenDayRoas && (showPurchases || rollup.metaSevenDayPurchases)) {
    parts.push(`ROAS: ${rollup.metaSevenDayRoas}`);
  }
  return parts;
}