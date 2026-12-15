import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import type { ProfileIconId } from "@/components/ui/ProfileIcon";
import {
  normalizeCommissionRates,
  normalizeTaskPriority,
  type AuditEntry,
  type ChatChannel,
  type Client,
  type ClientDossier,
  type ClientSavedNote,
  type NotificationItem,
  type ResourceItem,
  type TaskItem,
  type TeamMember,
  type TeamMessage,
} from "@/lib/types";

export interface WorkspaceData {
  flavorId: string;
  members: TeamMember[];
  /** Null means that table failed to load, so the caller must keep local data. */
  clients: Client[] | null;
  tasks: TaskItem[] | null;
  resources: ResourceItem[] | null;
  messages: TeamMessage[] | null;
  chatChannels: ChatChannel[] | null;
  notifications: NotificationItem[] | null;
  auditLog: AuditEntry[] | null;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Demo seed ids (`c1`, `msg2`). Anything else was created in a browser. */
const SEED_ID_RE = /^(m|c|t|r|n|aud|s|ct|cmp|bc|ad|wc)\d+$|^msg\d+$|^tab_\d+$/;

const EMPTY_DOSSIER: ClientDossier = {
  contacts: [],
  locations: [],
  responseProtocol: "",
  brief: "",
  communicationStrategy: "",
  activePromos: "",
  marketingBudget: "",
  serviceFee: "",
  activeCampaigns: [],
  budgetChangelog: [],
  adsTracking: [],
  webChangelog: [],
  customTabs: [],
};

export function isUuid(value: string | null | undefined): value is string {
  return Boolean(value && UUID_RE.test(value));
}

export function createId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const rand = Math.floor(Math.random() * 16);
    const n = ch === "x" ? rand : (rand & 0x3) | 0x8;
    return n.toString(16);
  });
}

export function isSeedEntityId(id: string): boolean {
  return SEED_ID_RE.test(id);
}

export function isUserCreatedLocalId(id: string): boolean {
  return Boolean(id) && !isSeedEntityId(id);
}

/** Solo mensajes propios que el usuario intentó enviar y aún no están en el servidor. */
export function isOutboundTeamMessage(message: TeamMessage, userId: string): boolean {
  if (!message?.authorId || message.authorId !== userId) return false;
  if (message.sendState === "sending") return true;
  return message.sendState === "failed" && Boolean(message.pendingSync);
}

function clockFromIso(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function labelFromIso(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  if (date.toDateString() === now.toDateString()) return `Hoy ${hh}:${mm}`;
  const dd = String(date.getDate()).padStart(2, "0");
  const mo = String(date.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mo} ${hh}:${mm}`;
}

function clamp(n: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function asDossier(value: unknown): ClientDossier {
  const raw = (value && typeof value === "object" ? value : {}) as Partial<ClientDossier>;
  return {
    ...EMPTY_DOSSIER,
    ...raw,
    contacts: Array.isArray(raw.contacts) ? raw.contacts : [],
    locations: Array.isArray(raw.locations) ? raw.locations : [],
    activeCampaigns: Array.isArray(raw.activeCampaigns) ? raw.activeCampaigns : [],
    budgetChangelog: Array.isArray(raw.budgetChangelog) ? raw.budgetChangelog : [],
    adsTracking: Array.isArray(raw.adsTracking) ? raw.adsTracking : [],
    webChangelog: Array.isArray(raw.webChangelog) ? raw.webChangelog : [],
    customTabs: Array.isArray(raw.customTabs) ? raw.customTabs : [],
    services: Array.isArray(raw.services) ? raw.services : [],
    messageTemplates: Array.isArray(raw.messageTemplates) ? raw.messageTemplates : [],
    audiences: Array.isArray(raw.audiences) ? raw.audiences : [],
    trackingLinks: Array.isArray(raw.trackingLinks) ? raw.trackingLinks : [],
  };
}

function mapMember(row: Record<string, unknown>): TeamMember {
  const rawRates =
    row.commission_rates && typeof row.commission_rates === "object"
      ? (row.commission_rates as Record<string, unknown>)
      : null;
  return {
    id: String(row.id),
    name: String(row.display_name || "Usuario"),
    email: String(row.email || ""),
    role: String(row.role || "Colaborador"),
    appRole: row.app_role === "admin" ? "admin" : "member",
    isAgent: Boolean(row.is_agent),
    commissionRates: normalizeCommissionRates(rawRates),
    icon: (String(row.profile_icon || "sparkles") as ProfileIconId) || "sparkles",
    color: String(row.profile_color || "#D9A7A8"),
    avatarUrl: row.avatar_url ? String(row.avatar_url) : undefined,
    status:
      row.status === "meeting" || row.status === "focus"
        ? row.status
        : "offline",
    lastSeenAt: row.last_seen_at ? String(row.last_seen_at) : undefined,
    anydeskId: row.anydesk_id ? String(row.anydesk_id) : undefined,
  };
}

function mapClient(row: Record<string, unknown>): Client {
  const memberIds = Array.isArray(row.member_ids)
    ? row.member_ids.map((id) => String(id))
    : [];
  return {
    id: String(row.id),
    name: String(row.name || "Cliente"),
    industry: String(row.industry || ""),
    industryCategory: (row.industry_category as Client["industryCategory"]) || "Otros",
    palette: (row.palette as Client["palette"]) || "rose",
    nextMilestone: String(row.next_milestone || ""),
    websiteUrl: row.website_url ? String(row.website_url) : undefined,
    memberIds,
    description: String(row.description || ""),
    dossier: asDossier(row.dossier),
    archivedAt: row.archived_at ? String(row.archived_at) : null,
  };
}

function mapTask(row: Record<string, unknown>): TaskItem {
  const assigneeIds = Array.isArray(row.assignee_ids)
    ? row.assignee_ids.map((id) => String(id))
    : row.assigned_to
      ? [String(row.assigned_to)]
      : [];
  return {
    id: String(row.id),
    clientId: String(row.client_id || ""),
    itemType: row.item_type === "task" ? "task" : "publication",
    title: String(row.title || ""),
    description: String(row.description || ""),
    status: (row.status as TaskItem["status"]) || "a_planificar",
    priority: normalizeTaskPriority(row.priority),
    category: String(row.service_type || ""),
    contentType: (row.content_type as TaskItem["contentType"]) || "Diseño",
    platforms: Array.isArray(row.platforms)
      ? (row.platforms as TaskItem["platforms"])
      : [],
    platformStatuses:
      row.platform_statuses && typeof row.platform_statuses === "object"
        ? (row.platform_statuses as TaskItem["platformStatuses"])
        : {},
    pubCount: Number(row.pub_count) || 0,
    disCount: Number(row.dis_count) || 0,
    vidCount: Number(row.vid_count) || 0,
    progress: clamp(Number(row.progress) || 0, 0, 100, 0),
    notes: String(row.notes || ""),
    internalNotes: String(row.internal_notes || ""),
    planYear: Number(row.plan_year) || new Date().getFullYear(),
    planMonth: clamp(Number(row.plan_month), 0, 11, 0),
    planDay: clamp(Number(row.plan_day), 1, 31, 1),
    dayIndex: clamp(Number(row.day_index), 0, 6, 0),
    durationDays: clamp(Number(row.duration_days), 1, 7, 1),
    startTime: String(row.start_time || "10:00"),
    endTime: String(row.end_time || "11:30"),
    dueDate: row.due_date ? String(row.due_date).slice(0, 10) : "",
    assigneeIds,
    assignedBy:
      row.assigned_by && typeof row.assigned_by === "object"
        ? Object.fromEntries(
            Object.entries(row.assigned_by as Record<string, unknown>).map(([k, v]) => [
              String(k),
              String(v),
            ])
          )
        : {},
    createdBy: String(row.created_by || ""),
    subtasks: Array.isArray(row.subtasks) ? (row.subtasks as TaskItem["subtasks"]) : [],
    tags: Array.isArray(row.tags) ? row.tags.map((tag) => String(tag)) : [],
    createdAt: row.created_at ? String(row.created_at) : undefined,
    localPaths: Array.isArray(row.local_paths)
      ? row.local_paths.map((path) => String(path))
      : [],
    hasMeeting: Boolean(row.has_meeting),
  };
}

function mapResource(row: Record<string, unknown>): ResourceItem {
  return {
    id: String(row.id),
    clientId: row.client_id ? String(row.client_id) : undefined,
    taskId: row.task_id ? String(row.task_id) : undefined,
    title: String(row.title || ""),
    description: String(row.description || ""),
    kind: (row.kind as ResourceItem["kind"]) || "doc",
    url: String(row.url || ""),
    entryType: row.entry_type === "sop" ? "sop" : "link",
    content: String(row.content || ""),
    categories: Array.isArray(row.categories) ? row.categories.map(String) : [],
    pinned: Boolean(row.pinned),
    updatedAt: labelFromIso(String(row.updated_at || row.created_at || "")) || "Reciente",
  };
}

function mapChatChannel(row: Record<string, unknown>): ChatChannel {
  const participants = [row.participant_low, row.participant_high]
    .filter((id) => typeof id === "string" && id.length > 0)
    .map((id) => String(id));
  const rawMembers = Array.isArray(row.member_ids)
    ? row.member_ids.filter((id): id is string => typeof id === "string" && id.length > 0)
    : null;
  return {
    id: String(row.id),
    kind: row.kind === "dm" ? "dm" : "client",
    name: String(row.name || ""),
    clientId: row.client_id ? String(row.client_id) : undefined,
    participantIds: participants,
    memberIds: rawMembers && rawMembers.length > 0 ? rawMembers : null,
    archivedAt: row.archived_at ? String(row.archived_at) : null,
    archivedWithClient: Boolean(row.archived_with_client),
    deletedAt: row.deleted_at ? String(row.deleted_at) : null,
    createdBy: row.created_by ? String(row.created_by) : undefined,
  };
}

function mapMessage(row: Record<string, unknown>): TeamMessage {
  return {
    id: String(row.id),
    channelId: String(row.channel_id || "general"),
    authorId: String(row.author_id || ""),
    content: String(row.content || ""),
    timestamp: clockFromIso(String(row.created_at || "")),
    createdAt: row.created_at ? String(row.created_at) : undefined,
    linkedTaskId: row.linked_task_id ? String(row.linked_task_id) : undefined,
    replyToId: row.reply_to_id ? String(row.reply_to_id) : undefined,
    isMeetingInvite: Boolean(row.is_meeting_invite),
    pendingSync: false,
  };
}

function mapNotification(row: Record<string, unknown>): NotificationItem {
  return {
    id: String(row.id),
    recipientId: String(row.recipient_id || ""),
    actorId: String(row.actor_id || ""),
    kind: (row.kind as NotificationItem["kind"]) || "team_message",
    title: String(row.title || ""),
    body: String(row.body || ""),
    href: String(row.link_href || "/"),
    createdAt: labelFromIso(String(row.created_at || "")) || "Reciente",
    read: Boolean(row.read_at),
  };
}

function mapAudit(row: Record<string, unknown>): AuditEntry {
  return {
    id: String(row.id),
    section: (row.section as AuditEntry["section"]) || "general",
    actorName: String(row.actor_name || "Equipo"),
    action: String(row.action || ""),
    target: String(row.target || ""),
    detail: String(row.detail || ""),
    timestamp: labelFromIso(String(row.created_at || "")) || "",
  };
}

function clientPayload(flavorId: string, client: Client) {
  return {
    id: client.id,
    flavor_id: flavorId,
    name: client.name,
    industry: client.industry,
    industry_category: client.industryCategory,
    palette: client.palette,
    next_milestone: client.nextMilestone,
    website_url: client.websiteUrl ?? "",
    member_ids: client.memberIds.filter((id) => isUuid(id)),
    description: client.description,
    dossier: client.dossier,
  };
}

function taskPayload(flavorId: string, task: TaskItem, actorId?: string) {
  const assignees = task.assigneeIds.filter((id) => isUuid(id));
  return {
    id: task.id,
    flavor_id: flavorId,
    client_id: isUuid(task.clientId) ? task.clientId : null,
    item_type: task.itemType === "task" ? "task" : "publication",
    title: task.title,
    description: task.description,
    status: task.status,
    priority: normalizeTaskPriority(task.priority),
    service_type: task.category || "Redes",
    day_index: clamp(task.dayIndex, 0, 6, 0),
    duration_days: clamp(task.durationDays, 1, 7, 1),
    start_time: task.startTime || "10:00",
    end_time: task.endTime || "11:30",
    due_date: task.dueDate || null,
    assigned_to: assignees[0] ?? null,
    assignee_ids: assignees,
    assigned_by: task.assignedBy ?? {},
    created_by: isUuid(task.createdBy) ? task.createdBy : null,
    updated_by: actorId && isUuid(actorId) ? actorId : null,
    subtasks: task.subtasks,
    tags: task.tags,
    has_meeting: Boolean(task.hasMeeting),
    content_type: task.contentType || "Diseño",
    platforms: task.platforms,
    platform_statuses: task.platformStatuses ?? {},
    pub_count: Math.max(0, Math.round(Number(task.pubCount) || 0)),
    dis_count: Math.max(0, Math.round(Number(task.disCount) || 0)),
    vid_count: Math.max(0, Math.round(Number(task.vidCount) || 0)),
    progress: clamp(Number(task.progress) || 0, 0, 100, 0),
    notes: task.notes,
    internal_notes: task.internalNotes,
    plan_year: task.planYear,
    plan_month: clamp(task.planMonth, 0, 11, 0),
    plan_day: clamp(task.planDay, 1, 31, 1),
    local_paths: task.localPaths ?? [],
  };
}

function logError(action: string, error: { message?: string } | null) {
  if (error) console.error(`[workspace] ${action}: ${error.message ?? "error"}`);
}

export async function ensureOwnProfile(
  supabase: SupabaseClient,
  user: { id: string; email?: string | null; user_metadata?: Record<string, unknown> },
  flavorId: string
): Promise<boolean> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", user.id)
    .maybeSingle();
  if (error) {
    logError("leer perfil propio", error);
    return false;
  }
  const meta = user.user_metadata ?? {};
  if (!data) {
    const { error: insertError } = await supabase.from("profiles").insert({
      id: user.id,
      flavor_id: flavorId,
      display_name: String(meta.display_name || user.email?.split("@")[0] || "Usuario"),
      email: user.email || "",
      role: String(meta.role || "Colaborador"),
      profile_icon: String(meta.profile_icon || "sparkles"),
      profile_color: String(meta.profile_color || "#F6C8E4"),
      avatar_url: String(meta.avatar_url || ""),
      anydesk_id: String(meta.anydesk_id || ""),
    });
    logError("crear perfil", insertError);
    if (insertError) {
      const { data: existing } = await supabase.from("profiles").select("id").eq("id", user.id).maybeSingle();
      return Boolean(existing);
    }
    return true;
  }
  return true;
}

async function fetchAllFlavorTasks(
  supabase: SupabaseClient,
  activeFlavorId: string
) {
  const PAGE = 1000;
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; from < 10_000; from += PAGE) {
    const { data, error } = await supabase
      .from("tasks")
      .select("*")
      .eq("flavor_id", activeFlavorId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .range(from, from + PAGE - 1);
    if (error) return { data: null, error };
    if (!data || data.length === 0) break;
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  return { data: rows, error: null };
}

export async function loadWorkspace(
  supabase: SupabaseClient,
  activeFlavorId: string
): Promise<WorkspaceData | null> {
  const [profilesRes, clientsRes, tasksRes, resourcesRes, channelsRes, notificationsRes, auditRes] =
    await Promise.all([
      supabase.from("profiles").select("*").order("created_at", { ascending: true }),
      supabase
        .from("clients")
        .select("*")
        .eq("flavor_id", activeFlavorId)
        .is("deleted_at", null)
        .order("created_at", { ascending: true }),
      fetchAllFlavorTasks(supabase, activeFlavorId),
      supabase
        .from("resources")
        .select("*")
        .eq("flavor_id", activeFlavorId)
        .order("created_at", { ascending: false }),
      supabase
        .from("chat_channels")
        .select("id, flavor_id, kind, name, client_id, participant_low, participant_high, member_ids, archived_at, archived_with_client, deleted_at, created_by, created_at")
        .eq("flavor_id", activeFlavorId)
        .order("created_at", { ascending: true }),
      supabase
        .from("notifications")
        .select("*")
        .eq("flavor_id", activeFlavorId)
        .order("created_at", { ascending: false }),
      supabase
        .from("audit_log")
        .select("*")
        .eq("flavor_id", activeFlavorId)
        .order("created_at", { ascending: false })
        .limit(120),
    ]);

  if (profilesRes.error) {
    logError("cargar perfiles", profilesRes.error);
    return null;
  }

  for (const [name, result] of [
    ["clientes", clientsRes],
    ["tareas", tasksRes],
    ["recursos", resourcesRes],
    ["canales", channelsRes],
    ["avisos", notificationsRes],
    ["historial", auditRes],
  ] as const) {
    if (result.error) logError(`cargar ${name}`, result.error);
  }

  const members = (profilesRes.data ?? []).map((row) => mapMember(row));

  return {
    flavorId: activeFlavorId,
    members,
    clients: clientsRes.error ? null : (clientsRes.data ?? []).map((row) => mapClient(row)),
    tasks: tasksRes.error ? null : (tasksRes.data ?? []).map((row) => mapTask(row)),
    resources: resourcesRes.error ? null : (resourcesRes.data ?? []).map((row) => mapResource(row)),
    messages: null,
    chatChannels: channelsRes.error
      ? null
      : (channelsRes.data ?? []).map((row) => mapChatChannel(row)),
    notifications: notificationsRes.error
      ? null
      : (notificationsRes.data ?? []).map((row) => mapNotification(row)),
    auditLog: auditRes.error ? null : (auditRes.data ?? []).map((row) => mapAudit(row)),
  };
}

export interface LocalWorkspaceSeed {
  clients: Client[];
  tasks: TaskItem[];
  resources: ResourceItem[];
  messages: TeamMessage[];
  notifications: NotificationItem[];
  auditLog: AuditEntry[];
}

/**
 * Uploads records that exist only in this browser (created before sharing
 * was wired up). Skips demo seed ids such as "c1" / "msg1". Client names
 * already on the server are reused so two browsers don't duplicate them.
 */
export async function reconcileLocalWorkspace(
  supabase: SupabaseClient,
  flavorId: string,
  userId: string,
  local: LocalWorkspaceSeed
): Promise<boolean> {
  const localClients = local.clients.filter((client) => isUserCreatedLocalId(client.id));
  const localTasks = local.tasks.filter((task) => isUserCreatedLocalId(task.id));
  const localResources = local.resources.filter((resource) => isUserCreatedLocalId(resource.id));
  const localMessages = local.messages.filter((message) => isOutboundTeamMessage(message, userId));
  const localNotifications = local.notifications.filter((item) => isUserCreatedLocalId(item.id));
  const localAudit = local.auditLog.filter((entry) => isUserCreatedLocalId(entry.id));

  if (
    localClients.length +
      localTasks.length +
      localResources.length +
      localMessages.length +
      localNotifications.length +
      localAudit.length ===
    0
  ) {
    return true;
  }

  const [serverClientsRes, serverTasksRes, serverMessagesRes, profilesRes, deletionsRes] = await Promise.all([
    supabase.from("clients").select("id, name").is("deleted_at", null),
    supabase.from("tasks").select("id, client_id, title, plan_day"),
    supabase.from("team_messages").select("id, channel_id, author_id, content"),
    supabase.from("profiles").select("id"),
    supabase.from("client_deletions").select("id, name"),
  ]);
  if (serverClientsRes.error || profilesRes.error) {
    logError("leer workspace para conciliar", serverClientsRes.error || profilesRes.error);
    return false;
  }

  const profileIds = new Set((profilesRes.data ?? []).map((row) => String(row.id)));
  const deletedIds = new Set((deletionsRes.data ?? []).map((row) => String(row.id)));
  const deletedNames = new Set(
    (deletionsRes.data ?? []).map((row) => String(row.name || "").trim().toLowerCase())
  );
  const idMap = new Map<string, string>();
  const serverClients = serverClientsRes.data ?? [];
  const byName = new Map(
    serverClients.map((row) => [String(row.name || "").trim().toLowerCase(), String(row.id)])
  );

  const clientsToInsert = [];
  for (const client of localClients) {
    const normalized = client.name.trim().toLowerCase();
    if (deletedIds.has(client.id) || deletedNames.has(normalized)) continue;
    const existing = byName.get(normalized);
    if (existing) {
      idMap.set(client.id, existing);
      continue;
    }
    const nextId = isUuid(client.id) ? client.id : createId();
    idMap.set(client.id, nextId);
    const memberIds = client.memberIds.filter((id) => profileIds.has(id));
    clientsToInsert.push(
      clientPayload(flavorId, {
        ...client,
        id: nextId,
        memberIds: memberIds.length > 0 ? memberIds : [userId],
      })
    );
    byName.set(client.name.trim().toLowerCase(), nextId);
  }

  if (clientsToInsert.length > 0) {
    const { error } = await supabase.from("clients").upsert(clientsToInsert, { onConflict: "id" });
    if (error) {
      logError("subir clientes locales", error);
      return false;
    }
  }

  const knownClients = new Set<string>([
    ...serverClients.map((row) => String(row.id)),
    ...clientsToInsert.map((row) => String(row.id)),
  ]);

  const taskKeys = new Set(
    (serverTasksRes.data ?? []).map(
      (row) => `${row.client_id}|${String(row.title || "").trim().toLowerCase()}|${row.plan_day}`
    )
  );
  const tasksToInsert = [];
  for (const task of localTasks) {
    const clientId = idMap.get(task.clientId) ?? (isUuid(task.clientId) ? task.clientId : "");
    if (!clientId || !knownClients.has(clientId)) continue;
    const key = `${clientId}|${task.title.trim().toLowerCase()}|${task.planDay}`;
    if (taskKeys.has(key)) continue;
    taskKeys.add(key);
    const nextId = isUuid(task.id) ? task.id : createId();
    idMap.set(task.id, nextId);
    const createdBy = profileIds.has(task.createdBy) ? task.createdBy : userId;
    tasksToInsert.push(
      taskPayload(flavorId, {
        ...task,
        id: nextId,
        clientId,
        createdBy,
        assigneeIds: task.assigneeIds.filter((id) => profileIds.has(id)),
      })
    );
  }
  let failed = false;
  if (tasksToInsert.length > 0) {
    const { error } = await supabase.from("tasks").upsert(tasksToInsert, { onConflict: "id" });
    if (error) {
      logError("subir tareas locales", error);
      failed = true;
    }
  }

  const knownTasks = new Set(tasksToInsert.map((row) => String(row.id)));
  const resourcesToInsert = [];
  for (const resource of localResources) {
    const clientId = resource.clientId
      ? idMap.get(resource.clientId) ?? (isUuid(resource.clientId) ? resource.clientId : null)
      : null;
    const taskId = resource.taskId
      ? idMap.get(resource.taskId) ?? (isUuid(resource.taskId) ? resource.taskId : null)
      : null;
    if (clientId && !knownClients.has(clientId)) continue;
    if (taskId && !knownTasks.has(taskId) && !isUuid(taskId)) continue;
    resourcesToInsert.push({
      id: isUuid(resource.id) ? resource.id : createId(),
      flavor_id: flavorId,
      client_id: clientId,
      task_id: taskId && (knownTasks.has(taskId) || isUuid(taskId)) ? taskId : null,
      title: resource.title,
      description: resource.description,
      kind: resource.kind,
      url: resource.url,
      created_by: userId,
      updated_at: new Date().toISOString(),
    });
  }
  if (resourcesToInsert.length > 0) {
    const { error } = await supabase
      .from("resources")
      .upsert(resourcesToInsert, { onConflict: "id" });
    if (error) {
      logError("subir recursos locales", error);
      failed = true;
    }
  }

  const serverMessageAuthors = new Map(
    (serverMessagesRes.data ?? []).map((row) => [String(row.id), String(row.author_id)])
  );
  const messageKeys = new Set(
    (serverMessagesRes.data ?? []).map(
      (row) => `${row.author_id}|${row.channel_id}|${String(row.content || "").trim()}`
    )
  );
  const messagesToInsert = [];
  for (const message of localMessages) {
    if (!isUuid(message.id)) continue;
    const existingAuthor = serverMessageAuthors.get(message.id);
    if (existingAuthor) {
      if (existingAuthor !== userId) continue;
      continue;
    }
    const channelId =
      message.channelId === "general"
        ? "general"
        : idMap.get(message.channelId) ?? message.channelId;
    const key = `${userId}|${channelId}|${message.content.trim()}`;
    if (messageKeys.has(key)) continue;
    messageKeys.add(key);
    const linked = message.linkedTaskId
      ? idMap.get(message.linkedTaskId) ?? message.linkedTaskId
      : null;
    messagesToInsert.push({
      id: isUuid(message.id) ? message.id : createId(),
      flavor_id: flavorId,
      channel_id: channelId,
      author_id: userId,
      content: message.content,
      linked_task_id: linked && isUuid(linked) ? linked : null,
      is_meeting_invite: Boolean(message.isMeetingInvite),
    });
  }
  if (messagesToInsert.length > 0) {
    const { error } = await supabase
      .from("team_messages")
      .upsert(messagesToInsert, { onConflict: "id" });
    if (error) {
      logError("subir mensajes locales", error);
      failed = true;
    }
  }

  const notificationsToInsert = localNotifications
    .filter((item) => profileIds.has(item.recipientId) && item.actorId === userId)
    .map((item) => ({
      id: isUuid(item.id) ? item.id : createId(),
      flavor_id: flavorId,
      recipient_id: item.recipientId,
      actor_id: userId,
      kind: item.kind,
      title: item.title,
      body: item.body,
      link_href: item.href || "/",
      read_at: item.read ? new Date().toISOString() : null,
    }));
  if (notificationsToInsert.length > 0) {
    const { error } = await supabase
      .from("notifications")
      .upsert(notificationsToInsert, { onConflict: "id" });
    if (error) {
      logError("subir avisos locales", error);
      failed = true;
    }
  }

  if (localAudit.length > 0) {
    const { error } = await supabase.from("audit_log").upsert(
      localAudit.slice(0, 80).map((entry) => ({
        id: isUuid(entry.id) ? entry.id : createId(),
        flavor_id: flavorId,
        actor_name: entry.actorName,
        section: entry.section,
        action: entry.action,
        target: entry.target,
        detail: entry.detail,
      })),
      { onConflict: "id", ignoreDuplicates: true }
    );
    logError("subir historial local", error);
  }

  return !failed;
}

export async function saveClient(
  supabase: SupabaseClient,
  flavorId: string,
  client: Client
): Promise<string | null> {
  if (!isUuid(client.id)) return "El cliente no tiene un id válido.";
  const { error } = await supabase
    .from("clients")
    .upsert(clientPayload(flavorId, client), { onConflict: "id" });
  if (error) {
    logError("guardar cliente", error);
    return error.message || "No se pudo guardar el cliente.";
  }
  return null;
}

export async function saveTask(
  supabase: SupabaseClient,
  flavorId: string,
  task: TaskItem,
  actorId?: string
): Promise<string | null> {
  if (!isUuid(task.id)) return "La tarea no tiene un id válido.";
  if (task.clientId && !isUuid(task.clientId)) {
    return "La tarea necesita un cliente guardado válido o ir sin cliente.";
  }
  const { error } = await supabase
    .from("tasks")
    .upsert(taskPayload(flavorId, task, actorId), { onConflict: "id" });
  if (error) {
    logError("guardar tarea", error);
    return error.message || "No se pudo guardar la tarea.";
  }
  return null;
}

export async function removeTask(supabase: SupabaseClient, taskId: string): Promise<string | null> {
  if (!isUuid(taskId)) return null;
  const { error } = await supabase.from("tasks").delete().eq("id", taskId);
  if (error) {
    logError("eliminar tarea", error);
    return error.message || "No se pudo eliminar la tarea.";
  }
  return null;
}

export async function saveResource(
  supabase: SupabaseClient,
  flavorId: string,
  resource: ResourceItem,
  userId: string
): Promise<string | null> {
  if (!isUuid(resource.id)) return "El recurso no tiene un id válido.";
  const { error } = await supabase.from("resources").upsert(
    {
      id: resource.id,
      flavor_id: flavorId,
      client_id: isUuid(resource.clientId) ? resource.clientId : null,
      task_id: isUuid(resource.taskId) ? resource.taskId : null,
      title: resource.title,
      description: resource.description,
      kind: resource.kind,
      url: resource.url || "",
      entry_type: resource.entryType === "sop" ? "sop" : "link",
      content: resource.content ?? "",
      categories: resource.categories ?? [],
      pinned: Boolean(resource.pinned),
      created_by: userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" }
  );
  if (error) {
    logError("guardar recurso", error);
    return error.message || "No se pudo guardar el recurso.";
  }
  return null;
}

export async function removeResource(
  supabase: SupabaseClient,
  resourceId: string
): Promise<string | null> {
  if (!isUuid(resourceId)) return null;
  const { error } = await supabase.from("resources").delete().eq("id", resourceId);
  if (error) {
    logError("eliminar recurso", error);
    return error.message || "No se pudo eliminar el recurso.";
  }
  return null;
}

export type SaveMessageResult = {
  error: string | null;
  /** No reintentar (RLS, permisos, etc.) */
  permanent?: boolean;
};

function isPermanentMessageError(error: { code?: string; message?: string }): boolean {
  if (error.code === "42501" || error.code === "23503" || error.code === "23505") return true;
  const msg = String(error.message || "").toLowerCase();
  return msg.includes("row-level security") || msg.includes("permission denied");
}

export async function saveMessage(
  supabase: SupabaseClient,
  flavorId: string,
  message: TeamMessage,
  userId: string
): Promise<SaveMessageResult> {
  if (message.authorId !== userId) {
    return { error: "No podés enviar un mensaje de otro autor.", permanent: true };
  }
  if (!isOutboundTeamMessage(message, userId) && message.sendState !== "sending") {
    return { error: "Mensaje ya sincronizado (solo lectura local).", permanent: true };
  }
  if (!isUuid(message.id)) {
    return { error: "El mensaje no tiene un id válido.", permanent: true };
  }
  const { error } = await supabase.from("team_messages").upsert(
    {
      id: message.id,
      flavor_id: flavorId,
      channel_id: message.channelId || "general",
      author_id: userId,
      content: message.content,
      linked_task_id: isUuid(message.linkedTaskId) ? message.linkedTaskId : null,
      reply_to_id: isUuid(message.replyToId) ? message.replyToId : null,
      is_meeting_invite: Boolean(message.isMeetingInvite),
    },
    { onConflict: "id" }
  );
  if (error) {
    logError("enviar mensaje", error);
    return {
      error: error.message || "No se pudo guardar el mensaje.",
      permanent: isPermanentMessageError(error),
    };
  }
  return { error: null };
}

const MESSAGE_COLUMNS =
  "id, channel_id, author_id, content, is_meeting_invite, created_at, linked_task_id, reply_to_id";

export async function fetchChannelPage(
  supabase: SupabaseClient,
  channelId: string,
  options?: { before?: string; after?: string; limit?: number }
): Promise<TeamMessage[]> {
  const limit = options?.limit ?? 50;
  let query = supabase
    .from("team_messages")
    .select(MESSAGE_COLUMNS)
    .eq("channel_id", channelId)
    .order("created_at", { ascending: Boolean(options?.after) })
    .limit(limit);
  if (options?.before) query = query.lt("created_at", options.before);
  if (options?.after) query = query.gt("created_at", options.after);
  const { data, error } = await query;
  if (error) {
    logError("cargar mensajes", error);
    return [];
  }
  const rows = (data ?? []).map((row) => mapMessage(row as Record<string, unknown>));
  return options?.after ? rows : rows.reverse();
}

export async function fetchClientNotes(
  supabase: SupabaseClient,
  clientId: string
): Promise<ClientSavedNote[]> {
  const { data, error } = await supabase
    .from("client_saved_messages")
    .select("id, client_id, source_channel_id, source_message_id, author_id, author_name, body, original_at, created_at, section_key, pinned")
    .eq("client_id", clientId)
    .order("pinned", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) {
    logError("cargar notas", error);
    return [];
  }
  return (data ?? []).map((row) => ({
    id: String(row.id),
    clientId: String(row.client_id),
    sourceChannelId: String(row.source_channel_id || ""),
    sourceMessageId: row.source_message_id ? String(row.source_message_id) : undefined,
    authorId: row.author_id ? String(row.author_id) : undefined,
    authorName: String(row.author_name || ""),
    body: String(row.body || ""),
    originalAt: String(row.original_at || ""),
    createdAt: String(row.created_at || ""),
    sectionKey: row.section_key ? String(row.section_key) : "general",
    pinned: Boolean(row.pinned),
  }));
}

export async function insertClientNote(
  supabase: SupabaseClient,
  flavorId: string,
  note: {
    clientId: string;
    sourceChannelId: string;
    sourceMessageId?: string;
    authorId?: string;
    authorName: string;
    body: string;
    originalAt: string;
    savedBy: string;
    sectionKey?: string;
    pinned?: boolean;
  }
): Promise<boolean> {
  if (!isUuid(note.clientId) || !isUuid(note.savedBy)) {
    logError("guardar nota", { message: "Cliente o usuario inválido para guardar la nota." });
    return false;
  }
  const { error } = await supabase.from("client_saved_messages").insert({
    flavor_id: flavorId,
    client_id: note.clientId,
    source_channel_id: note.sourceChannelId,
    source_message_id: note.sourceMessageId ?? null,
    author_id: isUuid(note.authorId) ? note.authorId : null,
    author_name: note.authorName,
    body: note.body,
    original_at: note.originalAt || new Date().toISOString(),
    saved_by: note.savedBy,
    section_key: note.sectionKey || "general",
    pinned: Boolean(note.pinned),
  });
  if (error) {
    logError("guardar nota", error);
    return false;
  }
  return true;
}

export async function deleteClientNote(
  supabase: SupabaseClient,
  noteId: string
): Promise<boolean> {
  const { error } = await supabase.from("client_saved_messages").delete().eq("id", noteId);
  if (error) {
    logError("borrar nota", error);
    return false;
  }
  return true;
}

export async function saveNotification(
  supabase: SupabaseClient,
  flavorId: string,
  item: NotificationItem,
  actorId: string
): Promise<void> {
  if (!isUuid(item.id) || !isUuid(item.recipientId)) return;
  const { error } = await supabase.from("notifications").insert({
    id: item.id,
    flavor_id: flavorId,
    recipient_id: item.recipientId,
    actor_id: actorId,
    kind: item.kind,
    title: item.title,
    body: item.body,
    link_href: item.href || "/",
  });
  logError("crear aviso", error);
}

export async function markNotificationReadRemote(
  supabase: SupabaseClient,
  id: string
): Promise<void> {
  if (!isUuid(id)) return;
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id);
  logError("marcar aviso", error);
}

export async function markAllNotificationsReadRemote(
  supabase: SupabaseClient,
  userId: string
): Promise<void> {
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("recipient_id", userId)
    .is("read_at", null);
  logError("marcar avisos", error);
}

export async function saveAudit(
  supabase: SupabaseClient,
  flavorId: string,
  entry: AuditEntry
): Promise<void> {
  if (!isUuid(entry.id)) return;
  const { error } = await supabase.from("audit_log").upsert(
    {
      id: entry.id,
      flavor_id: flavorId,
      actor_name: entry.actorName,
      section: entry.section,
      action: entry.action,
      target: entry.target,
      detail: entry.detail,
    },
    { onConflict: "id", ignoreDuplicates: true }
  );
  logError("guardar historial", error);
}

export async function saveOwnProfile(
  supabase: SupabaseClient,
  userId: string,
  patch: Record<string, string>
): Promise<void> {
  const { error } = await supabase.from("profiles").update(patch).eq("id", userId);
  logError("actualizar perfil", error);
}

type ChangeEvent = "INSERT" | "UPDATE" | "DELETE";

export async function openDirectMessage(
  supabase: SupabaseClient,
  otherId: string,
  flavorId?: string
): Promise<ChatChannel | null> {
  const { data, error } = await supabase.rpc("open_direct_message", {
    other_id: otherId,
    p_flavor_id: flavorId ?? null,
  });
  if (error) {
    logError("abrir mensaje directo", error);
    return null;
  }
  return data ? mapChatChannel(data as Record<string, unknown>) : null;
}

export async function createClientChat(
  supabase: SupabaseClient,
  input: { clientId?: string; name?: string; memberIds?: string[] | null; flavorId?: string }
): Promise<ChatChannel | null> {
  const cleanMembers =
    input.memberIds && input.memberIds.length > 0 ? input.memberIds : null;
  const { data, error } = await supabase.rpc("create_client_chat", {
    p_client_id: input.clientId ?? null,
    p_name: input.name ?? null,
    p_member_ids: cleanMembers,
    p_flavor_id: input.flavorId ?? null,
  });
  if (error) {
    logError("crear chat de cliente", error);
    return null;
  }
  return data ? mapChatChannel(data as Record<string, unknown>) : null;
}

export async function updateClientChatMembers(
  supabase: SupabaseClient,
  channelId: string,
  memberIds: string[] | null,
  flavorId?: string
): Promise<ChatChannel | null> {
  const cleanMembers = memberIds && memberIds.length > 0 ? memberIds : null;
  const { data, error } = await supabase.rpc("update_client_chat_members", {
    p_channel_id: channelId,
    p_member_ids: cleanMembers,
    p_flavor_id: flavorId ?? null,
  });
  if (error) {
    logError("actualizar participantes del chat", error);
    return null;
  }
  return data ? mapChatChannel(data as Record<string, unknown>) : null;
}

export async function setChatArchived(
  supabase: SupabaseClient,
  channelId: string,
  archived: boolean
): Promise<ChatChannel | null> {
  const { data, error } = await supabase.rpc("set_chat_archived", {
    p_channel_id: channelId,
    p_archived: archived,
  });
  if (error) {
    logError("archivar chat", error);
    return null;
  }
  return data ? mapChatChannel(data as Record<string, unknown>) : null;
}

export async function deleteClientChat(
  supabase: SupabaseClient,
  channelId: string
): Promise<boolean> {
  const { error } = await supabase.rpc("delete_client_chat", { p_channel_id: channelId });
  if (error) {
    logError("eliminar chat", error);
    return false;
  }
  return true;
}

export interface WorkspaceHandlers {
  onMember: (event: ChangeEvent, member: TeamMember | null, id: string) => void;
  onClient: (event: ChangeEvent, client: Client | null, id: string) => void;
  onTask: (event: ChangeEvent, task: TaskItem | null, id: string) => void;
  onResource: (event: ChangeEvent, resource: ResourceItem | null, id: string) => void;
  onMessage: (event: ChangeEvent, message: TeamMessage | null, id: string) => void;
  onChatChannel: (event: ChangeEvent, channel: ChatChannel | null, id: string) => void;
  onNotification: (event: ChangeEvent, item: NotificationItem | null, id: string) => void;
  onAudit: (event: ChangeEvent, entry: AuditEntry | null, id: string) => void;
}

export function subscribeWorkspace(
  supabase: SupabaseClient,
  flavorId: string,
  handlers: WorkspaceHandlers
): () => void {
  const channels: RealtimeChannel[] = [];

  const listen = <T>(
    table: string,
    map: (row: Record<string, unknown>) => T,
    emit: (event: ChangeEvent, row: T | null, id: string) => void
  ) => {
    // One binding per channel. Several postgres_changes bindings on one
    // channel are dropped if the server echoes them in a different order.
    const topic = `db:${flavorId}:${table}`;
    for (const existing of supabase.getChannels()) {
      if (existing.topic === `realtime:${topic}`) supabase.removeChannel(existing);
    }
    const channel = supabase.channel(topic);
    channel.on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table,
        filter: `flavor_id=eq.${flavorId}`,
      },
      (payload) => {
        const event = payload.eventType as ChangeEvent;
        const source = (event === "DELETE" ? payload.old : payload.new) as Record<string, unknown>;
        const id = String(source?.id || "");
        if (!id) return;
        if (event === "DELETE") {
          emit(event, null, id);
          return;
        }
        emit(event, map(source), id);
      }
    );
    channel.subscribe((status, err) => {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        console.warn(`[workspace] ${table} ${status}`, err?.message ?? "");
      }
    });
    channels.push(channel);
  };

  listen("profiles", mapMember, handlers.onMember);
  listen("clients", mapClient, handlers.onClient);
  listen("tasks", mapTask, handlers.onTask);
  listen("resources", mapResource, handlers.onResource);
  listen("chat_channels", mapChatChannel, handlers.onChatChannel);
  listen("notifications", mapNotification, handlers.onNotification);
  listen("audit_log", mapAudit, handlers.onAudit);

  return () => {
    for (const channel of channels) supabase.removeChannel(channel);
  };
}

export function subscribeOpenMessages(
  supabase: SupabaseClient,
  flavorId: string,
  channelId: string,
  onChange: (event: ChangeEvent, message: TeamMessage | null, id: string) => void,
  onStatus: (status: string) => void
): () => void {
  const topic = `db:${flavorId}:open-messages`;
  for (const existing of supabase.getChannels()) {
    if (existing.topic === `realtime:${topic}`) supabase.removeChannel(existing);
  }
  const channel = supabase.channel(topic);
  channel.on(
    "postgres_changes",
    {
      event: "*",
      schema: "public",
      table: "team_messages",
      filter: `channel_id=eq.${channelId}`,
    },
    (payload) => {
      const event = payload.eventType as ChangeEvent;
      const source = (event === "DELETE" ? payload.old : payload.new) as Record<string, unknown>;
      const id = String(source?.id || "");
      if (!id) return;
      if (event === "DELETE") {
        onChange(event, null, id);
        return;
      }
      onChange(event, mapMessage(source), id);
    }
  );
  channel.subscribe((status, err) => {
    if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
      console.warn(`[workspace] mensajes ${status}`, err?.message ?? "");
    }
    onStatus(status);
  });
  return () => {
    supabase.removeChannel(channel);
  };
}
