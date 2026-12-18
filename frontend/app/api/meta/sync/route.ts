import { NextRequest, NextResponse } from "next/server";
import { assertMetaSyncSlotForManualRun } from "@/lib/meta/flavorSyncStatus";
import { loadFlavorSyncSwitches } from "@/lib/meta/flavorSyncConfig";
import {
  META_CLIENT_COOLDOWN_MS,
  msUntilCooldownEnds,
} from "@/lib/meta/metaSyncCooldown";
import { syncMetaAdMetrics } from "@/lib/meta/sync";
import { formatMetaErrorMessage } from "@/lib/meta/tokens";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";

type Body = {
  clientId?: string;
  linkId?: string;
  days?: number;
};

export async function POST(request: NextRequest) {
  try {
    const { db, flavor, uid } = await metaFlavorMemberSession();
    const body = (await request.json().catch(() => ({}))) as Body;

    const syncSwitches = await loadFlavorSyncSwitches(db, flavor);
    if (!syncSwitches.manualSyncEnabled) {
      return NextResponse.json({ error: "manual_sync_disabled" }, { status: 403 });
    }

    await assertMetaSyncSlotForManualRun(db, flavor, uid);

    if (body.clientId) {
      const { data: link, error: linkErr } = await db
        .from("client_ad_account_links")
        .select("id, last_synced_at")
        .eq("source", "meta")
        .eq("flavor_id", flavor)
        .eq("client_id", body.clientId)
        .eq("active", true)
        .maybeSingle();
      if (linkErr) throw linkErr;

      const remaining = msUntilCooldownEnds(
        link?.last_synced_at ? String(link.last_synced_at) : null,
        META_CLIENT_COOLDOWN_MS,
      );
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

    const days = body.days === 7 || body.days === 30 || body.days === 90 ? body.days : 30;
    const result = await syncMetaAdMetrics(db, { flavor }, {
      days,
      clientId: body.clientId,
      linkId: body.linkId,
    });

    if (result.rateLimited) {
      return NextResponse.json(result, { status: 429 });
    }
    return NextResponse.json(result);
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    const message = formatMetaErrorMessage(e instanceof Error ? e : new Error("Sync failed"));
    return NextResponse.json({ error: message }, { status: 500 });
  }
}