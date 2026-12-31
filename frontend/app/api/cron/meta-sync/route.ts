import { NextRequest, NextResponse } from "next/server";
import { allowsMetaBatchSync } from "@/lib/meta/flavorSyncPolicy";
import { getCronSecret } from "@/lib/meta/config";
import {
  loadFlavorSyncSwitchesMap,
  switchesForFlavor,
} from "@/lib/meta/flavorSyncConfig";
import { recordCronMetaSyncComplete } from "@/lib/meta/flavorSyncStatus";
import { syncMetaAdMetrics } from "@/lib/meta/sync";
import { runAutoVerifyForClient } from "@/lib/planner/autoVerifyRunner";
import { asDossier } from "@/lib/supabase/workspace";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { trackActivity } from "@/lib/activity/emitter";
import type { ActivityEventInput } from "@/lib/activity/types";

export async function GET(request: NextRequest) {
  const secret = getCronSecret();
  const auth = request.headers.get("authorization") ?? "";
  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const db = getSupabaseAdminClient();
  if (!db) {
    return NextResponse.json({ error: "server_misconfigured" }, { status: 503 });
  }

  if (request.nextUrl.searchParams.get("listFlavors") === "1") {
    const { data, error } = await db
      .from("client_ad_account_links")
      .select("flavor_id")
      .eq("source", "meta")
      .eq("active", true);
    if (error) {
      return NextResponse.json({ error: "list_flavors_failed" }, { status: 500 });
    }

    const flavorIds = [
      ...new Set((data ?? []).map((row) => String(row.flavor_id)).filter(Boolean)),
    ].sort((a, b) => a.localeCompare(b, "es"));
    const switchesMap = await loadFlavorSyncSwitchesMap(db);
    const flavors: string[] = [];
    const skippedFlavors: string[] = [];
    for (const flavorId of flavorIds) {
      if (allowsMetaBatchSync(flavorId) && switchesForFlavor(switchesMap, flavorId).autoSyncEnabled) {
        flavors.push(flavorId);
      } else {
        skippedFlavors.push(flavorId);
      }
    }
    return NextResponse.json({ flavors, skippedFlavors });
  }

  const clientId = request.nextUrl.searchParams.get("clientId")?.trim() || undefined;
  const flavorId = request.nextUrl.searchParams.get("flavorId")?.trim() || undefined;
  const rawLimit = Number(request.nextUrl.searchParams.get("limit"));
  const limit =
    Number.isFinite(rawLimit) && rawLimit > 0
      ? Math.min(15, Math.floor(rawLimit))
      : 10;
  const cronFlavorLocks = new Set<string>();
  const startedMs = Date.now();
  const result = await syncMetaAdMetrics(db, flavorId ? { flavor: flavorId } : "all-flavors", {
    days: 7,
    clientId,
    limit,
    cronFlavorLocks,
    enforceAutoSync: true,
  });
  const durationMs = Date.now() - startedMs;
  if (result.processed > 0) {
    const byFlavor = new Map<
      string,
      { ok: number; total: number; rows: number; tokenExpired: boolean; firstError: string | null }
    >();
    const events: ActivityEventInput[] = [];
    for (const account of result.accounts) {
      const stats = byFlavor.get(account.flavorId) ?? {
        ok: 0,
        total: 0,
        rows: 0,
        tokenExpired: false,
        firstError: null,
      };
      stats.total += 1;
      stats.rows += account.rowsUpserted || 0;
      if (account.ok) stats.ok += 1;
      else {
        if (account.tokenExpired) stats.tokenExpired = true;
        if (!stats.firstError && account.error) stats.firstError = account.error;
        events.push({
          flavor_id: account.flavorId,
          category: "sync",
          action: "sync.meta.failed",
          entity_type: "client",
          entity_id: account.clientId,
          entity_label: account.externalAccountId,
          status: "error",
          error_message: account.error ?? "Error en cron Meta",
          source: "server",
          metadata: {
            trigger: "cron",
            tokenExpired: Boolean(account.tokenExpired),
            rateLimited: Boolean(account.rateLimited),
          },
        });
      }
      byFlavor.set(account.flavorId, stats);
    }
    for (const [flv, stats] of byFlavor) {
      await recordCronMetaSyncComplete(db, flv, `Cron: ${stats.ok}/${stats.total} ok`);
      const allFailed = stats.ok === 0 && stats.total > 0;
      events.push({
        flavor_id: flv,
        category: "sync",
        action: allFailed ? "sync.meta.failed" : "sync.meta.completed",
        entity_type: "flavor",
        entity_id: flv,
        entity_label: `Cron Meta (${flv})`,
        status: allFailed ? "error" : "ok",
        error_message: stats.firstError,
        source: "server",
        metadata: {
          trigger: "cron",
          durationMs,
          accountsSynced: stats.total,
          succeeded: stats.ok,
          failed: stats.total - stats.ok,
          rowsUpserted: stats.rows,
          tokenExpired: stats.tokenExpired,
        },
      });
    }
    trackActivity(events);

    // Fase 2: doble check automático de entradas `Anuncio` en el Planificador (aislado por flavor+cliente).
    const verifiedClients = new Set<string>();
    for (const account of result.accounts) {
      if (!account.ok || !account.clientId || verifiedClients.has(account.clientId)) continue;
      verifiedClients.add(account.clientId);
      try {
        const { data: cRow } = await db
          .from("clients")
          .select("id, name, flavor_id, dossier")
          .eq("id", account.clientId)
          .eq("flavor_id", account.flavorId)
          .maybeSingle();
        if (!cRow) continue;
        const dossier = asDossier(cRow.dossier);
        await runAutoVerifyForClient(db, {
          flavorId: String(cRow.flavor_id),
          clientId: String(cRow.id),
          clientName: String(cRow.name ?? "Cliente"),
          mode: "meta_ads",
          campaigns: dossier.activeCampaigns,
        });
      } catch (vErr) {
        console.warn(
          "[cron/meta-sync] auto-verify failed:",
          vErr instanceof Error ? vErr.message : String(vErr),
        );
      }
    }
  }
  return NextResponse.json(result);
}