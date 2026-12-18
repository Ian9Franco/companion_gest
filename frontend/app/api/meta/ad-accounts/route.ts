import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  readCachedAdAccounts,
  refreshCooldownRemainingSec,
  writeCachedAdAccounts,
} from "@/lib/meta/adAccountsCache";
import {
  assertMetaNotRateLimited,
  recordMetaAttempt,
  recordMetaRateLimit,
} from "@/lib/meta/circuitBreaker";
import {
  createMetaGraphRuntime,
  loadMetaCredentialState,
  markMetaCredentialInvalid,
  withMetaFlavorCredentialsAsync,
} from "@/lib/meta/credentials";
import { listMetaAdAccountsUnion } from "@/lib/meta/accountGraph";
import { normalizeActId, MetaApiError } from "@/lib/meta/graph";
import { DriveError, metaAdminSession } from "@/lib/meta/serverAuth";
import {
  formatMetaErrorMessage,
  isMetaRateLimitError,
  isMetaTokenExpiredError,
} from "@/lib/meta/tokens";

export type MetaExistingAccountLink = {
  accountId: string;
  clientId: string;
  clientName: string;
};

async function loadExistingLinks(
  db: SupabaseClient,
  flavor: string,
): Promise<MetaExistingAccountLink[]> {
  const { data: links, error } = await db
    .from("client_ad_account_links")
    .select("external_account_id, client_id")
    .eq("source", "meta")
    .eq("active", true)
    .eq("flavor_id", flavor);
  if (error) throw error;

  const clientIds = [...new Set((links ?? []).map((row) => String(row.client_id)))];
  const nameById = new Map<string, string>();
  if (clientIds.length > 0) {
    const { data: clients, error: clientErr } = await db
      .from("clients")
      .select("id, name")
      .in("id", clientIds)
      .is("deleted_at", null);
    if (clientErr) throw clientErr;
    for (const client of clients ?? []) {
      nameById.set(String(client.id), String(client.name || "Cliente"));
    }
  }

  return (links ?? []).map((row) => ({
    accountId: normalizeActId(String(row.external_account_id)),
    clientId: String(row.client_id),
    clientName: nameById.get(String(row.client_id)) ?? "Cliente",
  }));
}

export async function GET(request: NextRequest) {
  let activeDb: SupabaseClient | null = null;
  let activeFlavor: string | null = null;
  const runtime = createMetaGraphRuntime();

  try {
    const { db, flavor } = await metaAdminSession();
    activeDb = db;
    activeFlavor = flavor;
    const existingLinks = await loadExistingLinks(db, flavor);
    const credState = await loadMetaCredentialState(db, flavor);

    if (credState.source === "none" || credState.tokens.length === 0) {
      return NextResponse.json(
        {
          configured: false,
          invalidCredential: credState.dbStatus === "invalid",
          accounts: [],
          existingLinks,
          message:
            credState.dbStatus === "invalid"
              ? "El token de Meta venció o fue revocado. Reconectá la cuenta desde Conectar Meta Ads."
              : "Faltan credenciales de Meta para esta agencia. Los administradores pueden vincular cuentas ingresando el ID act_ manualmente.",
        },
        { status: 200 },
      );
    }

    const forceRefresh = request.nextUrl.searchParams.get("refresh") === "1";
    const cached = await readCachedAdAccounts(db, flavor, credState.source);

    if (!forceRefresh && cached.isFresh && cached.accounts) {
      return NextResponse.json({
        configured: true,
        cached: true,
        accounts: cached.accounts,
        existingLinks,
      });
    }

    if (forceRefresh) {
      const retryAfterSec = refreshCooldownRemainingSec(cached.cachedAtMs);
      if (retryAfterSec > 0) {
        return NextResponse.json(
          {
            error: `Esperá ${retryAfterSec}s antes de volver a consultar Meta.`,
            retryAfterSec,
            cached: true,
            accounts: cached.accounts ?? [],
            existingLinks,
          },
          { status: 429, headers: { "Retry-After": String(retryAfterSec) } },
        );
      }
    }

    await assertMetaNotRateLimited(db, flavor);

    const accounts = await withMetaFlavorCredentialsAsync(
      db,
      flavor,
      listMetaAdAccountsUnion,
      { runtime, state: credState },
    );

    if (runtime.rateLimited) {
      await recordMetaRateLimit(db, flavor, {
        regainSeconds: runtime.regainAfterSec,
        peakPct: runtime.peakUsagePct,
        errorCode: 17,
      });
    } else {
      await recordMetaAttempt(db, flavor, {
        peakPct: runtime.peakUsagePct || null,
      });
    }

    await writeCachedAdAccounts(db, flavor, credState.source, accounts);
    return NextResponse.json({ configured: true, cached: false, accounts, existingLinks });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    if (e instanceof MetaApiError) {
      const message = formatMetaErrorMessage(e);
      if (activeDb && activeFlavor) {
        if (isMetaTokenExpiredError(e.code)) {
          await markMetaCredentialInvalid(activeDb, activeFlavor, "190").catch(() => {});
          await recordMetaAttempt(activeDb, activeFlavor, { errorCode: 190 }).catch(() => {});
        } else if (
          e.rateLimited ||
          isMetaRateLimitError(e.code, e.message, e.status) ||
          runtime.rateLimited
        ) {
          await recordMetaRateLimit(activeDb, activeFlavor, {
            regainSeconds: runtime.regainAfterSec,
            peakPct: runtime.peakUsagePct,
            errorCode: e.code ?? 17,
          }).catch(() => {});
        }
      }
      const status =
        e.rateLimited || isMetaRateLimitError(e.code, e.message, e.status)
          ? 429
          : isMetaTokenExpiredError(e.code)
            ? 401
            : 502;
      return NextResponse.json(
        {
          error: message,
          code: e.code,
          tokenExpired: isMetaTokenExpiredError(e.code) || undefined,
          rateLimited: status === 429 || undefined,
        },
        { status },
      );
    }
    return NextResponse.json({ error: "No se pudieron listar las cuentas" }, { status: 500 });
  }
}
