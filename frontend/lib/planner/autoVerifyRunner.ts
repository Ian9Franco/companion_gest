import { randomUUID } from "node:crypto";
import type { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { decodeWorkflow, encodeWorkflow } from "@/lib/taskWorkflow";
import type { ClientCampaign, TaskItem } from "@/lib/types";
import type { OrganicItemCandidate } from "@/lib/planner/matchOrganicPost";
import {
  MISSING_AFTER_HOURS,
  SYSTEM_ACTOR,
  entryKind,
  evaluateAdEntry,
  evaluateOrganicEntry,
  flattenMetaAds,
  isEligibleForAutoCheck,
  plannedTimestampMs,
  verificationPatch,
} from "@/lib/planner/verification";

type AdminDb = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

const TASK_SELECT =
  "id, client_id, flavor_id, item_type, title, status, content_type, platforms, platform_statuses, notes, plan_year, plan_month, plan_day, start_time, tags, deleted_at";

function rowToTask(row: Record<string, unknown>): TaskItem {
  const wf = decodeWorkflow(row.platform_statuses);
  return {
    id: String(row.id),
    clientId: String(row.client_id ?? ""),
    itemType: row.item_type === "task" ? "task" : "publication",
    title: String(row.title ?? ""),
    description: "",
    status: String(row.status ?? "planificada") as TaskItem["status"],
    priority: "media",
    category: "",
    contentType: String(row.content_type ?? "Otro") as TaskItem["contentType"],
    platforms: Array.isArray(row.platforms) ? (row.platforms as TaskItem["platforms"]) : [],
    platformStatuses: wf.platformStatuses,
    publicationStatus: wf.publicationStatus,
    productionChange: wf.productionChange,
    publicationChange: wf.publicationChange,
    adPlan: wf.adPlan,
    verification: wf.verification,
    notes: String(row.notes ?? ""),
    internalNotes: "",
    planYear: Number(row.plan_year ?? 0),
    planMonth: Number(row.plan_month ?? 0),
    planDay: Number(row.plan_day ?? 1),
    dayIndex: 0,
    durationDays: 1,
    startTime: String(row.start_time ?? "10:00"),
    endTime: "11:00",
    dueDate: "",
    assigneeIds: [],
    createdBy: "",
    subtasks: [],
    tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
  };
}

export interface AutoVerifySummary {
  checked: number;
  verified: number;
  suggested: number;
  missing: number;
  notified: number;
}

/**
 * Devuelve los `client_id` del flavor (opcional) que tienen al menos una entrada
 * orgánica del Planificador vencida y pendiente de verificar (usado por `?onlyPending=1`).
 */
export async function listClientIdsWithPendingOrganic(
  db: AdminDb,
  flavorId?: string | null,
  nowMs: number = Date.now(),
): Promise<Set<string>> {
  let query = db
    .from("tasks")
    .select(TASK_SELECT)
    .eq("item_type", "publication")
    .is("deleted_at", null)
    .neq("status", "descartada")
    .limit(500);
  if (flavorId) query = query.eq("flavor_id", flavorId);

  const { data, error } = await query;
  if (error || !data) return new Set();

  const ids = new Set<string>();
  for (const row of data) {
    const task = rowToTask(row as Record<string, unknown>);
    const kind = entryKind(task);
    if ((kind === "feed" || kind === "story") && isEligibleForAutoCheck(task, nowMs)) {
      ids.add(task.clientId);
    }
  }
  return ids;
}

async function notifyClientSubscribers(
  db: AdminDb,
  params: { flavorId: string; clientId: string; title: string; body: string },
): Promise<number> {
  const { data: subs } = await db
    .from("user_client_priorities")
    .select("user_id")
    .eq("client_id", params.clientId)
    .eq("flavor_id", params.flavorId);
  if (!subs?.length) return 0;

  const rows = subs.map((s) => ({
    id: randomUUID(),
    flavor_id: params.flavorId,
    recipient_id: String(s.user_id),
    kind: "client",
    title: params.title,
    body: params.body,
    link_href: `/planner`,
  }));
  const { error } = await db.from("notifications").insert(rows);
  return error ? 0 : rows.length;
}

/**
 * Ejecuta la verificación automática acotada estrictamente a UN `flavor_id` + `client_id`.
 * Respeta el candado 1-a-1: un post/story/anuncio ya emparejado no se reutiliza.
 */
export async function runAutoVerifyForClient(
  db: AdminDb,
  params: {
    flavorId: string;
    clientId: string;
    clientName: string;
    mode: "organic" | "meta_ads";
    organicItems?: OrganicItemCandidate[];
    campaigns?: ClientCampaign[];
    nowMs?: number;
  },
): Promise<AutoVerifySummary> {
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const summary: AutoVerifySummary = {
    checked: 0,
    verified: 0,
    suggested: 0,
    missing: 0,
    notified: 0,
  };

  const { data: rows, error } = await db
    .from("tasks")
    .select(TASK_SELECT)
    .eq("flavor_id", params.flavorId)
    .eq("client_id", params.clientId)
    .eq("item_type", "publication")
    .is("deleted_at", null)
    .limit(200);
  if (error || !rows?.length) return summary;

  const tasks = rows.map((r) => rowToTask(r as Record<string, unknown>));

  // Candado 1-a-1: IDs externos ya asignados a cualquier entrada verificada del cliente.
  const claimed = new Set<string>();
  for (const t of tasks) {
    if (t.verification?.status === "verified" && t.verification.matchedExternalId) {
      claimed.add(t.verification.matchedExternalId);
    }
  }

  const metaAds = params.mode === "meta_ads" ? flattenMetaAds(params.campaigns) : [];
  const organic = params.mode === "organic" ? (params.organicItems ?? []) : [];

  for (const task of tasks) {
    const kind = entryKind(task);
    if (!kind) continue;
    if (params.mode === "meta_ads" && kind !== "ad") continue;
    if (params.mode === "organic" && kind === "ad") continue;
    if (!isEligibleForAutoCheck(task, nowMs)) continue;

    summary.checked += 1;

    const evalRes =
      kind === "ad"
        ? evaluateAdEntry(task, metaAds, claimed)
        : evaluateOrganicEntry(task, kind, organic, claimed);

    const elapsedHours = (nowMs - plannedTimestampMs(task)) / 3_600_000;
    const finalRes =
      evalRes.status === "unverified" && elapsedHours >= MISSING_AFTER_HOURS
        ? { status: "missing" as const, source: evalRes.source, score: evalRes.score }
        : evalRes;

    // Evitar re-notificar exactamente el mismo estado ya registrado.
    const sameStatus =
      task.verification?.status === finalRes.status &&
      task.verification?.matchedExternalId ===
        ("matchedExternalId" in finalRes ? finalRes.matchedExternalId : undefined);

    const patch = verificationPatch(task, finalRes, nowIso, { auto: true, actor: SYSTEM_ACTOR });
    const nextTask: TaskItem = { ...task, ...patch };
    const updates: Record<string, unknown> = {
      platform_statuses: encodeWorkflow(nextTask),
      updated_at: nowIso,
    };
    if (finalRes.status === "verified" && finalRes.source !== "meta_ads") {
      updates.platforms = nextTask.platforms;
    }

    const { error: updErr } = await db
      .from("tasks")
      .update(updates)
      .eq("id", task.id)
      .eq("flavor_id", params.flavorId)
      .eq("client_id", params.clientId);
    if (updErr) continue;

    if (finalRes.status === "verified") {
      if ("matchedExternalId" in finalRes && finalRes.matchedExternalId) {
        claimed.add(finalRes.matchedExternalId);
      }
      summary.verified += 1;
      if (!sameStatus) {
        summary.notified += await notifyClientSubscribers(db, {
          flavorId: params.flavorId,
          clientId: params.clientId,
          title: `Verificado · ${params.clientName}`,
          body:
            finalRes.source === "meta_ads"
              ? `Detecté en Meta Ads que "${task.title}" ya está en pauta.`
              : `Detecté en Instagram que "${task.title}" ya fue publicada.`,
        });
      }
    } else if (finalRes.status === "suggested") {
      summary.suggested += 1;
      if (!sameStatus) {
        summary.notified += await notifyClientSubscribers(db, {
          flavorId: params.flavorId,
          clientId: params.clientId,
          title: `Confirmar publicación · ${params.clientName}`,
          body:
            finalRes.source === "meta_ads"
              ? `Encontré un anuncio parecido a "${task.title}" en Meta Ads (${finalRes.score}%). Confirmá en 1 clic.`
              : `Encontré una posible coincidencia para "${task.title}" en Instagram (${finalRes.score}%). Confirmá en 1 clic.`,
        });
      }
    } else if (finalRes.status === "missing") {
      summary.missing += 1;
      if (!sameStatus) {
        summary.notified += await notifyClientSubscribers(db, {
          flavorId: params.flavorId,
          clientId: params.clientId,
          title: `Sin detectar · ${params.clientName}`,
          body:
            finalRes.source === "meta_ads"
              ? `"${task.title}" estaba programada y todavía no aparece en Meta Ads.`
              : `"${task.title}" estaba programada y todavía no aparece en Instagram.`,
        });
      }
    }
  }

  return summary;
}
