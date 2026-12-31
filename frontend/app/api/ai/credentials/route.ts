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
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import { isSupabaseSchemaCacheMiss } from "@/lib/meta/supabaseSchema";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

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

async function loadOwnerProfileInfo(
  db: NonNullable<ReturnType<typeof getSupabaseAdminClient>>,
  uid: string,
): Promise<{ name: string; isAdmin: boolean }> {
  const { data } = await db
    .from("profiles")
    .select("display_name, username, app_role")
    .eq("id", uid)
    .maybeSingle();
  const rawName =
    (typeof data?.display_name === "string" && data.display_name.trim()) ||
    (typeof data?.username === "string" && data.username.trim()) ||
    "";
  return {
    name: rawName || "Usuario",
    isAdmin: data?.app_role === "admin",
  };
}

/**
 * Devuelve las credenciales de IA visibles para el usuario actual en el flavor:
 * - sus propias API keys (privadas o compartidas)
 * - API keys compartidas por otros miembros del equipo (o legacy sin dueño)
 * Nunca expone la API key cifrada ni descifrada.
 */
export async function GET() {
  try {
    const { flavor, uid } = await metaFlavorMemberSession();
    const db = getSupabaseAdminClient();
    ensure(db, "Falta configurar Supabase en el servidor.", 503);

    const { data: rows, error } = await db
      .from("flavor_ai_credentials")
      .select(
        "id, provider, model_id, key_last4, enabled, daily_request_limit, last_tested_at, last_error, updated_at, owner_user_id, owner_name, is_shared",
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

    const visible = (rows ?? []).filter((r) => {
      const ownerId = r.owner_user_id ? String(r.owner_user_id) : null;
      const isShared = Boolean(r.is_shared);
      return ownerId === uid || isShared || ownerId === null;
    });

    const credentials = visible.map((r) => {
      const ownerId = r.owner_user_id ? String(r.owner_user_id) : null;
      const isMine = ownerId === uid;
      const isLegacy = ownerId === null;
      return {
        id: String(r.id),
        provider: String(r.provider) as AiProviderId,
        modelId: String(r.model_id),
        keyLast4: String(r.key_last4),
        enabled: Boolean(r.enabled),
        dailyRequestLimit: Number(r.daily_request_limit ?? 100),
        lastTestedAt: r.last_tested_at ? String(r.last_tested_at) : null,
        lastError: r.last_error ? String(r.last_error) : null,
        updatedAt: r.updated_at ? String(r.updated_at) : null,
        ownerUserId: ownerId,
        ownerName: r.owner_name ? String(r.owner_name) : isLegacy ? "Equipo" : "Usuario",
        isShared: isLegacy ? true : Boolean(r.is_shared),
        isMine,
        isLegacy,
      };
    });

    // Prioriza la key propia activa, si no la primera compartida activa
    const primary =
      credentials.find((c) => c.isMine && c.enabled) ??
      credentials.find((c) => c.enabled) ??
      credentials[0] ??
      null;

    const { count } = await db
      .from("client_ai_runs")
      .select("id", { count: "exact", head: true })
      .eq("flavor_id", flavor)
      .gte("created_at", startOfUtcDayIso());

    return NextResponse.json({
      ok: true,
      encryptionReady: hasAiEncryptionKey(),
      configured: credentials.length > 0,
      enabled: Boolean(primary?.enabled),
      primaryId: primary?.id ?? null,
      provider: primary?.provider ?? null,
      modelId: primary?.modelId ?? null,
      keyLast4: primary?.keyLast4 ?? null,
      dailyRequestLimit: primary?.dailyRequestLimit ?? 100,
      lastTestedAt: primary?.lastTestedAt ?? null,
      lastError: primary?.lastError ?? null,
      todayCount: count ?? 0,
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
 * Carga o reemplaza la API key del usuario actual (admin o no) dentro del flavor.
 * Opcionalmente se puede marcar `isShared: true` para compartirla con el equipo del flavor.
 */
export async function POST(request: NextRequest) {
  try {
    const { db, flavor, uid } = await metaFlavorMemberSession();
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
      isShared?: unknown;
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

    const isShared = Boolean(body.isShared);
    const ownerInfo = await loadOwnerProfileInfo(db, uid);

    if (body.skipTest !== true) {
      await pingProvider(body.provider, apiKey, modelId);
    }

    const now = new Date().toISOString();
    const { data: existing } = await db
      .from("flavor_ai_credentials")
      .select("id")
      .eq("flavor_id", flavor)
      .eq("owner_user_id", uid)
      .eq("provider", body.provider)
      .maybeSingle();

    const payload = {
      flavor_id: flavor,
      owner_user_id: uid,
      owner_name: ownerInfo.name,
      is_shared: isShared,
      provider: body.provider,
      model_id: modelId,
      encrypted_api_key: sealAiApiKey(apiKey, flavor),
      key_fingerprint: fingerprintAiApiKey(apiKey),
      key_last4: aiKeyLast4(apiKey),
      enabled: true,
      daily_request_limit: dailyRequestLimit,
      last_tested_at: body.skipTest === true ? null : now,
      last_error: null,
      updated_by: uid,
      updated_at: now,
    };

    const result = existing?.id
      ? await db
          .from("flavor_ai_credentials")
          .update(payload)
          .eq("id", existing.id)
          .select("id")
          .single()
      : await db.from("flavor_ai_credentials").insert(payload).select("id").single();

    if (result.error) {
      if (isSupabaseSchemaCacheMiss(result.error)) {
        return NextResponse.json(
          {
            ok: false,
            error: "Falta aplicar las migraciones de IA en Supabase.",
          },
          { status: 503 },
        );
      }
      throw result.error;
    }

    return NextResponse.json({
      ok: true,
      id: result.data?.id ? String(result.data.id) : null,
      provider: body.provider,
      modelId,
      keyLast4: aiKeyLast4(apiKey),
      enabled: true,
      isShared,
      ownerName: ownerInfo.name,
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
 * Actualiza enabled / isShared / modelo / límite diario solo en una key propia
 * (o legacy sin dueño si el usuario es admin).
 */
export async function PATCH(request: NextRequest) {
  try {
    const { db, flavor, uid } = await metaFlavorMemberSession();
    const ownerInfo = await loadOwnerProfileInfo(db, uid);
    const body = (await request.json().catch(() => ({}))) as {
      id?: unknown;
      enabled?: unknown;
      isShared?: unknown;
      modelId?: unknown;
      dailyRequestLimit?: unknown;
    };

    const id = typeof body.id === "string" ? body.id.trim() : "";
    if (!id) {
      return NextResponse.json({ ok: false, error: "Indicá id de la credencial." }, { status: 400 });
    }

    const { data: target, error: findErr } = await db
      .from("flavor_ai_credentials")
      .select("id, owner_user_id")
      .eq("id", id)
      .eq("flavor_id", flavor)
      .maybeSingle();

    if (findErr || !target) {
      return NextResponse.json({ ok: false, error: "Credencial no encontrada." }, { status: 404 });
    }

    const ownerId = target.owner_user_id ? String(target.owner_user_id) : null;
    const canEdit = ownerId === uid || (ownerId === null && ownerInfo.isAdmin);
    if (!canEdit) {
      return NextResponse.json(
        { ok: false, error: "Solo podés modificar tus propias API keys." },
        { status: 403 },
      );
    }

    const updates: Record<string, unknown> = {
      updated_by: uid,
      updated_at: new Date().toISOString(),
    };
    if (typeof body.enabled === "boolean") updates.enabled = body.enabled;
    if (typeof body.isShared === "boolean") updates.is_shared = body.isShared;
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
      .eq("id", id)
      .eq("flavor_id", flavor);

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
 * Elimina una API key propia (o legacy sin dueño si el usuario es admin).
 */
export async function DELETE(request: NextRequest) {
  try {
    const { db, flavor, uid } = await metaFlavorMemberSession();
    const ownerInfo = await loadOwnerProfileInfo(db, uid);
    const id = request.nextUrl.searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json({ ok: false, error: "Indicá ?id=..." }, { status: 400 });
    }

    const { data: target } = await db
      .from("flavor_ai_credentials")
      .select("id, owner_user_id")
      .eq("id", id)
      .eq("flavor_id", flavor)
      .maybeSingle();

    if (!target) {
      return NextResponse.json({ ok: false, error: "Credencial no encontrada." }, { status: 404 });
    }

    const ownerId = target.owner_user_id ? String(target.owner_user_id) : null;
    const canDelete = ownerId === uid || (ownerId === null && ownerInfo.isAdmin);
    if (!canDelete) {
      return NextResponse.json(
        { ok: false, error: "Solo podés eliminar tus propias API keys." },
        { status: 403 },
      );
    }

    const { error } = await db
      .from("flavor_ai_credentials")
      .delete()
      .eq("id", id)
      .eq("flavor_id", flavor);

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
