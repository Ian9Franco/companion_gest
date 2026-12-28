import { NextRequest, NextResponse } from "next/server";
import { loadFlavorMetaSyncRow } from "@/lib/meta/flavorSyncStatus";
import {
  loadFlavorSyncSwitches,
  updateFlavorSyncSwitches,
} from "@/lib/meta/flavorSyncConfig";
import type { FlavorSyncSwitches } from "@/lib/meta/flavorSyncStatusTypes";
import { DriveError, metaAdminSession, metaFlavorMemberSession } from "@/lib/meta/serverAuth";

function switchesPayload(switches: FlavorSyncSwitches) {
  return {
    autoSyncEnabled: switches.autoSyncEnabled,
    manualSyncEnabled: switches.manualSyncEnabled,
    disabledByEnv: switches.disabledByEnv,
    pausedReason: switches.pausedReason,
  };
}

export async function GET() {
  try {
    const { db, flavor } = await metaFlavorMemberSession();
    const [teamSync, switches] = await Promise.all([
      loadFlavorMetaSyncRow(db, flavor),
      loadFlavorSyncSwitches(db, flavor),
    ]);
    return NextResponse.json({
      teamSync,
      tokenExpired: Number(teamSync?.last_error_code) === 190,
      ...switchesPayload(switches),
    });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    return NextResponse.json({ error: "No se pudo leer el estado de sync" }, { status: 500 });
  }
}

type PatchBody = {
  autoSyncEnabled?: unknown;
  manualSyncEnabled?: unknown;
  pausedReason?: unknown;
};

export async function PATCH(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as PatchBody;
    const auto = body.autoSyncEnabled;
    const manual = body.manualSyncEnabled;
    const pausedReason = body.pausedReason;

    if (auto === undefined && manual === undefined && pausedReason === undefined) {
      return NextResponse.json({ error: "invalid_body" }, { status: 400 });
    }
    if (auto !== undefined && typeof auto !== "boolean") {
      return NextResponse.json({ error: "invalid_body" }, { status: 400 });
    }
    if (manual !== undefined && typeof manual !== "boolean") {
      return NextResponse.json({ error: "invalid_body" }, { status: 400 });
    }
    if (pausedReason !== undefined && pausedReason !== null && typeof pausedReason !== "string") {
      return NextResponse.json({ error: "invalid_body" }, { status: 400 });
    }

    const { db, flavor } = await metaAdminSession();
    const switches = await updateFlavorSyncSwitches(db, flavor, {
      autoSyncEnabled: auto as boolean | undefined,
      manualSyncEnabled: manual as boolean | undefined,
      pausedReason: pausedReason as string | null | undefined,
    });
    const teamSync = await loadFlavorMetaSyncRow(db, flavor);
    return NextResponse.json({
      teamSync,
      tokenExpired: Number(teamSync?.last_error_code) === 190,
      ...switchesPayload(switches),
    });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    return NextResponse.json({ error: "No se pudo actualizar el switch de sync" }, { status: 500 });
  }
}
