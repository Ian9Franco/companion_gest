import {
  AiProviderError,
  tryParseJsonOutput,
  type AiGenerateRequest,
  type AiGenerateResult,
} from "./types";

const GEMINI_INTERACTIONS_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";
const GEMINI_GENERATE_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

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

function extractGeminiText(data: GeminiInteractionResponse | null): string {
  if (!data) return "";
  if (typeof data.output_text === "string" && data.output_text.trim()) {
    return data.output_text.trim();
  }
  if (Array.isArray(data.outputs)) {
    const parts: string[] = [];
    for (const out of data.outputs) {
      if (typeof out.text === "string" && out.text) parts.push(out.text);
      if (Array.isArray(out.content)) {
        for (const c of out.content) {
          if (typeof c.text === "string" && c.text) parts.push(c.text);
        }
      }
    }
    const joined = parts.join("").trim();
    if (joined) return joined;
  }
  return (
    data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? "")
      .join("")
      .trim() ?? ""
  );
}

function mapGeminiError(res: Response, data: GeminiInteractionResponse | null): AiProviderError {
  const msg = data?.error?.message || `Gemini HTTP ${res.status}`;
  if (res.status === 401 || res.status === 403 || msg.toLowerCase().includes("api key")) {
    return new AiProviderError("API key de Gemini inválida o sin permisos.", 401, "invalid_key");
  }
  if (res.status === 429) {
    return new AiProviderError(
      "Se alcanzó el límite de requests de Gemini. Probá de nuevo en unos minutos.",
      429,
      "rate_limit",
    );
  }
  return new AiProviderError(msg, res.status, "provider_error");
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
  if (!res.ok) throw mapGeminiError(res, data);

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
    const body: Record<string, unknown> = {
      model,
      input: req.prompt,
      ...(req.systemPrompt?.trim() ? { system_instruction: req.systemPrompt.trim() } : {}),
      ...(req.outputFormat === "json"
        ? { generation_config: { response_mime_type: "application/json" } }
        : {}),
    };

    const res = await fetch(GEMINI_INTERACTIONS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": req.apiKey,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
      cache: "no-store",
    });

    const data = (await res.json().catch(() => null)) as GeminiInteractionResponse | null;

    if (!res.ok) {
      // Fallback limpio si la key/modelo solo soporta generateContent clásico
      if (res.status === 404) {
        return await callGenerateContentFallback(req, model, controller.signal, started);
      }
      throw mapGeminiError(res, data);
    }

    const text = extractGeminiText(data);
    if (!text) {
      throw new AiProviderError("Gemini devolvió una respuesta vacía.", 502, "bad_response");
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
