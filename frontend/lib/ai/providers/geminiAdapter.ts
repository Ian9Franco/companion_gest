import {
  AiProviderError,
  tryParseJsonOutput,
  type AiGenerateRequest,
  type AiGenerateResult,
} from "./types";

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

interface GeminiResponse {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
  }>;
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
  };
  error?: { message?: string; status?: string };
}

export async function generateWithGemini(req: AiGenerateRequest): Promise<AiGenerateResult> {
  const started = Date.now();
  const model = req.modelId.trim() || "gemini-2.5-flash";
  const url = `${GEMINI_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(req.apiKey)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), req.timeoutMs ?? 45_000);

  try {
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
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
      cache: "no-store",
    });

    const data = (await res.json().catch(() => null)) as GeminiResponse | null;
    if (!res.ok) {
      const msg = data?.error?.message || `Gemini HTTP ${res.status}`;
      if (res.status === 401 || res.status === 403 || msg.toLowerCase().includes("api key")) {
        throw new AiProviderError("API key de Gemini inválida o sin permisos.", 401, "invalid_key");
      }
      if (res.status === 429) {
        throw new AiProviderError(
          "Se alcanzó el límite de requests de Gemini. Probá de nuevo en unos minutos.",
          429,
          "rate_limit",
        );
      }
      throw new AiProviderError(msg, res.status, "provider_error");
    }

    const text =
      data?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? "")
        .join("")
        .trim() ?? "";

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
