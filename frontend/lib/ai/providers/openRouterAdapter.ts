import {
  AiProviderError,
  tryParseJsonOutput,
  type AiGenerateRequest,
  type AiGenerateResult,
} from "./types";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

interface OpenRouterResponse {
  choices?: Array<{
    message?: { content?: string };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
  };
  error?: { message?: string };
}

export async function generateWithOpenRouter(req: AiGenerateRequest): Promise<AiGenerateResult> {
  const started = Date.now();
  const model = req.modelId.trim() || "google/gemini-2.5-flash";

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), req.timeoutMs ?? 45_000);

  try {
    const messages: Array<{ role: "system" | "user"; content: string }> = [];
    if (req.systemPrompt?.trim()) {
      messages.push({ role: "system", content: req.systemPrompt.trim() });
    }
    messages.push({ role: "user", content: req.prompt });

    const res = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${req.apiKey}`,
        "X-Title": "Companion Gest",
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.45,
        ...(req.outputFormat === "json" ? { response_format: { type: "json_object" } } : {}),
      }),
      signal: controller.signal,
      cache: "no-store",
    });

    const data = (await res.json().catch(() => null)) as OpenRouterResponse | null;
    if (!res.ok) {
      const msg = data?.error?.message || `OpenRouter HTTP ${res.status}`;
      if (res.status === 401 || res.status === 403) {
        throw new AiProviderError("API key de OpenRouter inválida o revocada.", 401, "invalid_key");
      }
      if (res.status === 429) {
        throw new AiProviderError(
          "Se alcanzó el límite de requests de OpenRouter. Probá en unos minutos.",
          429,
          "rate_limit",
        );
      }
      throw new AiProviderError(msg, res.status, "provider_error");
    }

    const text = data?.choices?.[0]?.message?.content?.trim() ?? "";
    if (!text) {
      throw new AiProviderError("OpenRouter devolvió una respuesta vacía.", 502, "bad_response");
    }

    return {
      text,
      json: req.outputFormat === "json" ? tryParseJsonOutput(text) : undefined,
      promptTokens: data?.usage?.prompt_tokens,
      completionTokens: data?.usage?.completion_tokens,
      latencyMs: Date.now() - started,
    };
  } catch (err) {
    if (err instanceof AiProviderError) throw err;
    if (err instanceof Error && err.name === "AbortError") {
      throw new AiProviderError("La consulta a OpenRouter superó el tiempo máximo.", 504, "timeout");
    }
    throw new AiProviderError(
      err instanceof Error ? err.message : "Error de red al consultar OpenRouter.",
      502,
      "provider_error",
    );
  } finally {
    clearTimeout(timer);
  }
}
