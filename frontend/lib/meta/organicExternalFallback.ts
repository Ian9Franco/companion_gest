/**
 * Aislamiento de Meta Graph para datos orgánicos de Instagram.
 *
 * `fanger` usa un token personal (`META_USER_TOKEN`) exclusivamente para Meta Ads.
 * Sus llamadas a `/me/accounts`, media/stories de IG y `welcome_message_flows`
 * fallan o vuelven vacías, así que ese flavor va directo a Apify/InstaGapi.
 *
 * El resto de los flavors (System User: `palo-alto`, `companion`, etc.) consultan
 * primero Meta Graph. Si la cuenta no está en el Business Portfolio (o es un
 * perfil personal/no comercial) se pide confirmación explícita antes de gastar
 * cuota de un proveedor externo.
 */

export const ORGANIC_USER_TOKEN_FLAVOR = "fanger";

export type ExternalOrganicProvider = "apify" | "instagapi";

export type ExternalConfirmReason =
  | "not_in_business_portfolio"
  | "meta_graph_unavailable"
  | "no_meta_token";

export type ExternalConfirmPayload = {
  ok: true;
  needsExternalConfirm: true;
  externalProvider: ExternalOrganicProvider;
  externalConfirmReason: ExternalConfirmReason;
  externalConfirmMessage: string;
  username: string;
};

/** Solo los flavors con System User Token pueden usar Meta Graph para orgánico. */
export function organicUsesMetaGraph(flavor: string | null | undefined): boolean {
  return String(flavor ?? "").trim().toLowerCase() !== ORGANIC_USER_TOKEN_FLAVOR;
}

/** Acepta `true`, `"1"` o `"true"` (query string o body JSON). */
export function isExternalFallbackAllowed(value: unknown): boolean {
  if (value === true) return true;
  if (typeof value !== "string") return false;
  const normalized = value.trim().toLowerCase();
  return normalized === "1" || normalized === "true";
}

/** Lee `allowExternalFallback` de un body JSON vacío o inválido sin romper. */
export async function readAllowExternalFallbackBody(request: {
  text: () => Promise<string>;
}): Promise<boolean> {
  try {
    const raw = await request.text();
    if (!raw.trim()) return false;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return false;
    return isExternalFallbackAllowed((parsed as { allowExternalFallback?: unknown }).allowExternalFallback);
  } catch {
    return false;
  }
}

export function externalConfirmMessage(params: {
  provider: ExternalOrganicProvider;
  username: string;
  reason: ExternalConfirmReason;
}): string {
  const handle = `@${params.username.replace(/^@/, "")}`;
  const providerLabel = params.provider === "apify" ? "Apify" : "InstaGapi";
  const cost =
    params.provider === "apify"
      ? "consume cuota de Apify"
      : "consume 1 request del cupo mensual de InstaGapi";
  const subject = params.provider === "apify" ? "el feed" : "las historias";

  if (params.reason === "no_meta_token") {
    return `Este workspace todavía no tiene un token de Meta conectado para consultar ${handle} sin costo. Conectá Meta desde el panel de integraciones, o confirmá si querés traer ${subject} con ${providerLabel} como proveedor externo (${cost}).`;
  }
  if (params.reason === "not_in_business_portfolio") {
    return `No encontramos ${handle} en el Meta Business Portfolio de este workspace, o es un perfil personal/no comercial sin cuenta de Instagram profesional vinculada. ¿Querés traer ${subject} con ${providerLabel} como proveedor externo? (${cost}).`;
  }
  return `No pudimos verificar ${handle} en Meta Graph en este momento. ¿Querés traer ${subject} con ${providerLabel} como proveedor externo? (${cost}).`;
}

export function buildExternalConfirmPayload(params: {
  provider: ExternalOrganicProvider;
  username: string;
  reason: ExternalConfirmReason;
}): ExternalConfirmPayload {
  return {
    ok: true,
    needsExternalConfirm: true,
    externalProvider: params.provider,
    externalConfirmReason: params.reason,
    externalConfirmMessage: externalConfirmMessage(params),
    username: params.username,
  };
}
