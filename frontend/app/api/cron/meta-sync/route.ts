import { NextRequest, NextResponse } from "next/server";
import { getCronSecret } from "@/lib/meta/config";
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

  const clientId = request.nextUrl.searchParams.get("clientId")?.trim() || undefined;
  const rawLimit = Number(request.nextUrl.searchParams.get("limit"));
  const limit =
    Number.isFinite(rawLimit) && rawLimit > 0
      ? Math.min(15, Math.floor(rawLimit))
      : 10;
  const result = await syncMetaAdMetrics(db, "all-flavors", { days: 7, clientId, limit });
  return NextResponse.json(result);
}