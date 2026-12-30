import { NextRequest, NextResponse } from "next/server";
import {
  aiKeyLast4,
  fingerprintAiApiKey,
  hasAiEncryptionKey,
  sealAiApiKey,
} from "@/lib/ai/credentialCrypto";
import { generateWithGemini } from "@/lib/ai/providers/geminiAdapter";
import { generateWithOpenRouter } from "@/lib/ai/providers/openRouterAdapter";
import {
  AI_PROVIDER_DEFAULTS,
  AiProviderError,
  type AiProviderId,
} from "@/lib/ai/providers/types";
import { ensure } from "@/lib/drive/server";
import { DriveError, metaAdminSession, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseSchemaCacheMiss } from "@/lib/meta/supabaseSchema";

function isProvider(raw: unknown): raw is AiProviderId {
  return raw === "gemini" || raw === "openrouter";
}

function startOfUtcDayIso(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
}

async function pingProvider(provider: AiProviderId, apiKey: string, modelId: string): Promise<void> {
  const req = {
    apiKey,
    modelId,
    prompt: "Respondé únicamente con la palabra OK.",
    timeoutMs: 15_000,
  };
  if (provider === "gemini") await generateWithGemini(req);
  else await generateWithOpenRouter(req);
}

/**
 * Devuelve el estado no-secreto de la credencial de IA del flavor activo.
 * Nunca expone la API key cifrada ni descifrada.
 */
export async function GET() {
  try {
    const { flavor } = await metaFlavorMemberSession();
    const db = getSupabaseAdminClient();
    ensure(db, "Falta configurar Supabase en el servidor.", 503);

    const { data: rows, error } = await db
      .from("flavor_ai_credentials")
      .select(
        "id, provider, model_id, key_last4, enabled, daily_request_limit, last_tested_at, last_error, updated_at",
      )
      .eq("flavor_id", flavor)
      .order("updated_at", { ascending: false });

    if (error) {
      if (isSupabaseSchemaCacheMiss(error)) {
        return NextResponse.json({
          ok: true,
          migrationPending: true,
          encryptionReady: hasAiEncryptionKey(),
          configured: false,
          enabled: false,
          credentials: [],
          todayCount: 0,
        });
      }
      throw error;
    }

    const credentials = (rows ?? []).map((r) => ({
      id: String(r.id),
      provider: String(r.provider) as AiProviderId,
      modelId: String(r.model_id),
      keyLast4: String(r.key_last4),
      enabled: Boolean(r.enabled),
      dailyRequestLimit: Number(r.daily_request_limit ?? 100),
      lastTestedAt: r.last_tested_at ? String(r.last_tested_at) : null,
      lastError: r.last_error ? String(r.last_error) : null,
      updatedAt: r.updated_at ? String(r.updated_at) : null,
    }));

    const primary = credentials.find((c) => c.enabled) ?? credentials[0] ?? null;

    let todayCount = 0;
    const { count } = await db
      .from("client_ai_runs")
      .select("id", { count: "exact", head: true })
      .eq("flavor_id", flavor)
      .gte("created_at", startOfUtcDayIso());
    todayCount = count ?? 0;

    return NextResponse.json({
      ok: true,
      encryptionReady: hasAiEncryptionKey(),
      configured: credentials.length > 0,
      enabled: Boolean(primary?.enabled),
      provider: primary?.provider ?? null,
      modelId: primary?.modelId ?? null,
      keyLast4: primary?.keyLast4 ?? null,
      dailyRequestLimit: primary?.dailyRequestLimit ?? 100,
      lastTestedAt: primary?.lastTestedAt ?? null,
      lastError: primary?.lastError ?? null,
      todayCount,
      credentials,
    });
  } catch (err) {
    if (err instanceof DriveError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Error leyendo credenciales de IA." },
      { status: 500 },
    );
  }
}

/**
 * Carga o rota la API key del flavor (solo admin). Prueba la key antes de cifrarla y guardarla.
 */
export async function POST(request: NextRequest) {
  try {
    const { db, flavor, uid } = await metaAdminSession();
    ensure(
      hasAiEncryptionKey(),
      "Falta configurar AI_CREDENTIAL_ENCRYPTION_KEY (o META_TOKEN_ENCRYPTION_KEY) en el servidor.",
      503,
    );

    const body = (await request.json().catch(() => ({}))) as {
      provider?: unknown;
      apiKey?: unknown;
      modelId?: unknown;
      dailyRequestLimit?: unknown;
      skipTest?: unknown;
    };

    if (!isProvider(body.provider)) {
      return NextResponse.json(
        { ok: false, error: "Proveedor inválido. Usá 'gemini' u 'openrouter'." },
        { status: 400 },
      );
    }

    const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
    if (apiKey.length < 12) {
      return NextResponse.json(
        { ok: false, error: "Ingresá una API key válida." },
        { status: 400 },
      );
    }

    const modelId =
      typeof body.modelId === "string" && body.modelId.trim()
        ? body.modelId.trim().slice(0, 120)
        : AI_PROVIDER_DEFAULTS[body.provider].defaultModel;

    const rawLimit = Number(body.dailyRequestLimit);
    const dailyRequestLimit =
      Number.isFinite(rawLimit) && rawLimit >= 1 && rawLimit <= 5000
        ? Math.round(rawLimit)
        : 100;

    if (body.skipTest !== true) {
      await pingProvider(body.provider, apiKey, modelId);
    }

    const now = new Date().toISOString();
    const { error } = await db.from("flavor_ai_credentials").upsert(
      {
        flavor_id: flavor,
        provider: body.provider,
        model_id: modelId,
        encrypted_api_key: sealAiApiKey(apiKey, flavor),
        key_fingerprint: fingerprintAiApiKey(apiKey),
        key_last4: aiKeyLast4(apiKey),
        enabled: true,
        daily_request_limit: dailyRequestLimit,
        last_tested_at: body.skipTest === true ? null : now,
        last_error: null,
        updated_by: uid ?? null,
        updated_at: now,
      },
      { onConflict: "flavor_id,provider" },
    );

    if (error) {
      if (isSupabaseSchemaCacheMiss(error)) {
        return NextResponse.json(
          {
            ok: false,
            error: "Falta aplicar la migración 20261230003000_ai_credentials_and_runs.sql en Supabase.",
          },
          { status: 503 },
        );
      }
      throw error;
    }

    return NextResponse.json({
      ok: true,
      provider: body.provider,
      modelId,
      keyLast4: aiKeyLast4(apiKey),
      enabled: true,
      dailyRequestLimit,
    });
  } catch (err) {
    if (err instanceof DriveError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
    }
    if (err instanceof AiProviderError) {
      return NextResponse.json({ ok: false, error: err.message, code: err.code }, { status: err.status });
    }
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Error guardando credencial de IA." },
      { status: 500 },
    );
  }
}

/**
 * Actualiza enabled (kill-switch), modelo o límite diario sin reingresar la key (solo admin).
 */
export async function PATCH(request: NextRequest) {
  try {
    const { db, flavor, uid } = await metaAdminSession();
    const body = (await request.json().catch(() => ({}))) as {
      provider?: unknown;
      enabled?: unknown;
      modelId?: unknown;
      dailyRequestLimit?: unknown;
    };

    if (!isProvider(body.provider)) {
      return NextResponse.json({ ok: false, error: "Proveedor inválido." }, { status: 400 });
    }

    const updates: Record<string, unknown> = {
      updated_by: uid ?? null,
      updated_at: new Date().toISOString(),
    };
    if (typeof body.enabled === "boolean") updates.enabled = body.enabled;
    if (typeof body.modelId === "string" && body.modelId.trim()) {
      updates.model_id = body.modelId.trim().slice(0, 120);
    }
    const rawLimit = Number(body.dailyRequestLimit);
    if (Number.isFinite(rawLimit) && rawLimit >= 1 && rawLimit <= 5000) {
      updates.daily_request_limit = Math.round(rawLimit);
    }

    const { error } = await db
      .from("flavor_ai_credentials")
      .update(updates)
      .eq("flavor_id", flavor)
      .eq("provider", body.provider);

    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof DriveError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Error actualizando credencial de IA." },
      { status: 500 },
    );
  }
}

/**
 * Revoca y elimina la credencial de IA del flavor (solo admin).
 */
export async function DELETE(request: NextRequest) {
  try {
    const { db, flavor } = await metaAdminSession();
    const provider = request.nextUrl.searchParams.get("provider");
    if (!isProvider(provider)) {
      return NextResponse.json({ ok: false, error: "Indicá ?provider=gemini u openrouter." }, { status: 400 });
    }

    const { error } = await db
      .from("flavor_ai_credentials")
      .delete()
      .eq("flavor_id", flavor)
      .eq("provider", provider);

    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof DriveError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Error eliminando credencial de IA." },
      { status: 500 },
    );
  }
}
