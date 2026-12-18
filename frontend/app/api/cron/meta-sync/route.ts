import { NextRequest, NextResponse } from "next/server";
import { allowsMetaBatchSync } from "@/lib/meta/flavorSyncPolicy";
import { getCronSecret } from "@/lib/meta/config";
import {
  loadFlavorSyncSwitchesMap,
  switchesForFlavor,
} from "@/lib/meta/flavorSyncConfig";
import { recordCronMetaSyncComplete } from "@/lib/meta/flavorSyncStatus";
import { syncMetaAdMetrics } from "@/lib/meta/sync";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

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
  const result = await syncMetaAdMetrics(db, flavorId ? { flavor: flavorId } : "all-flavors", {
    days: 7,
    clientId,
    limit,
    cronFlavorLocks,
    enforceAutoSync: true,
  });
  if (result.processed > 0) {
    const byFlavor = new Map<string, { ok: number; total: number }>();
    for (const account of result.accounts) {
      const stats = byFlavor.get(account.flavorId) ?? { ok: 0, total: 0 };
      stats.total += 1;
      if (account.ok) stats.ok += 1;
      byFlavor.set(account.flavorId, stats);
    }
    for (const [flavorId, stats] of byFlavor) {
      await recordCronMetaSyncComplete(
        db,
        flavorId,
        `Cron: ${stats.ok}/${stats.total} ok`,
      );
    }
  }
  return NextResponse.json(result);
}