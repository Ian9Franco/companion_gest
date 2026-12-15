import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  ChannelReadMap,
  ClientDossierHistoryEntry,
  ClientMonthlyArchive,
  ClientMonthlyArchiveDeliverable,
  ClientServiceItem,
  CommissionExtra,
  CommissionRates,
  ResourceComment,
} from "@/lib/types";
import { isUuid } from "./workspace";

/**
 * Helpers de persistencia en Supabase para los módulos del roadmap:
 * - task_reads (tracking de lectura por asignado)
 * - channel_reads (confirmaciones de lectura "Visto por" en chat)
 * - last_seen_at / status en profiles (última vez en línea + modo ocupado)
 * - resource_comments (conversación en SOPs y recursos)
 * - client_dossier_history (diff histórico por solapa en Ficha 360°)
 * - commission_extras y commission_rates (exclusivo flavor Fanger)
 */

function logErr(action: string, error: { message?: string } | null) {
  if (error) console.error(`[roadmapSync] ${action}: ${error.message ?? "error"}`);
}

export async function fetchChannelReads(
  supabase: SupabaseClient
): Promise<ChannelReadMap> {
  const { data, error } = await supabase
    .from("channel_reads")
    .select("channel_id, user_id, last_read_at");
  if (error) {
    logErr("cargar lecturas de chat", error);
    return {};
  }
  const map: ChannelReadMap = {};
  for (const row of data ?? []) {
    const ch = String(row.channel_id);
    const uid = String(row.user_id);
    if (!map[ch]) map[ch] = {};
    map[ch][uid] = String(row.last_read_at || "");
  }
  return map;
}

export async function markChannelReadRemote(
  supabase: SupabaseClient,
  flavorId: string,
  channelId: string,
  userId: string
): Promise<void> {
  if (!channelId || !isUuid(userId)) return;
  const { error } = await supabase.from("channel_reads").upsert(
    {
      channel_id: channelId,
      user_id: userId,
      flavor_id: flavorId,
      last_read_at: new Date().toISOString(),
    },
    { onConflict: "channel_id,user_id" }
  );
  logErr("marcar canal leído", error);
}

export async function touchLastSeenRemote(
  supabase: SupabaseClient,
  userId: string,
  status?: "online" | "meeting" | "focus"
): Promise<void> {
  if (!isUuid(userId)) return;
  const patch: Record<string, string> = { last_seen_at: new Date().toISOString() };
  if (status) patch.status = status;
  const { error } = await supabase.from("profiles").update(patch).eq("id", userId);
  logErr("actualizar última vez en línea", error);
}

export async function fetchTaskReads(
  supabase: SupabaseClient
): Promise<Record<string, string[]>> {
  const { data, error } = await supabase
    .from("task_reads")
    .select("task_id, user_id");
  if (error) {
    logErr("cargar lecturas de tareas", error);
    return {};
  }
  const map: Record<string, string[]> = {};
  for (const row of data ?? []) {
    const taskId = String(row.task_id);
    const userId = String(row.user_id);
    if (!map[taskId]) map[taskId] = [];
    if (!map[taskId].includes(userId)) map[taskId].push(userId);
  }
  return map;
}

export async function markTaskReadRemote(
  supabase: SupabaseClient,
  flavorId: string,
  taskId: string,
  userId: string
): Promise<void> {
  if (!isUuid(taskId) || !isUuid(userId)) return;
  const { error } = await supabase.from("task_reads").upsert(
    {
      task_id: taskId,
      user_id: userId,
      flavor_id: flavorId,
      read_at: new Date().toISOString(),
    },
    { onConflict: "task_id,user_id" }
  );
  logErr("marcar tarea leída", error);
}

export async function fetchResourceComments(
  supabase: SupabaseClient,
  resourceId: string
): Promise<ResourceComment[]> {
  if (!isUuid(resourceId)) return [];
  const { data, error } = await supabase
    .from("resource_comments")
    .select("id, resource_id, author_id, body, created_at")
    .eq("resource_id", resourceId)
    .order("created_at", { ascending: true });
  if (error) {
    logErr("cargar comentarios de recurso", error);
    return [];
  }
  return (data ?? []).map((row) => ({
    id: String(row.id),
    resourceId: String(row.resource_id),
    authorId: String(row.author_id),
    body: String(row.body || ""),
    createdAt: String(row.created_at || ""),
  }));
}

export async function insertResourceComment(
  supabase: SupabaseClient,
  flavorId: string,
  resourceId: string,
  authorId: string,
  body: string
): Promise<string | null> {
  if (!isUuid(resourceId) || !isUuid(authorId)) return "Recurso o usuario inválido.";
  const clean = body.trim();
  if (!clean) return "Escribí un comentario.";
  const { error } = await supabase.from("resource_comments").insert({
    flavor_id: flavorId,
    resource_id: resourceId,
    author_id: authorId,
    body: clean,
  });
  if (error) {
    logErr("crear comentario de recurso", error);
    return error.message;
  }
  return null;
}

export async function fetchClientDossierHistory(
  supabase: SupabaseClient,
  clientId: string
): Promise<ClientDossierHistoryEntry[]> {
  if (!isUuid(clientId)) return [];
  const { data, error } = await supabase
    .from("client_dossier_history")
    .select("id, client_id, section_label, author_id, author_name, previous_text, new_text, created_at")
    .eq("client_id", clientId)
    .order("created_at", { ascending: false })
    .limit(60);
  if (error) {
    logErr("cargar historial de dossier", error);
    return [];
  }
  return (data ?? []).map((row) => ({
    id: String(row.id),
    clientId: String(row.client_id),
    sectionLabel: String(row.section_label || "Ficha"),
    authorId: row.author_id ? String(row.author_id) : undefined,
    authorName: String(row.author_name || "Equipo"),
    previousText: String(row.previous_text || ""),
    newText: String(row.new_text || ""),
    createdAt: String(row.created_at || ""),
  }));
}

export async function insertClientDossierHistory(
  supabase: SupabaseClient,
  flavorId: string,
  entry: {
    clientId: string;
    sectionLabel: string;
    authorId?: string;
    authorName: string;
    previousText: string;
    newText: string;
  }
): Promise<void> {
  if (!isUuid(entry.clientId)) return;
  if (entry.previousText.trim() === entry.newText.trim()) return;
  const { error } = await supabase.from("client_dossier_history").insert({
    flavor_id: flavorId,
    client_id: entry.clientId,
    section_label: entry.sectionLabel,
    author_id: isUuid(entry.authorId) ? entry.authorId : null,
    author_name: entry.authorName,
    previous_text: entry.previousText,
    new_text: entry.newText,
  });
  logErr("guardar historial de dossier", error);
}

export async function toggleClientNotePinnedRemote(
  supabase: SupabaseClient,
  noteId: string,
  pinned: boolean
): Promise<boolean> {
  if (!isUuid(noteId)) return false;
  const { error } = await supabase
    .from("client_saved_messages")
    .update({ pinned })
    .eq("id", noteId);
  if (error) {
    logErr("fijar nota de cliente", error);
    return false;
  }
  return true;
}

export async function fetchCommissionExtras(
  supabase: SupabaseClient,
  year: number,
  month: number
): Promise<CommissionExtra[]> {
  const { data, error } = await supabase
    .from("commission_extras")
    .select("id, user_id, client_id, period_year, period_month, title, amount, notes, created_at")
    .eq("period_year", year)
    .eq("period_month", month)
    .order("created_at", { ascending: false });
  if (error) {
    logErr("cargar adicionales de comisión", error);
    return [];
  }
  return (data ?? []).map((row) => ({
    id: String(row.id),
    userId: String(row.user_id),
    clientId: row.client_id ? String(row.client_id) : undefined,
    periodYear: Number(row.period_year) || year,
    periodMonth: Number(row.period_month) || month,
    title: String(row.title || ""),
    amount: Number(row.amount) || 0,
    notes: String(row.notes || ""),
    createdAt: String(row.created_at || ""),
  }));
}

export async function insertCommissionExtra(
  supabase: SupabaseClient,
  flavorId: string,
  input: {
    userId: string;
    clientId?: string;
    periodYear: number;
    periodMonth: number;
    title: string;
    amount: number;
    notes: string;
  }
): Promise<CommissionExtra | null> {
  if (!isUuid(input.userId)) return null;
  const { data, error } = await supabase
    .from("commission_extras")
    .insert({
      flavor_id: flavorId,
      user_id: input.userId,
      client_id: isUuid(input.clientId) ? input.clientId : null,
      period_year: input.periodYear,
      period_month: input.periodMonth,
      title: input.title.trim(),
      amount: Number(input.amount) || 0,
      notes: input.notes.trim(),
    })
    .select("id, user_id, client_id, period_year, period_month, title, amount, notes, created_at")
    .single();
  if (error || !data) {
    logErr("crear adicional de comisión", error);
    return null;
  }
  return {
    id: String(data.id),
    userId: String(data.user_id),
    clientId: data.client_id ? String(data.client_id) : undefined,
    periodYear: Number(data.period_year),
    periodMonth: Number(data.period_month),
    title: String(data.title),
    amount: Number(data.amount) || 0,
    notes: String(data.notes || ""),
    createdAt: String(data.created_at || ""),
  };
}

export async function deleteCommissionExtraRemote(
  supabase: SupabaseClient,
  extraId: string
): Promise<boolean> {
  if (!isUuid(extraId)) return false;
  const { error } = await supabase.from("commission_extras").delete().eq("id", extraId);
  if (error) {
    logErr("eliminar adicional de comisión", error);
    return false;
  }
  return true;
}

export async function saveOwnCommissionRates(
  supabase: SupabaseClient,
  userId: string,
  rates: CommissionRates
): Promise<string | null> {
  if (!isUuid(userId)) return "Usuario inválido.";
  const { error } = await supabase
    .from("profiles")
    .update({ commission_rates: rates })
    .eq("id", userId);
  if (error) {
    logErr("guardar tarifas de comisión", error);
    return error.message;
  }
  return null;
}

function mapMonthlyArchive(row: Record<string, unknown>): ClientMonthlyArchive {
  return {
    id: String(row.id),
    clientId: String(row.client_id),
    periodYear: Number(row.period_year) || new Date().getFullYear(),
    periodMonth: Number(row.period_month) || 0,
    pubCount: Number(row.pub_count) || 0,
    disCount: Number(row.dis_count) || 0,
    vidCount: Number(row.vid_count) || 0,
    webCount: Number(row.web_count) || 0,
    mailingCount: Number(row.mailing_count) || 0,
    totalTasks: Number(row.total_tasks) || 0,
    completedTasks: Number(row.completed_tasks) || 0,
    servicesSnapshot: Array.isArray(row.services_snapshot)
      ? (row.services_snapshot as ClientServiceItem[])
      : [],
    deliverablesSnapshot: Array.isArray(row.deliverables_snapshot)
      ? (row.deliverables_snapshot as ClientMonthlyArchiveDeliverable[])
      : [],
    archivedBy: row.archived_by ? String(row.archived_by) : undefined,
    archivedAt: String(row.archived_at || ""),
  };
}

export async function fetchClientArchives(
  supabase: SupabaseClient,
  clientId: string
): Promise<ClientMonthlyArchive[]> {
  if (!isUuid(clientId)) return [];
  const { data, error } = await supabase
    .from("client_monthly_archives")
    .select("*")
    .eq("client_id", clientId)
    .order("period_year", { ascending: false })
    .order("period_month", { ascending: false });
  if (error) {
    logErr("cargar historial mensual del cliente", error);
    return [];
  }
  return (data ?? []).map((row) => mapMonthlyArchive(row as Record<string, unknown>));
}

export async function archiveClientMonthRemote(
  supabase: SupabaseClient,
  input: {
    clientId: string;
    year: number;
    month: number;
    finalizeCompleted?: boolean;
    flavorId?: string;
  }
): Promise<ClientMonthlyArchive | null> {
  if (!isUuid(input.clientId)) return null;
  const { data, error } = await supabase.rpc("archive_client_month", {
    p_client_id: input.clientId,
    p_year: input.year,
    p_month: input.month,
    p_finalize_completed: Boolean(input.finalizeCompleted),
    p_flavor_id: input.flavorId ?? null,
  });
  if (error) {
    logErr("cerrar mes del cliente", error);
    return null;
  }
  return data ? mapMonthlyArchive(data as Record<string, unknown>) : null;
}
