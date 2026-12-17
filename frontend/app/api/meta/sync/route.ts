import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/auth/rateLimit";
import { syncMetaAdMetrics } from "@/lib/meta/sync";
import { formatMetaErrorMessage } from "@/lib/meta/tokens";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";

type Body = {
  clientId?: string;
  linkId?: string;
  days?: number;
};

const SYNC_COOLDOWN_MS = 90 * 1000;

export async function POST(request: NextRequest) {
  try {
    const { db, flavor } = await metaFlavorMemberSession();
    const body = (await request.json().catch(() => ({}))) as Body;
    if (body.clientId) {
      const limited = checkRateLimit(
        `meta-manual-sync:${flavor}:${body.clientId}`,
        1,
        SYNC_COOLDOWN_MS,
      );
      if (!limited.ok) {
        return NextResponse.json(
          {
            error: `Esperá ${limited.retryAfterSec}s antes de volver a sincronizar este cliente.`,
            retryAfterSec: limited.retryAfterSec,
          },
          { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } },
        );
      }
    }
    const days = body.days === 7 || body.days === 30 || body.days === 90 ? body.days : 30;
    // syncMetaAdMetrics upserts account daily metrics and runs syncMetaCampaignStructure
    // (entity metrics: messages, leads, purchases, ROAS) per active link.
    const result = await syncMetaAdMetrics(db, { flavor }, {
      days,
      clientId: body.clientId,
      linkId: body.linkId,
    });
    return NextResponse.json(result);
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    const message = formatMetaErrorMessage(e instanceof Error ? e : new Error("Sync failed"));
    return NextResponse.json({ error: message }, { status: 500 });
  }
}