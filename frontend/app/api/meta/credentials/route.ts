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
import { normalizeActId } from "@/lib/meta/graph";
import { DriveError, metaAdminSession } from "@/lib/meta/serverAuth";
import { isSupabaseSchemaCacheMiss } from "@/lib/meta/supabaseSchema";

type DetectedAccountRow = {
  id: string;
  name?: string;
  currency?: string;
  account_status?: number;
};

type CredentialRow = {
  id?: string;
  label?: string | null;
  status?: string;
  encrypted_token?: string;
  last_test_at?: string | null;
  last_validated_at?: string | null;
  last_error_code?: string | null;
  detected_accounts?: unknown;
  allowed_account_ids?: string[] | null;
  created_at?: string | null;
};

function sanitizeAllowedAccountIds(raw: unknown): string[] | null {
  if (raw === undefined || raw === null) return null;
  if (!Array.isArray(raw)) return null;
  const unique = new Set<string>();
  for (const item of raw) {
    const id = normalizeActId(String(item ?? ""));
    if (/^act_\d+$/.test(id)) unique.add(id);
  }
  return [...unique];
}

function normalizeDetectedAccounts(raw: unknown): DetectedAccountRow[] {
  if (!Array.isArray(raw)) return [];
  const out: DetectedAccountRow[] = [];
  for (const item of raw) {
    const rec = item as Partial<DetectedAccountRow> | null;
    if (!rec?.id) continue;
    const id = normalizeActId(String(rec.id));
    if (!/^act_\d+$/.test(id)) continue;
    out.push({
      id,
      name: typeof rec.name === "string" ? rec.name : undefined,
      currency: typeof rec.currency === "string" ? rec.currency : undefined,
      account_status:
        typeof rec.account_status === "number" ? rec.account_status : undefined,
    });
  }
  return out;
}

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
        "id, label, status, encrypted_token, last_test_at, last_validated_at, last_error_code, detected_accounts, allowed_account_ids, created_at",
      )
      .eq("flavor_id", flavor)
      .order("created_at", { ascending: true });

    if (error && isSupabaseSchemaCacheMiss(error)) {
      const withoutAllowlist = await db
        .from("flavor_meta_credentials")
        .select(
          "id, label, status, encrypted_token, last_test_at, last_validated_at, last_error_code, detected_accounts, created_at",
        )
        .eq("flavor_id", flavor)
        .order("created_at", { ascending: true });
      if (!withoutAllowlist.error) {
        dbRows = (withoutAllowlist.data ?? []) as CredentialRow[];
      } else if (isSupabaseSchemaCacheMiss(withoutAllowlist.error)) {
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
      } else {
        throw withoutAllowlist.error;
      }
    } else if (error) {
      throw error;
    } else {
      dbRows = (data ?? []) as CredentialRow[];
    }

    const credentials = dbRows.map((row, idx) => {
      const detectedAccounts = normalizeDetectedAccounts(row.detected_accounts);
      const allowedAccountIds = Array.isArray(row.allowed_account_ids)
        ? sanitizeAllowedAccountIds(row.allowed_account_ids)
        : null;
      const effectiveAccounts =
        allowedAccountIds !== null
          ? detectedAccounts.filter((acc) => allowedAccountIds.includes(acc.id))
          : detectedAccounts;
      return {
        id: row.id ?? `legacy-${idx}`,
        label: row.label ?? null,
        status: row.status === "invalid" ? ("invalid" as const) : ("active" as const),
        tokenLast4: last4ForRow(row, flavor),
        lastTestedAt: row.last_test_at ?? row.last_validated_at ?? null,
        lastErrorCode: row.last_error_code ?? null,
        accountsCount: effectiveAccounts.length,
        totalDetectedCount: detectedAccounts.length,
        allowedAccountIds,
        detectedAccounts,
        createdAt: row.created_at ?? null,
      };
    });

    const uniqueAccountIds = new Set<string>();
    for (const cred of credentials) {
      if (cred.status === "invalid") continue;
      for (const acc of cred.detectedAccounts) {
        if (
          cred.allowedAccountIds !== null &&
          !cred.allowedAccountIds.includes(acc.id)
        ) {
          continue;
        }
        uniqueAccountIds.add(acc.id);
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
      allowedAccountIds?: unknown;
    };
    const token = validateMetaTokenFormat(body.token);
    const label = sanitizeLabel(body.label);
    const credentialId = sanitizeCredentialId(body.credentialId);
    const requestedAllowlist = sanitizeAllowedAccountIds(body.allowedAccountIds);
    const isRealUuid = Boolean(
      credentialId && !credentialId.startsWith("legacy-"),
    );

    await enforceAndRecordCredentialTestLimit(db, flavor);
    const { accounts, scopes } = await validateMetaTokenAgainstGraph(db, flavor, token);

    const detectedIdSet = new Set(accounts.map((a) => normalizeActId(a.id)));
    const filteredAllowlist =
      requestedAllowlist !== null
        ? requestedAllowlist.filter((id) => detectedIdSet.has(id))
        : null;
    if (accounts.length > 0 && filteredAllowlist !== null && filteredAllowlist.length === 0) {
      throw new DriveError(
        "Seleccioná al menos una cuenta publicitaria o quitá el filtro.",
        400,
      );
    }
    const storedAllowlist =
      filteredAllowlist !== null && filteredAllowlist.length < accounts.length
        ? filteredAllowlist
        : null;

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
    const fullPayload = { ...basePayload, allowed_account_ids: storedAllowlist };

    if (isRealUuid && credentialId) {
      let { data: updated, error: updateErr } = await db
        .from("flavor_meta_credentials")
        .update({ ...fullPayload, label })
        .eq("flavor_id", flavor)
        .eq("id", credentialId)
        .select("id")
        .maybeSingle();

      if (updateErr && isSupabaseSchemaCacheMiss(updateErr)) {
        const retry = await db
          .from("flavor_meta_credentials")
          .update({
            ...basePayload,
            label,
            detected_accounts:
              storedAllowlist !== null
                ? accounts.filter((a) => storedAllowlist.includes(normalizeActId(a.id)))
                : accounts,
          })
          .eq("flavor_id", flavor)
          .eq("id", credentialId)
          .select("id")
          .maybeSingle();
        updated = retry.data;
        updateErr = retry.error;
      }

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
      let { data: upserted, error: upsertErr } = await db
        .from("flavor_meta_credentials")
        .upsert(
          { ...fullPayload, label },
          { onConflict: "flavor_id,token_fingerprint" },
        )
        .select("id")
        .maybeSingle();

      if (upsertErr && isSupabaseSchemaCacheMiss(upsertErr)) {
        const retry = await db
          .from("flavor_meta_credentials")
          .upsert(
            {
              ...basePayload,
              label,
              detected_accounts:
                storedAllowlist !== null
                  ? accounts.filter((a) => storedAllowlist.includes(normalizeActId(a.id)))
                  : accounts,
            },
            { onConflict: "flavor_id,token_fingerprint" },
          )
          .select("id")
          .maybeSingle();
        upserted = retry.data;
        upsertErr = retry.error;
      }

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

    const enabledCount =
      storedAllowlist !== null ? storedAllowlist.length : accounts.length;

    return NextResponse.json({
      ok: true,
      id: savedId,
      label,
      source: "db",
      status: "active",
      tokenLast4: token.slice(-4),
      lastTestedAt: nowIso,
      accountsCount: enabledCount,
      totalDetectedCount: accounts.length,
      allowedAccountIds: storedAllowlist,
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

export async function PATCH(request: NextRequest) {
  try {
    const { db, flavor } = await metaAdminSession();
    const body = (await request.json().catch(() => ({}))) as {
      credentialId?: unknown;
      allowedAccountIds?: unknown;
    };
    const credentialId = sanitizeCredentialId(body.credentialId);
    if (!credentialId || credentialId.startsWith("legacy-")) {
      return NextResponse.json(
        { error: "Identificador de credencial inválido." },
        { status: 400 },
      );
    }

    const requestedAllowlist = sanitizeAllowedAccountIds(body.allowedAccountIds);
    const { data: row, error: fetchErr } = await db
      .from("flavor_meta_credentials")
      .select("id, detected_accounts")
      .eq("flavor_id", flavor)
      .eq("id", credentialId)
      .maybeSingle();

    if (fetchErr) {
      if (isSupabaseSchemaCacheMiss(fetchErr)) {
        return NextResponse.json(
          { error: "Falta aplicar la migración de filtro de cuentas en Supabase." },
          { status: 503 },
        );
      }
      throw fetchErr;
    }
    if (!row) {
      return NextResponse.json({ error: "No se encontró el token." }, { status: 404 });
    }

    const detected = normalizeDetectedAccounts(
      (row as { detected_accounts?: unknown }).detected_accounts,
    );
    const detectedIds = new Set(detected.map((a) => a.id));
    const filtered =
      requestedAllowlist !== null
        ? requestedAllowlist.filter((id) => detectedIds.has(id))
        : null;

    if (detected.length > 0 && filtered !== null && filtered.length === 0) {
      return NextResponse.json(
        { error: "Seleccioná al menos una cuenta publicitaria." },
        { status: 400 },
      );
    }

    const storedAllowlist =
      filtered !== null && filtered.length < detected.length ? filtered : null;

    const { error: updateErr } = await db
      .from("flavor_meta_credentials")
      .update({
        allowed_account_ids: storedAllowlist,
        updated_at: new Date().toISOString(),
      })
      .eq("flavor_id", flavor)
      .eq("id", credentialId);

    if (updateErr) {
      if (isSupabaseSchemaCacheMiss(updateErr)) {
        return NextResponse.json(
          {
            error:
              "Falta aplicar la migración `allowed_account_ids` en Supabase para guardar el filtro.",
          },
          { status: 503 },
        );
      }
      throw updateErr;
    }

    clearAdAccountsMemoryCache(flavor);

    return NextResponse.json({
      ok: true,
      allowedAccountIds: storedAllowlist,
      accountsCount:
        storedAllowlist !== null ? storedAllowlist.length : detected.length,
    });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    return NextResponse.json(
      { error: "No se pudo actualizar el filtro de cuentas." },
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
