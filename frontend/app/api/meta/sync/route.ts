import { NextRequest, NextResponse } from "next/server";
import {
  allowsMetaBatchSync,
  allowsMetaManualBatch10,
  META_CLIENT_ONLY_MESSAGE,
  META_MANUAL_BATCH10_ONLY_FANGER_MESSAGE,
  usesMetaManualUserTokenPolicy,
} from "@/lib/meta/flavorSyncPolicy";
import { assertMetaNotRateLimited } from "@/lib/meta/circuitBreaker";
import {
  acquireMetaSyncLock,
  assertMetaSyncSlotForManualRun,
  fetchProfileDisplayName,
  isMetaSyncLockStale,
  loadFlavorMetaSyncRow,
  releaseMetaSyncLock,
} from "@/lib/meta/flavorSyncStatus";
import { loadFlavorSyncSwitches } from "@/lib/meta/flavorSyncConfig";
import {
  greatestIsoTimestamp,
  isSyncedTodayAr,
  META_CLIENT_COOLDOWN_MS,
  msUntilCooldownEnds,
} from "@/lib/meta/metaSyncCooldown";
import { syncMetaAdMetrics } from "@/lib/meta/sync";
import { isSupabaseSchemaCacheMiss } from "@/lib/meta/supabaseSchema";
import { formatMetaErrorMessage } from "@/lib/meta/tokens";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import { trackActivity } from "@/lib/activity/emitter";
import type { ActivityEventInput } from "@/lib/activity/types";

type Body = {
  clientId?: string;
  linkId?: string;
  days?: number;
  mode?: "client" | "batch10" | "all";
  preferredCredentialId?: string;
};

export async function POST(request: NextRequest) {
  let acquiredLock: {
    db: Awaited<ReturnType<typeof metaFlavorMemberSession>>["db"];
    flavor: string;
    uid: string;
    userName: string;
  } | null = null;
  let releaseSummary = "Sync manual completado";

  try {
    const { db, supabase, flavor, uid } = await metaFlavorMemberSession();
    const body = ((await request.json().catch(() => null)) ?? {}) as Body;
    const clientId = typeof body.clientId === "string" ? body.clientId.trim() || undefined : undefined;
    const linkId = typeof body.linkId === "string" ? body.linkId.trim() || undefined : undefined;
    const preferredCredentialId =
      typeof body.preferredCredentialId === "string"
        ? body.preferredCredentialId.trim() || undefined
        : undefined;
    const isAllMode = body.mode === "all";
    const isBatch10Mode = body.mode === "batch10";

    const { data: isFlavorAdminRaw } = await supabase.rpc("is_flavor_admin", {
      p_flavor: flavor,
    });
    const isFlavorAdmin = Boolean(isFlavorAdminRaw);
    const isUserTokenPolicy = usesMetaManualUserTokenPolicy(flavor);

    if (isBatch10Mode && !allowsMetaManualBatch10(flavor)) {
      return NextResponse.json(
        { error: META_MANUAL_BATCH10_ONLY_FANGER_MESSAGE },
        { status: 403 },
      );
    }

    if (!isFlavorAdmin && (isAllMode || isBatch10Mode)) {
      return NextResponse.json(
        { error: "Solo administradores pueden ejecutar tandas de 10 en 10 o repetir pasadas." },
        { status: 403 },
      );
    }

    if (!allowsMetaBatchSync(flavor)) {
      const allowedManualBatch10 = isBatch10Mode && allowsMetaManualBatch10(flavor);
      if (isAllMode || (!allowedManualBatch10 && !clientId && !linkId)) {
        return NextResponse.json({ error: META_CLIENT_ONLY_MESSAGE }, { status: 403 });
      }
    }

    const syncSwitches = await loadFlavorSyncSwitches(db, flavor);
    if (!syncSwitches.manualSyncEnabled) {
      return NextResponse.json({ error: "manual_sync_disabled" }, { status: 403 });
    }

    await assertMetaNotRateLimited(db, flavor);
    await assertMetaSyncSlotForManualRun(db, flavor, uid);

    if (clientId) {
      let linkRow: { last_synced_at?: string | null; last_attempt_at?: string | null } | null = null;
      const { data: link, error: linkErr } = await db
        .from("client_ad_account_links")
        .select("id, last_synced_at, last_attempt_at")
        .eq("source", "meta")
        .eq("flavor_id", flavor)
        .eq("client_id", clientId)
        .eq("active", true)
        .maybeSingle();

      if (linkErr && isSupabaseSchemaCacheMiss(linkErr)) {
        const { data: fallbackLink, error: fallbackErr } = await db
          .from("client_ad_account_links")
          .select("id, last_synced_at")
          .eq("source", "meta")
          .eq("flavor_id", flavor)
          .eq("client_id", clientId)
          .eq("active", true)
          .maybeSingle();
        if (fallbackErr) throw fallbackErr;
        linkRow = fallbackLink;
      } else if (linkErr) {
        throw linkErr;
      } else {
        linkRow = link;
      }

      // El límite de 1 vez por día por cliente aplica solo a workspaces con user token manual (fanger).
      // En flavors con System User token (sync automático por horas), se permite repetir cliente por cliente con cooldown.
      if (
        isUserTokenPolicy &&
        !isFlavorAdmin &&
        isSyncedTodayAr(linkRow?.last_synced_at ? String(linkRow.last_synced_at) : null)
      ) {
        return NextResponse.json(
          {
            error:
              "Ya se actualizó Meta para este cliente hoy. Solo administradores pueden repetir pasadas en el mismo día.",
          },
          { status: 429 },
        );
      }

      const lastTouch = greatestIsoTimestamp(
        linkRow?.last_synced_at ? String(linkRow.last_synced_at) : null,
        linkRow?.last_attempt_at ? String(linkRow.last_attempt_at) : null,
      );
      const remaining = msUntilCooldownEnds(lastTouch, META_CLIENT_COOLDOWN_MS);
      if (remaining > 0) {
        const retryAfterSec = Math.ceil(remaining / 1000);
        return NextResponse.json(
          {
            error: `Esperá ${retryAfterSec}s antes de volver a sincronizar este cliente.`,
            retryAfterSec,
          },
          { status: 429, headers: { "Retry-After": String(retryAfterSec) } },
        );
      }
    }

    // Acquire atomic server-side lock when the caller didn't already acquire it via /api/meta/sync-lock.
    const existingLock = await loadFlavorMetaSyncRow(db, flavor);
    const alreadyHoldsLock =
      existingLock?.status === "running" &&
      existingLock.started_by_user_id === uid &&
      !isMetaSyncLockStale(existingLock);

    if (!alreadyHoldsLock) {
      const userName = await fetchProfileDisplayName(db, uid);
      const lockMode =
        clientId || linkId
          ? "client"
          : body.mode === "all"
            ? "all"
            : "batch10";
      await acquireMetaSyncLock(db, flavor, uid, userName, lockMode, 1);
      acquiredLock = { db, flavor, uid, userName };
    }

    const days = body.days === 7 || body.days === 30 || body.days === 90 ? body.days : 30;
    const startedMs = Date.now();
    const actorName = acquiredLock?.userName ?? (await fetchProfileDisplayName(db, uid));

    trackActivity({
      flavor_id: flavor,
      user_id: uid,
      user_display_name: actorName,
      category: "sync",
      action: "sync.meta.started",
      entity_type: clientId ? "client" : "flavor",
      entity_id: clientId ?? flavor,
      entity_label: clientId ? `Cliente ${clientId}` : `Flavor ${flavor}`,
      source: "server",
      metadata: { mode: body.mode ?? (clientId ? "client" : "batch"), days, trigger: "manual" },
    });

    const result = await syncMetaAdMetrics(db, { flavor }, {
      days,
      clientId,
      linkId,
      preferredCredentialId,
    });
    const durationMs = Date.now() - startedMs;
    const totalRowsUpserted = result.accounts.reduce((acc, a) => acc + (a.rowsUpserted || 0), 0);
    const hasTokenExpired = result.accounts.some((a) => a.tokenExpired);
    const syncEvents: ActivityEventInput[] = [
      {
        flavor_id: flavor,
        user_id: uid,
        user_display_name: actorName,
        category: "sync",
        action: result.failed > 0 && result.succeeded === 0 ? "sync.meta.failed" : "sync.meta.completed",
        entity_type: clientId ? "client" : "flavor",
        entity_id: clientId ?? flavor,
        entity_label: clientId ? `Cliente ${clientId}` : `Flavor ${flavor}`,
        status: result.failed > 0 && result.succeeded === 0 ? "error" : "ok",
        error_message:
          result.failed > 0
            ? result.accounts.find((a) => !a.ok)?.error ?? `${result.failed} cuenta(s) con error`
            : null,
        source: "server",
        metadata: {
          trigger: "manual",
          days,
          durationMs,
          accountsSynced: result.processed,
          succeeded: result.succeeded,
          failed: result.failed,
          rowsUpserted: totalRowsUpserted,
          rateLimited: result.rateLimited,
          tokenExpired: hasTokenExpired,
        },
      },
    ];

    for (const acc of result.accounts) {
      if (!acc.ok) {
        syncEvents.push({
          flavor_id: acc.flavorId,
          user_id: uid,
          user_display_name: actorName,
          category: "sync",
          action: "sync.meta.failed",
          entity_type: "client",
          entity_id: acc.clientId,
          entity_label: acc.externalAccountId,
          status: "error",
          error_message: acc.error ?? "Error de sincronización Meta",
          source: "server",
          metadata: {
            trigger: "manual",
            tokenExpired: Boolean(acc.tokenExpired),
            rateLimited: Boolean(acc.rateLimited),
          },
        });
      }
    }
    trackActivity(syncEvents);

    releaseSummary = result.rateLimited
      ? `Pausado por límite de Meta (${result.succeeded}/${result.processed} ok)`
      : `Sync: ${result.succeeded}/${result.processed} ok`;

    if (result.rateLimited) {
      return NextResponse.json(result, { status: 429 });
    }
    return NextResponse.json(result);
  } catch (e) {
    if (e instanceof DriveError) {
      releaseSummary = e.message;
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    const message = formatMetaErrorMessage(e instanceof Error ? e : new Error("Sync failed"));
    releaseSummary = message;
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    if (acquiredLock) {
      await releaseMetaSyncLock(
        acquiredLock.db,
        acquiredLock.flavor,
        acquiredLock.uid,
        acquiredLock.userName,
        releaseSummary,
      ).catch(() => {});
    }
  }
}