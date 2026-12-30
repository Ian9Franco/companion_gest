import { NextRequest } from "next/server";
import { hasAiEncryptionKey, unsealAiApiKey } from "@/lib/ai/credentialCrypto";
import {
  GEMINI_WEB_TOOLS,
  buildGeminiSystemInstruction,
  generateWithGemini,
  mapGeminiErrorMessage,
} from "@/lib/ai/providers/geminiAdapter";
import { generateWithOpenRouter } from "@/lib/ai/providers/openRouterAdapter";
import type { AiProviderId } from "@/lib/ai/providers/types";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

const GEMINI_INTERACTIONS_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const MAX_PROMPT_CHARS = 65_000;

function startOfUtcDayIso(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
}

function encodeSse(event: string, data: unknown): Uint8Array {
  return new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function extractGeminiStreamDeltas(
  obj: Record<string, unknown>,
  thoughts: string[],
  texts: string[],
  depth = 0,
): void {
  if (depth > 6) return;
  const type = typeof obj.type === "string" ? obj.type.toLowerCase() : "";
  const isThought =
    type.includes("thought") || type.includes("thinking") || type.includes("reasoning") || obj.thought === true;

  if (typeof obj.output_text === "string" && obj.output_text) {
    texts.push(obj.output_text);
  }
  if (typeof obj.text === "string" && obj.text) {
    if (isThought) thoughts.push(obj.text);
    else texts.push(obj.text);
  }
  if (typeof obj.delta === "string" && obj.delta) {
    if (isThought) thoughts.push(obj.delta);
    else texts.push(obj.delta);
  }
  if (typeof obj.thought === "string" && obj.thought) {
    thoughts.push(obj.thought);
  }

  for (const key of ["delta", "output", "outputs", "content", "parts", "candidates", "step"]) {
    const val = obj[key];
    if (Array.isArray(val)) {
      for (const item of val) {
        if (item && typeof item === "object") {
          extractGeminiStreamDeltas(item as Record<string, unknown>, thoughts, texts, depth + 1);
        }
      }
    } else if (val && typeof val === "object") {
      extractGeminiStreamDeltas(val as Record<string, unknown>, thoughts, texts, depth + 1);
    }
  }
}

export async function POST(request: NextRequest) {
  let flavor = "";
  let uid = "";
  try {
    const session = await metaFlavorMemberSession();
    flavor = session.flavor;
    uid = session.uid;
  } catch (err) {
    const status = err instanceof DriveError ? err.status : 401;
    return new Response(JSON.stringify({ ok: false, error: "Iniciá sesión." }), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  }

  const db = getSupabaseAdminClient();
  if (!db || !hasAiEncryptionKey()) {
    return new Response(
      JSON.stringify({ ok: false, error: "Falta configurar Supabase o la clave de cifrado IA." }),
      { status: 503, headers: { "Content-Type": "application/json" } },
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    credentialId?: string | null;
    modelOverride?: string | null;
    clientId?: string | null;
    preset?: string;
    windowDays?: number;
    prompt?: string;
    systemPrompt?: string;
  };

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (!prompt || prompt.length > MAX_PROMPT_CHARS) {
    return new Response(
      JSON.stringify({ ok: false, error: !prompt ? "El prompt está vacío." : "Prompt demasiado grande." }),
      { status: !prompt ? 400 : 413, headers: { "Content-Type": "application/json" } },
    );
  }

  const { data: credRows } = await db
    .from("flavor_ai_credentials")
    .select(
      "id, provider, model_id, encrypted_api_key, enabled, daily_request_limit, owner_user_id, owner_name, is_shared",
    )
    .eq("flavor_id", flavor)
    .eq("enabled", true)
    .order("updated_at", { ascending: false });

  const usable = (credRows ?? []).filter((r) => {
    const ownerId = r.owner_user_id ? String(r.owner_user_id) : null;
    return ownerId === uid || Boolean(r.is_shared) || ownerId === null;
  });

  const requestedId = typeof body.credentialId === "string" ? body.credentialId.trim() : "";
  const cred =
    (requestedId ? usable.find((r) => String(r.id) === requestedId) : null) ??
    usable.find((r) => r.owner_user_id && String(r.owner_user_id) === uid) ??
    usable[0] ??
    null;

  if (!cred) {
    return new Response(
      JSON.stringify({
        ok: false,
        code: "not_configured",
        error: "No hay una API key activa (ni propia ni compartida) en este flavor.",
      }),
      { status: 422, headers: { "Content-Type": "application/json" } },
    );
  }

  const dailyLimit = Number(cred.daily_request_limit ?? 100);
  const { count: todayCount } = await db
    .from("client_ai_runs")
    .select("id", { count: "exact", head: true })
    .eq("flavor_id", flavor)
    .gte("created_at", startOfUtcDayIso());

  if ((todayCount ?? 0) >= dailyLimit) {
    return new Response(
      JSON.stringify({ ok: false, error: `Límite diario (${dailyLimit}) alcanzado.` }),
      { status: 429, headers: { "Content-Type": "application/json" } },
    );
  }

  const provider = String(cred.provider) as AiProviderId;
  const modelId =
    typeof body.modelOverride === "string" && body.modelOverride.trim()
      ? body.modelOverride.trim().slice(0, 120)
      : String(cred.model_id);
  const apiKey = unsealAiApiKey(String(cred.encrypted_api_key), flavor);
  const ownerId = cred.owner_user_id ? String(cred.owner_user_id) : null;
  const ownerName = cred.owner_name ? String(cred.owner_name) : ownerId === null ? "Equipo" : "Usuario";
  const isMine = ownerId === uid;

  const stream = new ReadableStream({
    async start(controller) {
      const started = Date.now();
      let fullText = "";

      const emit = (event: string, data: unknown) => {
        try {
          controller.enqueue(encodeSse(event, data));
        } catch {
          /* client disconnected */
        }
      };

      emit("meta", {
        provider,
        modelId,
        usedCredential: { id: String(cred.id), ownerName, isMine },
      });

      const upstreamAbort = new AbortController();
      const timeoutId = setTimeout(() => upstreamAbort.abort(), 45_000);
      const onClientAbort = () => upstreamAbort.abort();
      request.signal.addEventListener("abort", onClientAbort, { once: true });

      try {
        if (provider === "gemini") {
          const systemInstruction = buildGeminiSystemInstruction(body.systemPrompt);
          const fetchGeminiStream = (withTools: boolean) =>
            fetch(GEMINI_INTERACTIONS_URL, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": apiKey,
                Accept: "text/event-stream",
              },
              body: JSON.stringify({
                model: modelId,
                input: prompt,
                stream: true,
                system_instruction: systemInstruction,
                ...(withTools ? { tools: GEMINI_WEB_TOOLS } : {}),
              }),
              signal: upstreamAbort.signal,
              cache: "no-store",
            });

          let upstream = await fetchGeminiStream(true);
          if (!upstream.ok && upstream.status === 400) {
            upstream = await fetchGeminiStream(false);
          }

          const ctype = upstream.headers.get("content-type") ?? "";
          if (!upstream.ok) {
            const errJson = (await upstream.json().catch(() => null)) as
              | { error?: { message?: string } }
              | null;
            const rawMsg = errJson?.error?.message || `Gemini HTTP ${upstream.status}`;
            if (
              upstream.status === 401 ||
              upstream.status === 403 ||
              upstream.status === 429 ||
              upstream.status === 503 ||
              rawMsg.toLowerCase().includes("high demand") ||
              rawMsg.toLowerCase().includes("overloaded")
            ) {
              emit("error", {
                error: mapGeminiErrorMessage(upstream.status, rawMsg, modelId),
              });
              return;
            }
            const fallback = await generateWithGemini({
              apiKey,
              modelId,
              prompt,
              systemPrompt: body.systemPrompt,
            });
            fullText = fallback.text;
            emit("text", { delta: fallback.text });
          } else if (!upstream.body || !ctype.includes("text/event-stream")) {
            // Fallback limpio a llamada estándar si no devolvió SSE
            const fallback = await generateWithGemini({
              apiKey,
              modelId,
              prompt,
              systemPrompt: body.systemPrompt,
            });
            fullText = fallback.text;
            emit("text", { delta: fallback.text });
          } else {
            const reader = upstream.body.getReader();
            const decoder = new TextDecoder();
            let buffer = "";
            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split(/\r?\n/);
              buffer = lines.pop() ?? "";
              for (const line of lines) {
                if (!line.startsWith("data:")) continue;
                const payload = line.slice(5).trim();
                if (!payload || payload === "[DONE]") continue;
                try {
                  const json = JSON.parse(payload) as Record<string, unknown>;
                  const thoughts: string[] = [];
                  const texts: string[] = [];
                  extractGeminiStreamDeltas(json, thoughts, texts);
                  for (const th of thoughts) emit("thinking", { delta: th });
                  for (const tx of texts) {
                    fullText += tx;
                    emit("text", { delta: tx });
                  }
                } catch {
                  /* skip malformed chunk */
                }
              }
            }

            if (!fullText.trim()) {
              emit("error", {
                error: `El modelo ${modelId} finalizó sin devolver texto (posible formato no compatible o alta demanda en Google). Probá con gemini-3.5-flash-lite.`,
              });
              return;
            }
          }
        } else {
          const messages: Array<{ role: "system" | "user"; content: string }> = [];
          if (body.systemPrompt?.trim()) {
            messages.push({ role: "system", content: body.systemPrompt.trim() });
          }
          messages.push({ role: "user", content: prompt });

          const upstream = await fetch(OPENROUTER_URL, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${apiKey}`,
              "X-Title": "Companion Gest",
            },
            body: JSON.stringify({ model: modelId, messages, stream: true }),
            signal: upstreamAbort.signal,
            cache: "no-store",
          });

          const ctype = upstream.headers.get("content-type") ?? "";
          if (!upstream.ok || !upstream.body || !ctype.includes("text/event-stream")) {
            const fallback = await generateWithOpenRouter({
              apiKey,
              modelId,
              prompt,
              systemPrompt: body.systemPrompt,
            });
            fullText = fallback.text;
            emit("text", { delta: fallback.text });
          } else {
            const reader = upstream.body.getReader();
            const decoder = new TextDecoder();
            let buffer = "";
            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split(/\r?\n/);
              buffer = lines.pop() ?? "";
              for (const line of lines) {
                if (!line.startsWith("data:")) continue;
                const payload = line.slice(5).trim();
                if (!payload || payload === "[DONE]") continue;
                try {
                  const json = JSON.parse(payload) as {
                    choices?: Array<{
                      delta?: {
                        content?: string;
                        reasoning?: string;
                        reasoning_content?: string;
                      };
                    }>;
                  };
                  const delta = json.choices?.[0]?.delta;
                  const reasoning = delta?.reasoning || delta?.reasoning_content;
                  if (reasoning) emit("thinking", { delta: reasoning });
                  if (delta?.content) {
                    fullText += delta.content;
                    emit("text", { delta: delta.content });
                  }
                } catch {
                  /* skip malformed chunk */
                }
              }
            }
          }
        }

        const latencyMs = Date.now() - started;
        let runId: string | null = null;
        if (fullText.trim()) {
          const { data: runRow } = await db
            .from("client_ai_runs")
            .insert({
              flavor_id: flavor,
              client_id:
                typeof body.clientId === "string" && body.clientId.trim()
                  ? body.clientId.trim()
                  : null,
              preset:
                typeof body.preset === "string" && body.preset.trim()
                  ? body.preset.trim().slice(0, 64)
                  : "custom",
              window_days: Number.isFinite(Number(body.windowDays))
                ? Math.round(Number(body.windowDays))
                : 7,
              provider,
              model_id: modelId,
              output_format: "markdown",
              output_text: fullText,
              latency_ms: latencyMs,
              triggered_by: "manual",
              created_by: uid,
            })
            .select("id")
            .maybeSingle();
          runId = runRow?.id ? String(runRow.id) : null;
        }

        emit("done", { runId, latencyMs });
      } catch (err) {
        const isAbort = err instanceof Error && err.name === "AbortError";
        emit("error", {
          error: isAbort
            ? `El modelo ${modelId} tardó demasiado y se canceló la espera (45s). Probá con gemini-3.5-flash-lite.`
            : err instanceof Error
              ? err.message
              : "Error durante el streaming de IA.",
        });
      } finally {
        clearTimeout(timeoutId);
        request.signal.removeEventListener("abort", onClientAbort);
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
