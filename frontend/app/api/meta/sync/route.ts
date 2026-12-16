import { NextRequest, NextResponse } from "next/server";
import { syncMetaAdMetrics } from "@/lib/meta/sync";
import { formatMetaErrorMessage } from "@/lib/meta/tokens";
import { DriveError, metaAdminSession } from "@/lib/meta/serverAuth";

type Body = {
  clientId?: string;
  linkId?: string;
  days?: number;
};

export async function POST(request: NextRequest) {
  try {
    const { db } = await metaAdminSession();
    const body = (await request.json().catch(() => ({}))) as Body;
    const days = body.days === 30 || body.days === 90 ? body.days : 30;
    const result = await syncMetaAdMetrics(db, {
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