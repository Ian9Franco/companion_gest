export interface SessionOriginContext {
  referrerHost: string;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  deviceType: "mobile" | "tablet" | "desktop";
  viewport: string;
  isPwa: boolean;
  language: string;
}

export function extractReferrerHost(referrer: string): string {
  const trimmed = referrer.trim();
  if (!trimmed) return "direct";
  try {
    return new URL(trimmed).hostname.replace(/^www\./, "").toLowerCase().slice(0, 80) || "direct";
  } catch {
    return "direct";
  }
}

export function detectDeviceType(width: number): "mobile" | "tablet" | "desktop" {
  if (width < 640) return "mobile";
  if (width < 1024) return "tablet";
  return "desktop";
}

export function collectSessionOriginContext(): SessionOriginContext {
  if (typeof window === "undefined") {
    return {
      referrerHost: "direct",
      utmSource: null,
      utmMedium: null,
      utmCampaign: null,
      deviceType: "desktop",
      viewport: "0x0",
      isPwa: false,
      language: "es",
    };
  }
  const params = new URLSearchParams(window.location.search);
  const pick = (key: string) => {
    const val = params.get(key)?.trim();
    return val ? val.slice(0, 64) : null;
  };
  const isStandalone =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true;

  return {
    referrerHost: extractReferrerHost(document.referrer || ""),
    utmSource: pick("utm_source"),
    utmMedium: pick("utm_medium"),
    utmCampaign: pick("utm_campaign"),
    deviceType: detectDeviceType(window.innerWidth),
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    isPwa: Boolean(isStandalone),
    language: (window.navigator.language || "es").slice(0, 12),
  };
}

/**
 * Clasifica el origen estructural de un copy SIN guardar jamás el texto copiado.
 */
export function classifyCopyTarget(rawSelectedText: string, activeEl: Element | null): {
  target: "prompt" | "code" | "unc_path" | "generic";
  length: number;
} {
  const length = rawSelectedText.length;
  const tag = activeEl?.tagName.toLowerCase() ?? "";
  if (tag === "code" || tag === "pre" || activeEl?.closest("pre, code")) {
    return { target: "code", length };
  }
  if (/^\\\\[a-zA-Z0-9._-]+\\/.test(rawSelectedText.trim())) {
    return { target: "unc_path", length };
  }
  if (activeEl?.closest("[data-ai-prompt], .centro-ia-shell")) {
    return { target: "prompt", length };
  }
  return { target: "generic", length };
}

/**
 * Extrae una etiqueta segura de botón/enlace sin leer valores de formularios ni datos sensibles.
 */
export function extractSafeElementLabel(el: Element): string {
  const explicit = el.getAttribute("data-track")?.trim();
  if (explicit) return explicit.slice(0, 64);
  const aria = el.getAttribute("aria-label")?.trim();
  if (aria) return aria.slice(0, 64);
  const title = el.getAttribute("title")?.trim();
  if (title) return title.slice(0, 64);
  const text = (el.textContent ?? "").replace(/\s+/g, " ").trim();
  if (text && text.length <= 64) return text;
  if (text.length > 64) return `${text.slice(0, 61)}…`;
  return el.tagName.toLowerCase();
}
