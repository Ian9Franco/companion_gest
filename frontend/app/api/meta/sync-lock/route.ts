import { NextRequest, NextResponse } from "next/server";
import {
  acquireMetaSyncLock,
  fetchProfileDisplayName,
  releaseMetaSyncLock,
  touchMetaSyncProgress,
  type MetaSyncMode,
} from "@/lib/meta/flavorSyncStatus";
import {
  allowsMetaBatchSync,
  allowsMetaManualBatch10,
  META_CLIENT_ONLY_MESSAGE,
  META_MANUAL_BATCH10_ONLY_FANGER_MESSAGE,
} from "@/lib/meta/flavorSyncPolicy";
import { loadFlavorSyncSwitches } from "@/lib/meta/flavorSyncConfig";
import { isSupabaseSchemaCacheMiss } from "@/lib/meta/supabaseSchema";
import { DriveError, metaAdminSession, metaFlavorMemberSession } from "@/lib/meta/serverAuth";

type Body = {
  action?: "acquire" | "progress" | "release";
  mode?: MetaSyncMode;
  totalCount?: number;
  completedCount?: number;
  currentClientName?: string;
  lastSummary?: string;
};

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as Body;
    const action = body.action;
    if (action !== "acquire" && action !== "progress" && action !== "release") {
      return NextResponse.json({ error: "Acción inválida" }, { status: 400 });
    }

    const mode = body.mode ?? "client";
    const session =
      (mode === "all" || mode === "batch10") && action === "acquire"
        ? await metaAdminSession()
        : await metaFlavorMemberSession();
    const { db, flavor, uid } = session;

    if (action === "acquire") {
      if (mode === "batch10" && !allowsMetaManualBatch10(flavor)) {
        return NextResponse.json(
          { error: META_MANUAL_BATCH10_ONLY_FANGER_MESSAGE },
          { status: 403 },
        );
      }
      if (!allowsMetaBatchSync(flavor)) {
        const allowedManualBatch10 = mode === "batch10" && allowsMetaManualBatch10(flavor);
        if (mode === "all" || (!allowedManualBatch10 && mode !== "client")) {
          return NextResponse.json({ error: META_CLIENT_ONLY_MESSAGE }, { status: 403 });
        }
      }
      const syncSwitches = await loadFlavorSyncSwitches(db, flavor);
      if (!syncSwitches.manualSyncEnabled) {
        return NextResponse.json({ error: "manual_sync_disabled" }, { status: 403 });
      }
    }

    const userName = await fetchProfileDisplayName(db, uid);

    if (action === "acquire") {
      const totalCount = Math.max(0, Math.floor(body.totalCount ?? 1));
      const teamSync = await acquireMetaSyncLock(db, flavor, uid, userName, mode, totalCount);
      return NextResponse.json({ teamSync });
    }

    if (action === "progress") {
      const totalCount = Math.max(0, Math.floor(body.totalCount ?? 0));
      const completedCount = Math.max(0, Math.floor(body.completedCount ?? 0));
      const currentClientName = String(body.currentClientName ?? "").trim() || "…";
      await touchMetaSyncProgress(db, flavor, uid, {
        completedCount,
        totalCount,
        currentClientName,
      });
      return NextResponse.json({ ok: true });
    }

    const summary = String(body.lastSummary ?? "Sync manual completado").trim() || "Sync manual completado";
    const teamSync = await releaseMetaSyncLock(db, flavor, uid, userName, summary);
    return NextResponse.json({ teamSync });
  } catch (e) {
    if (isSupabaseSchemaCacheMiss(e)) {
      return NextResponse.json({
        teamSync: null,
        teamSyncOptional: true,
        hint: "Aplicá supabase/migrations/20261217220000_meta_sync_status.sql y 20261217231500_meta_sync_lock_and_batch_cooldown.sql para sync en equipo.",
      });
    }
    if (e instanceof DriveError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    return NextResponse.json({ error: "No se pudo actualizar el lock de sync" }, { status: 500 });
  }
}