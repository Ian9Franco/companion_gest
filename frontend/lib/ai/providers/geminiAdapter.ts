import {
  AiProviderError,
  tryParseJsonOutput,
  type AiGenerateRequest,
  type AiGenerateResult,
} from "./types";

const GEMINI_INTERACTIONS_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";
const GEMINI_GENERATE_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

export const GEMINI_WEB_TOOLS = [
  { type: "url_context" },
  { type: "google_search" },
] as const;

export const ANTI_HALLUCINATION_INSTRUCTION = [
  "Reglas de veracidad y búsqueda en tiempo real:",
  "- Usá la herramienta `google_search` cuando te pregunten por noticias actuales, hechos recientes, datos de hoy o información externa que necesites verificar.",
  "- Usá la herramienta `url_context` cuando el usuario comparta una URL, repositorio o fuente externa, para leer su contenido real antes de responder.",
  "- Si no podés acceder a una URL, un archivo o un dato verificable, decilo explícitamente en una oración. Nunca inventes tecnologías, código, noticias ni métricas.",
  "- Respondé en español, de forma directa y concisa.",
].join("\n");

export function buildGeminiSystemInstruction(custom?: string): string {
  const today = new Date().toLocaleDateString("es-AR", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "America/Argentina/Buenos_Aires",
  });
  const base = `${ANTI_HALLUCINATION_INSTRUCTION}\nFecha actual: ${today}.`;
  const trimmed = custom?.trim();
  return trimmed ? `${base}\n\n${trimmed}` : base;
}

export function isHighDemandOrOverloaded(status: number, msg: string): boolean {
  const lower = msg.toLowerCase();
  return (
    status === 503 ||
    lower.includes("high demand") ||
    lower.includes("overloaded") ||
    lower.includes("spikes in demand")
  );
}

interface GeminiInteractionResponse {
  outputs?: Array<{
    type?: string;
    text?: string;
    content?: Array<{ text?: string }>;
  }>;
  output_text?: string;
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
  }>;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    total_input_tokens?: number;
    total_output_tokens?: number;
  };
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
  };
  error?: { message?: string; status?: string };
}

function collectTextDeep(node: unknown, out: string[], depth = 0): void {
  if (!node || depth > 8) return;
  if (typeof node === "string") return;
  if (Array.isArray(node)) {
    for (const item of node) collectTextDeep(item, out, depth + 1);
    return;
  }
  if (typeof node !== "object") return;
  const obj = node as Record<string, unknown>;
  // Ignorar bloques internos de razonamiento ("thought")
  if (obj.type === "thought" || obj.type === "thinking" || obj.thought === true) {
    return;
  }
  if (typeof obj.text === "string" && obj.text.trim()) {
    out.push(obj.text);
  }
  for (const key of ["outputs", "output", "steps", "messages", "content", "parts", "candidates", "delta", "result", "response"]) {
    if (key in obj) collectTextDeep(obj[key], out, depth + 1);
  }
}

function extractGeminiText(data: GeminiInteractionResponse | null): string {
  if (!data) return "";
  if (typeof data.output_text === "string" && data.output_text.trim()) {
    return data.output_text.trim();
  }
  const collected: string[] = [];
  collectTextDeep(data, collected);
  if (collected.length > 0) {
    return collected.join("").trim();
  }
  return "";
}

export function mapGeminiErrorMessage(status: number, rawMessage?: string, model?: string): string {
  const msg = rawMessage || `Gemini HTTP ${status}`;
  if (status === 401 || status === 403 || msg.toLowerCase().includes("api key")) {
    return "API key de Gemini inválida o sin permisos.";
  }
  if (status === 429) {
    return "Se alcanzó el límite de requests de Gemini. Probá de nuevo en unos minutos o cambiá de modelo.";
  }
  if (isHighDemandOrOverloaded(status, msg)) {
    const label = model ? ` (${model})` : "";
    return `El modelo de Gemini${label} está con alta demanda temporal en Google. Probá con otro modelo (ej. gemini-3.5-flash-lite) o reintentá en unos minutos.`;
  }
  return msg;
}

function mapGeminiError(
  res: Response,
  data: GeminiInteractionResponse | null,
  model?: string,
): AiProviderError {
  const raw = data?.error?.message || `Gemini HTTP ${res.status}`;
  const friendly = mapGeminiErrorMessage(res.status, raw, model);
  if (res.status === 401 || res.status === 403 || raw.toLowerCase().includes("api key")) {
    return new AiProviderError(friendly, 401, "invalid_key");
  }
  if (res.status === 429) {
    return new AiProviderError(friendly, 429, "rate_limit");
  }
  return new AiProviderError(friendly, res.status, "provider_error");
}

async function callGenerateContentFallback(
  req: AiGenerateRequest,
  model: string,
  signal: AbortSignal,
  started: number,
): Promise<AiGenerateResult> {
  const url = `${GEMINI_GENERATE_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(req.apiKey)}`;
  const body: Record<string, unknown> = {
    contents: [{ role: "user", parts: [{ text: req.prompt }] }],
    generationConfig: {
      temperature: 0.45,
      ...(req.outputFormat === "json" ? { responseMimeType: "application/json" } : {}),
    },
  };
  if (req.systemPrompt?.trim()) {
    body.systemInstruction = { parts: [{ text: req.systemPrompt.trim() }] };
  }

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": req.apiKey,
    },
    body: JSON.stringify(body),
    signal,
    cache: "no-store",
  });

  const data = (await res.json().catch(() => null)) as GeminiInteractionResponse | null;
  if (!res.ok) throw mapGeminiError(res, data, model);

  const text = extractGeminiText(data);
  if (!text) {
    throw new AiProviderError("Gemini devolvió una respuesta vacía.", 502, "bad_response");
  }

  return {
    text,
    json: req.outputFormat === "json" ? tryParseJsonOutput(text) : undefined,
    promptTokens: data?.usageMetadata?.promptTokenCount,
    completionTokens: data?.usageMetadata?.candidatesTokenCount,
    latencyMs: Date.now() - started,
  };
}

/**
 * Ejecuta Gemini usando primero la nueva Interactions API (`/v1beta/interactions`)
 * con header `x-goog-api-key`, y si el endpoint no aplica hace fallback a `generateContent`.
 */
export async function generateWithGemini(req: AiGenerateRequest): Promise<AiGenerateResult> {
  const started = Date.now();
  const model = req.modelId.trim() || "gemini-3.5-flash-lite";

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), req.timeoutMs ?? 45_000);

  try {
    const systemInstruction = buildGeminiSystemInstruction(req.systemPrompt);
    const useWebTools = req.outputFormat !== "json";
    const baseBody: Record<string, unknown> = {
      model,
      input: req.prompt,
      system_instruction: systemInstruction,
      ...(req.outputFormat === "json"
        ? { generation_config: { response_mime_type: "application/json" } }
        : {}),
    };

    const callInteractions = async (withTools: boolean) =>
      fetch(GEMINI_INTERACTIONS_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": req.apiKey,
        },
        body: JSON.stringify(withTools ? { ...baseBody, tools: GEMINI_WEB_TOOLS } : baseBody),
        signal: controller.signal,
        cache: "no-store",
      });

    let res = await callInteractions(useWebTools);
    if (!res.ok && res.status === 400 && useWebTools) {
      res = await callInteractions(false);
    }

    const data = (await res.json().catch(() => null)) as GeminiInteractionResponse | null;

    if (!res.ok) {
      // Fallback limpio si la key/modelo solo soporta generateContent clásico
      if (res.status === 404) {
        return await callGenerateContentFallback(req, model, controller.signal, started);
      }
      throw mapGeminiError(res, data, model);
    }

    const text = extractGeminiText(data);
    if (!text) {
      const keys = data && typeof data === "object" ? Object.keys(data).join(", ") : "null";
      throw new AiProviderError(
        `Gemini devolvió una respuesta sin texto (campos: ${keys}).`,
        502,
        "bad_response",
      );
    }

    return {
      text,
      json: req.outputFormat === "json" ? tryParseJsonOutput(text) : undefined,
      promptTokens: data?.usage?.input_tokens ?? data?.usage?.total_input_tokens ?? data?.usageMetadata?.promptTokenCount,
      completionTokens: data?.usage?.output_tokens ?? data?.usage?.total_output_tokens ?? data?.usageMetadata?.candidatesTokenCount,
      latencyMs: Date.now() - started,
    };
  } catch (err) {
    if (err instanceof AiProviderError) throw err;
    if (err instanceof Error && err.name === "AbortError") {
      throw new AiProviderError("La consulta a Gemini superó el tiempo máximo.", 504, "timeout");
    }
    throw new AiProviderError(
      err instanceof Error ? err.message : "Error de red al consultar Gemini.",
      502,
      "provider_error",
    );
  } finally {
    clearTimeout(timer);
  }
}
