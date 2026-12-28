import { NextRequest, NextResponse } from "next/server";
import { clearAdAccountsMemoryCache } from "@/lib/meta/adAccountsCache";
import { getMetaCircuitBreakerState } from "@/lib/meta/circuitBreaker";
import {
  fingerprintMetaToken,
  hasMetaEncryptionKey,
  sealMetaToken,
  unsealMetaToken,
} from "@/lib/meta/credentialCrypto";
import { loadMetaCredentialState } from "@/lib/meta/credentials";
import {
  enforceAndRecordCredentialTestLimit,
  validateMetaTokenAgainstGraph,
  validateMetaTokenFormat,
} from "@/lib/meta/credentialService";
import { updateFlavorSyncSwitches } from "@/lib/meta/flavorSyncConfig";
import { DriveError, metaAdminSession } from "@/lib/meta/serverAuth";
import { isSupabaseSchemaCacheMiss } from "@/lib/meta/supabaseSchema";

type CredentialRow = {
  id?: string;
  label?: string | null;
  status?: string;
  encrypted_token?: string;
  last_test_at?: string | null;
  last_validated_at?: string | null;
  last_error_code?: string | null;
  detected_accounts?: unknown;
  created_at?: string | null;
};

function sanitizeLabel(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().slice(0, 60);
  return trimmed || null;
}

function sanitizeCredentialId(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed || null;
}

function last4ForRow(row: CredentialRow, flavor: string): string | null {
  if (!row.encrypted_token || !hasMetaEncryptionKey()) return null;
  try {
    return unsealMetaToken(row.encrypted_token, flavor).slice(-4);
  } catch {
    return null;
  }
}

export async function GET() {
  try {
    const { db, flavor } = await metaAdminSession();
    const [credState, cbState] = await Promise.all([
      loadMetaCredentialState(db, flavor),
      getMetaCircuitBreakerState(db, flavor),
    ]);

    let dbRows: CredentialRow[] = [];
    const { data, error } = await db
      .from("flavor_meta_credentials")
      .select(
        "id, label, status, encrypted_token, last_test_at, last_validated_at, last_error_code, detected_accounts, created_at",
      )
      .eq("flavor_id", flavor)
      .order("created_at", { ascending: true });

    if (error && isSupabaseSchemaCacheMiss(error)) {
      const fallback = await db
        .from("flavor_meta_credentials")
        .select(
          "status, encrypted_token, last_test_at, last_validated_at, last_error_code, detected_accounts",
        )
        .eq("flavor_id", flavor)
        .maybeSingle();
      if (fallback.error && !isSupabaseSchemaCacheMiss(fallback.error)) {
        throw fallback.error;
      }
      dbRows = fallback.data ? [fallback.data as CredentialRow] : [];
    } else if (error) {
      throw error;
    } else {
      dbRows = (data ?? []) as CredentialRow[];
    }

    const credentials = dbRows.map((row, idx) => ({
      id: row.id ?? `legacy-${idx}`,
      label: row.label ?? null,
      status: row.status === "invalid" ? ("invalid" as const) : ("active" as const),
      tokenLast4: last4ForRow(row, flavor),
      lastTestedAt: row.last_test_at ?? row.last_validated_at ?? null,
      lastErrorCode: row.last_error_code ?? null,
      accountsCount: Array.isArray(row.detected_accounts) ? row.detected_accounts.length : 0,
      createdAt: row.created_at ?? null,
    }));

    const uniqueAccountIds = new Set<string>();
    for (const row of dbRows) {
      if (row.status === "invalid" || !Array.isArray(row.detected_accounts)) continue;
      for (const acc of row.detected_accounts) {
        const id = (acc as { id?: unknown })?.id;
        if (typeof id === "string" && id.trim()) uniqueAccountIds.add(id.trim());
      }
    }

    const activeRow = dbRows.find((row) => row.status !== "invalid");
    const summaryRow = activeRow ?? dbRows[0] ?? null;
    const tokenLast4 =
      (summaryRow ? last4ForRow(summaryRow, flavor) : null) ??
      (credState.tokens.length > 0 ? credState.tokens[0]!.slice(-4) : null);

    const status =
      dbRows.length === 0
        ? credState.source === "none"
          ? "none"
          : "active"
        : activeRow
          ? "active"
          : "invalid";

    return NextResponse.json({
      source: credState.source,
      status,
      tokenLast4,
      lastTestedAt: summaryRow?.last_test_at ?? summaryRow?.last_validated_at ?? null,
      lastErrorCode: summaryRow?.last_error_code ?? null,
      accountsCount: uniqueAccountIds.size,
      rateLimitedUntil: cbState.active ? cbState.rateLimitedUntil : null,
      encryptionReady: hasMetaEncryptionKey(),
      envTokensCount:
        credState.source === "env" || credState.source === "legacy"
          ? credState.tokens.length
          : 0,
      credentials,
    });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    return NextResponse.json(
      { error: "No se pudo leer la configuración de Meta." },
      { status: 500 },
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { db, flavor, uid } = await metaAdminSession();
    if (!hasMetaEncryptionKey()) {
      return NextResponse.json(
        { error: "Falta META_TOKEN_ENCRYPTION_KEY en el servidor para guardar tokens." },
        { status: 503 },
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      token?: unknown;
      label?: unknown;
      credentialId?: unknown;
    };
    const token = validateMetaTokenFormat(body.token);
    const label = sanitizeLabel(body.label);
    const credentialId = sanitizeCredentialId(body.credentialId);
    const isRealUuid = Boolean(
      credentialId && !credentialId.startsWith("legacy-"),
    );

    await enforceAndRecordCredentialTestLimit(db, flavor);
    const { accounts, scopes } = await validateMetaTokenAgainstGraph(db, flavor, token);

    const nowIso = new Date().toISOString();
    const encryptedToken = sealMetaToken(token, flavor);
    const fingerprint = fingerprintMetaToken(token);

    let savedId: string | null = null;
    const basePayload = {
      flavor_id: flavor,
      encrypted_token: encryptedToken,
      token_fingerprint: fingerprint,
      status: "active",
      last_error_code: null,
      last_validated_at: nowIso,
      last_test_at: nowIso,
      detected_accounts: accounts,
      detected_accounts_at: nowIso,
      created_by: uid,
      updated_at: nowIso,
    };

    if (isRealUuid && credentialId) {
      const { data: updated, error: updateErr } = await db
        .from("flavor_meta_credentials")
        .update({ ...basePayload, label })
        .eq("flavor_id", flavor)
        .eq("id", credentialId)
        .select("id")
        .maybeSingle();

      if (updateErr) {
        if (isSupabaseSchemaCacheMiss(updateErr)) {
          return NextResponse.json(
            { error: "Falta aplicar la migración de múltiples tokens en Supabase." },
            { status: 503 },
          );
        }
        if ((updateErr as { code?: string }).code === "23505") {
          return NextResponse.json(
            { error: "Ese token ya está guardado en este workspace." },
            { status: 409 },
          );
        }
        throw updateErr;
      }
      if (!updated) {
        return NextResponse.json({ error: "No se encontró el token a reemplazar." }, { status: 404 });
      }
      savedId = String((updated as { id: string }).id);
    } else {
      const { data: upserted, error: upsertErr } = await db
        .from("flavor_meta_credentials")
        .upsert(
          { ...basePayload, label },
          { onConflict: "flavor_id,token_fingerprint" },
        )
        .select("id")
        .maybeSingle();

      if (upsertErr && isSupabaseSchemaCacheMiss(upsertErr)) {
        // Fallback for environments where the multi-token migration has not run yet.
        const legacyRes = await db
          .from("flavor_meta_credentials")
          .upsert(basePayload, { onConflict: "flavor_id" });
        if (legacyRes.error) {
          if (isSupabaseSchemaCacheMiss(legacyRes.error)) {
            return NextResponse.json(
              { error: "Falta aplicar la migración de credenciales en Supabase." },
              { status: 503 },
            );
          }
          throw legacyRes.error;
        }
      } else if (upsertErr) {
        throw upsertErr;
      } else if (upserted) {
        savedId = String((upserted as { id: string }).id);
      }
    }

    clearAdAccountsMemoryCache(flavor);

    return NextResponse.json({
      ok: true,
      id: savedId,
      label,
      source: "db",
      status: "active",
      tokenLast4: token.slice(-4),
      lastTestedAt: nowIso,
      accountsCount: accounts.length,
      accounts,
      scopes,
    });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    return NextResponse.json(
      { error: "No se pudo guardar la conexión de Meta." },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { db, flavor } = await metaAdminSession();
    const body = (await request.json().catch(() => ({}))) as {
      pauseSync?: boolean;
      credentialId?: unknown;
    };
    const credentialId = sanitizeCredentialId(body.credentialId);
    const isRealUuid = Boolean(
      credentialId && !credentialId.startsWith("legacy-"),
    );

    let query = db
      .from("flavor_meta_credentials")
      .delete()
      .eq("flavor_id", flavor);
    if (isRealUuid && credentialId) {
      query = query.eq("id", credentialId);
    }

    const { error: deleteErr } = await query;
    if (deleteErr && !isSupabaseSchemaCacheMiss(deleteErr)) {
      throw deleteErr;
    }

    clearAdAccountsMemoryCache(flavor);

    if (body.pauseSync) {
      await updateFlavorSyncSwitches(db, flavor, {
        autoSyncEnabled: false,
        manualSyncEnabled: false,
        pausedReason: "Credencial de Meta desconectada por un administrador.",
      }).catch(() => {});
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    return NextResponse.json(
      { error: "No se pudo desconectar la cuenta de Meta." },
      { status: 500 },
    );
  }
}
