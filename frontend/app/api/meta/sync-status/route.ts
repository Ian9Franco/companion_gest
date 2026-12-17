import { NextResponse } from "next/server";
import { loadFlavorMetaSyncRow } from "@/lib/meta/flavorSyncStatus";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";

export async function GET() {
  try {
    const { db, flavor } = await metaFlavorMemberSession();
    const teamSync = await loadFlavorMetaSyncRow(db, flavor);
    return NextResponse.json({ teamSync });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    return NextResponse.json({ error: "No se pudo leer el estado de sync" }, { status: 500 });
  }
}