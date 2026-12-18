import { NextRequest, NextResponse } from "next/server";
import {
  clearAdAccountsMemoryCache,
  setAdAccountsMemoryCache,
} from "@/lib/meta/adAccountsCache";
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

export async function GET() {
  try {
    const { db, flavor } = await metaAdminSession();
    const [credState, cbState] = await Promise.all([
      loadMetaCredentialState(db, flavor),
      getMetaCircuitBreakerState(db, flavor),
    ]);

    type CredentialRow = {
      status?: string;
      encrypted_token?: string;
      last_test_at?: string | null;
      last_validated_at?: string | null;
      last_error_code?: string | null;
      detected_accounts?: unknown;
    };

    const { data, error } = await db
      .from("flavor_meta_credentials")
      .select("status, encrypted_token, last_test_at, last_validated_at, last_error_code, detected_accounts")
      .eq("flavor_id", flavor)
      .maybeSingle();

    if (error && !isSupabaseSchemaCacheMiss(error)) {
      throw error;
    }
    const dbRow = (data ?? null) as CredentialRow | null;

    let tokenLast4: string | null = null;
    if (dbRow?.encrypted_token && hasMetaEncryptionKey()) {
      try {
        const plain = unsealMetaToken(dbRow.encrypted_token, flavor);
        tokenLast4 = plain.slice(-4);
      } catch {
        tokenLast4 = null;
      }
    } else if (credState.tokens.length > 0) {
      tokenLast4 = credState.tokens[0]!.slice(-4);
    }

    const accountsCount = Array.isArray(dbRow?.detected_accounts)
      ? dbRow.detected_accounts.length
      : 0;

    return NextResponse.json({
      source: credState.source,
      status: dbRow?.status ?? (credState.source === "none" ? "none" : "active"),
      tokenLast4,
      lastTestedAt: dbRow?.last_test_at ?? dbRow?.last_validated_at ?? null,
      lastErrorCode: dbRow?.last_error_code ?? null,
      accountsCount,
      rateLimitedUntil: cbState.active ? cbState.rateLimitedUntil : null,
      encryptionReady: hasMetaEncryptionKey(),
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

    const body = (await request.json().catch(() => ({}))) as { token?: unknown };
    const token = validateMetaTokenFormat(body.token);

    await enforceAndRecordCredentialTestLimit(db, flavor);
    const { accounts, scopes } = await validateMetaTokenAgainstGraph(db, flavor, token);

    const nowIso = new Date().toISOString();
    const encryptedToken = sealMetaToken(token, flavor);
    const fingerprint = fingerprintMetaToken(token);

    const { error: upsertErr } = await db
      .from("flavor_meta_credentials")
      .upsert(
        {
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
        },
        { onConflict: "flavor_id" },
      );

    if (upsertErr) {
      if (isSupabaseSchemaCacheMiss(upsertErr)) {
        return NextResponse.json(
          { error: "Falta aplicar la migración de credenciales en Supabase." },
          { status: 503 },
        );
      }
      throw upsertErr;
    }

    setAdAccountsMemoryCache(flavor, accounts);

    return NextResponse.json({
      ok: true,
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
    const body = (await request.json().catch(() => ({}))) as { pauseSync?: boolean };

    const { error: deleteErr } = await db
      .from("flavor_meta_credentials")
      .delete()
      .eq("flavor_id", flavor);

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
