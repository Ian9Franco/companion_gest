import { randomUUID } from "node:crypto";
import type { getSupabaseAdminClient } from "@/lib/supabase/admin";
import type { PlannerVerificationSource } from "@/lib/planner/verification";

type AdminDb = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

export type VerificationNotificationKind =
  | "verified"
  | "suggested"
  | "missing"
  | "wrong_version";

export interface VerificationNotificationInput {
  flavorId: string;
  clientId: string;
  clientName: string;
  taskTitle: string;
  event: VerificationNotificationKind;
  source: PlannerVerificationSource;
  score?: number;
  createdBy?: string | null;
  assigneeIds?: string[];
}

export function buildVerificationNotificationCopy(
  input: Pick<
    VerificationNotificationInput,
    "clientName" | "taskTitle" | "event" | "source" | "score"
  >,
): { title: string; body: string } {
  const channel =
    input.source === "meta_ads"
      ? "Meta Ads"
      : input.source === "instagram_story"
        ? "IG Stories"
        : "Instagram";

  switch (input.event) {
    case "verified":
      return {
        title: `Verificado · ${input.clientName}`,
        body: `Detecté en ${channel} que "${input.taskTitle}" ya está ${input.source === "meta_ads" ? "en pauta" : "publicada"}.`,
      };
    case "suggested":
      return {
        title: `Confirmar publicación · ${input.clientName}`,
        body: `Posible coincidencia en ${channel} para "${input.taskTitle}" (${input.score ?? 0}%). Confirmá en 1 clic.`,
      };
    case "wrong_version":
      return {
        title: `Revisar versión · ${input.clientName}`,
        body: `La captura detectada en ${channel} para "${input.taskTitle}" no coincide fuerte con la última versión aprobada.`,
      };
    case "missing":
      return {
        title: `Sin detectar · ${input.clientName}`,
        body: `"${input.taskTitle}" estaba programada y todavía no aparece en ${channel}.`,
      };
  }
}

/**
 * Conecta las verificaciones del Planificador al funnel unificado de notificaciones:
 * 1) Suscriptores de `user_client_priorities` (mismo cliente + flavor).
 * 2) Creador (`created_by`) y responsables (`assignee_ids`) de la entrada (sin duplicar).
 *
 * Además, el update previo de `tasks.platform_statuses` dispara el trigger SQL existente
 * `tasks_enqueue_planner_piece_push` → Edge Function `task-push` (Web Push con dedupe).
 */
export async function dispatchVerificationNotifications(
  db: AdminDb,
  input: VerificationNotificationInput,
): Promise<number> {
  const recipientIds = new Set<string>();

  const { data: subs } = await db
    .from("user_client_priorities")
    .select("user_id")
    .eq("client_id", input.clientId)
    .eq("flavor_id", input.flavorId);

  for (const sub of subs ?? []) {
    if (sub.user_id) recipientIds.add(String(sub.user_id));
  }
  if (input.createdBy && input.createdBy.trim()) {
    recipientIds.add(input.createdBy.trim());
  }
  for (const aid of input.assigneeIds ?? []) {
    if (typeof aid === "string" && aid.trim()) recipientIds.add(aid.trim());
  }

  if (recipientIds.size === 0) return 0;

  const { title, body } = buildVerificationNotificationCopy(input);
  const rows = [...recipientIds].map((recipientId) => ({
    id: randomUUID(),
    flavor_id: input.flavorId,
    recipient_id: recipientId,
    kind: "client",
    title,
    body,
    link_href: "/planner",
  }));

  const { error } = await db.from("notifications").insert(rows);
  return error ? 0 : rows.length;
}
