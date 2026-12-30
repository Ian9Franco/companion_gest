export type AiProviderId = "gemini" | "openrouter";
export type AiOutputFormat = "markdown" | "json";

export interface AiGenerateRequest {
  apiKey: string;
  modelId: string;
  prompt: string;
  systemPrompt?: string;
  outputFormat?: AiOutputFormat;
  timeoutMs?: number;
}

export interface AiGenerateResult {
  text: string;
  json?: unknown;
  promptTokens?: number;
  completionTokens?: number;
  latencyMs: number;
}

export class AiProviderError extends Error {
  status: number;
  code: "invalid_key" | "rate_limit" | "timeout" | "bad_response" | "provider_error";

  constructor(
    message: string,
    status: number,
    code: AiProviderError["code"],
  ) {
    super(message);
    this.name = "AiProviderError";
    this.status = status;
    this.code = code;
  }
}

export const AI_PROVIDER_DEFAULTS: Record<
  AiProviderId,
  { label: string; defaultModel: string; models: string[]; placeholder: string }
> = {
  gemini: {
    label: "Google AI Studio (Gemini)",
    defaultModel: "gemini-3.5-flash-lite",
    models: [
      "gemini-3.5-flash-lite",
      "gemini-4-hydrogen",
      "gemini-3.5-flash",
      "gemini-2.5-flash",
    ],
    placeholder: "AIzaSy... / AQ....",
  },
  openrouter: {
    label: "OpenRouter",
    defaultModel: "google/gemini-2.5-flash",
    models: [
      "google/gemini-2.5-flash",
      "anthropic/claude-3.5-sonnet",
      "openai/gpt-4o-mini",
    ],
    placeholder: "sk-or-v1-...",
  },
};

export function tryParseJsonOutput(raw: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      try {
        return JSON.parse(fenced[1].trim());
      } catch {
        return undefined;
      }
    }
    return undefined;
  }
}
