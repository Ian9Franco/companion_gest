import { NextRequest, NextResponse } from "next/server";
import { hasAiEncryptionKey, unsealAiApiKey } from "@/lib/ai/credentialCrypto";
import { generateWithGemini } from "@/lib/ai/providers/geminiAdapter";
import { generateWithOpenRouter } from "@/lib/ai/providers/openRouterAdapter";
import {
  AiProviderError,
  type AiOutputFormat,
  type AiProviderId,
} from "@/lib/ai/providers/types";
import { ensure } from "@/lib/drive/server";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import { isSupabaseSchemaCacheMiss } from "@/lib/meta/supabaseSchema";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

const MAX_PROMPT_CHARS = 65_000;

function startOfUtcDayIso(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
}

export async function POST(request: NextRequest) {
  try {
    const { flavor, uid } = await metaFlavorMemberSession();
    const db = getSupabaseAdminClient();
    ensure(db, "Falta configurar Supabase en el servidor.", 503);
    ensure(
      hasAiEncryptionKey(),
      "Falta configurar AI_CREDENTIAL_ENCRYPTION_KEY (o META_TOKEN_ENCRYPTION_KEY) en el servidor.",
      503,
    );

    const body = (await request.json().catch(() => ({}))) as {
      clientId?: string | null;
      preset?: string;
      windowDays?: number;
      prompt?: string;
      systemPrompt?: string;
      outputFormat?: AiOutputFormat;
      provider?: AiProviderId;
    };

    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (!prompt) {
      return NextResponse.json({ ok: false, error: "El prompt está vacío." }, { status: 400 });
    }
    if (prompt.length > MAX_PROMPT_CHARS) {
      return NextResponse.json(
        { ok: false, error: "El prompt supera el tamaño máximo permitido." },
        { status: 413 },
      );
    }

    // Buscar credencial activa del flavor
    let query = db
      .from("flavor_ai_credentials")
      .select("provider, model_id, encrypted_api_key, enabled, daily_request_limit")
      .eq("flavor_id", flavor)
      .eq("enabled", true);

    if (body.provider === "gemini" || body.provider === "openrouter") {
      query = query.eq("provider", body.provider);
    }

    const { data: credRows, error: credError } = await query
      .order("updated_at", { ascending: false })
      .limit(1);

    if (credError) {
      if (isSupabaseSchemaCacheMiss(credError)) {
        return NextResponse.json(
          { ok: false, code: "not_configured", error: "Falta aplicar la migración de IA en Supabase." },
          { status: 503 },
        );
      }
      throw credError;
    }

    const cred = credRows?.[0];
    if (!cred) {
      return NextResponse.json(
        {
          ok: false,
          code: "not_configured",
          error: "Este flavor no tiene una API key de IA activa configurada.",
        },
        { status: 422 },
      );
    }

    // Verificar cuota diaria del flavor
    const dailyLimit = Number(cred.daily_request_limit ?? 100);
    const { count: todayCount } = await db
      .from("client_ai_runs")
      .select("id", { count: "exact", head: true })
      .eq("flavor_id", flavor)
      .gte("created_at", startOfUtcDayIso());

    if ((todayCount ?? 0) >= dailyLimit) {
      return NextResponse.json(
        {
          ok: false,
          code: "quota_exceeded",
          error: `Se alcanzó el límite diario de ${dailyLimit} ejecuciones de IA para este flavor.`,
        },
        { status: 429 },
      );
    }

    const provider = String(cred.provider) as AiProviderId;
    const modelId = String(cred.model_id);
    const apiKey = unsealAiApiKey(String(cred.encrypted_api_key), flavor);
    const outputFormat: AiOutputFormat = body.outputFormat === "json" ? "json" : "markdown";

    const reqPayload = {
      apiKey,
      modelId,
      prompt,
      systemPrompt: typeof body.systemPrompt === "string" ? body.systemPrompt : undefined,
      outputFormat,
    };

    const result =
      provider === "gemini"
        ? await generateWithGemini(reqPayload)
        : await generateWithOpenRouter(reqPayload);

    // Registrar ejecución para auditoría y memoria histórica (Etapa 3)
    const { data: runRow } = await db
      .from("client_ai_runs")
      .insert({
        flavor_id: flavor,
        client_id: typeof body.clientId === "string" && body.clientId.trim() ? body.clientId.trim() : null,
        preset: typeof body.preset === "string" && body.preset.trim() ? body.preset.trim().slice(0, 64) : "custom",
        window_days: Number.isFinite(Number(body.windowDays)) ? Math.round(Number(body.windowDays)) : 7,
        provider,
        model_id: modelId,
        output_format: outputFormat,
        output_text: result.text,
        output_json: result.json ?? null,
        prompt_tokens: result.promptTokens ?? null,
        completion_tokens: result.completionTokens ?? null,
        latency_ms: result.latencyMs,
        triggered_by: "manual",
        created_by: uid ?? null,
      })
      .select("id")
      .maybeSingle();

    return NextResponse.json({
      ok: true,
      runId: runRow?.id ? String(runRow.id) : null,
      provider,
      modelId,
      text: result.text,
      json: result.json ?? null,
      usage: {
        promptTokens: result.promptTokens ?? null,
        completionTokens: result.completionTokens ?? null,
        latencyMs: result.latencyMs,
      },
    });
  } catch (err) {
    if (err instanceof DriveError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
    }
    if (err instanceof AiProviderError) {
      return NextResponse.json(
        { ok: false, error: err.message, code: err.code },
        { status: err.status },
      );
    }
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Error ejecutando IA." },
      { status: 500 },
    );
  }
}
