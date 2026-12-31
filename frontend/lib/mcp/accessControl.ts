import type { getSupabaseAdminClient } from "@/lib/supabase/admin";
import type { McpAuthContext } from "./agentKeys";

type AdminDb = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

export interface McpClientAccessMap {
  isAdmin: boolean;
  flavorId: string;
  userId: string;
  /** Todos los clientes no eliminados del flavor donde el usuario tiene acceso completo (`all`). */
  fullClientIds: Set<string>;
  /** Scopes parciales por client_id (`client_assignments.scopes`). */
  scopesByClientId: Map<string, Set<string>>;
  /** Unión de clientes visibles (completos + parciales; o todos si `isAdmin`). */
  visibleClientIds: Set<string>;
}

export interface TaskLikeForAccess {
  id?: string;
  client_id?: string | null;
  flavor_id?: string | null;
  created_by?: string | null;
  assigned_to?: string | null;
  assignee_ids?: string[] | null;
  service_type?: string | null;
  content_type?: string | null;
  item_type?: string | null;
  platforms?: string[] | null;
  platform_statuses?: Record<string, unknown> | null;
  dis_count?: number | null;
  vid_count?: number | null;
  pub_count?: number | null;
}

/**
 * Replica `client_access.service_codes` de Postgres (`20261215170000_client_access.sql`).
 */
export function serviceCodesForLabel(label: string | null | undefined): string[] {
  const value = (label ?? "").trim();
  switch (value) {
    case "Instagram":
    case "IG":
    case "IH":
      return ["IG"];
    case "Facebook":
    case "FB":
      return ["FB"];
    case "LinkedIn":
    case "LI":
      return ["LI"];
    case "TikTok":
    case "TT":
      return ["TT"];
    case "YouTube":
    case "YT":
      return ["YT"];
    case "X / Twitter":
    case "X / Threads":
    case "X":
      return ["X"];
    case "Brevo":
    case "Mailing / Email Marketing":
    case "Mailing":
    case "Email Marketing":
    case "Mail":
    case "Email":
    case "EM":
      return ["EM"];
    case "Web":
    case "Mantenimiento Web":
    case "Desarrollo Web":
    case "Landing Pages":
    case "E-Commerce & Mantenimiento":
    case "Tiendanube":
    case "Shopify":
    case "WordPress":
    case "Desarrollo":
      return ["web"];
    case "Branding & Diseño":
    case "Diseño de Flyers":
    case "Diseño de Marca":
    case "Diseño Gráfico":
    case "Diseño":
    case "Flyer":
    case "Carrusel":
      return ["dis"];
    case "Producción Audiovisual":
    case "Videos & Reels":
    case "Video":
      return ["vid"];
    case "Publicación en Redes":
    case "Publicación":
      return ["pub"];
    case "Meta Business":
    case "Meta Ads (IG / FB)":
      return ["ads", "IG", "FB"];
    case "YouTube + Google Ads":
      return ["ads", "YT"];
    case "Meta & Google Ads":
    case "Google Ads":
      return ["ads"];
    case "SEO & Analytics":
      return ["seo"];
    case "Marketing Digital":
      return ["marketing"];
    case "Otro servicio":
    case "Otro":
      return ["other"];
    default:
      return [];
  }
}

const PLATFORM_CODES = new Set(["IG", "IH", "FB", "TT", "LI", "YT", "EM", "X"]);

/**
 * Replica `client_access.task_codes(t public.tasks)`.
 */
export function taskCodesForRow(task: TaskLikeForAccess): string[] {
  const codes = new Set<string>();
  for (const c of serviceCodesForLabel(task.service_type)) codes.add(c);
  for (const c of serviceCodesForLabel(task.content_type)) codes.add(c);
  if ((Number(task.dis_count) || 0) > 0) codes.add("dis");
  if ((Number(task.vid_count) || 0) > 0) codes.add("vid");
  if ((Number(task.pub_count) || 0) > 0 || task.item_type === "publication") codes.add("pub");

  const platforms = Array.isArray(task.platforms) ? task.platforms : [];
  for (const p of platforms) {
    if (PLATFORM_CODES.has(p)) codes.add(p === "IH" ? "IG" : p);
  }
  if (task.platform_statuses && typeof task.platform_statuses === "object") {
    for (const key of Object.keys(task.platform_statuses)) {
      if (PLATFORM_CODES.has(key)) codes.add(key === "IH" ? "IG" : key);
    }
  }
  return [...codes];
}

/**
 * Carga en memoria los permisos de acceso por cliente del dueño del token MCP
 * dentro de su `flavor_id`. Los admins del flavor tienen acceso completo a todo.
 */
export async function loadMcpClientAccess(
  db: AdminDb,
  ctx: McpAuthContext,
): Promise<McpClientAccessMap> {
  const fullClientIds = new Set<string>();
  const scopesByClientId = new Map<string, Set<string>>();
  const visibleClientIds = new Set<string>();

  const { data: clients, error: clientsErr } = await db
    .from("clients")
    .select("id, member_ids")
    .eq("flavor_id", ctx.flavorId)
    .is("deleted_at", null);

  if (clientsErr) throw new Error(clientsErr.message);

  for (const c of clients ?? []) {
    const cid = String(c.id);
    if (ctx.isFlavorAdmin) {
      fullClientIds.add(cid);
      visibleClientIds.add(cid);
      continue;
    }
    const members = Array.isArray(c.member_ids) ? c.member_ids.map(String) : [];
    if (members.includes(ctx.userId)) {
      fullClientIds.add(cid);
      visibleClientIds.add(cid);
    }
  }

  if (!ctx.isFlavorAdmin && (clients ?? []).length > 0) {
    const { data: assignments, error: assignErr } = await db
      .from("client_assignments")
      .select("client_id, scopes")
      .eq("user_id", ctx.userId)
      .in(
        "client_id",
        (clients ?? []).map((c) => String(c.id)),
      );

    if (assignErr) throw new Error(assignErr.message);

    for (const a of assignments ?? []) {
      const cid = String(a.client_id);
      if (fullClientIds.has(cid)) continue;
      const scopes = Array.isArray(a.scopes)
        ? a.scopes.filter((s): s is string => typeof s === "string" && s.length > 0)
        : [];
      if (scopes.length === 0) continue;
      if (scopes.includes("all")) {
        fullClientIds.add(cid);
        visibleClientIds.add(cid);
      } else {
        scopesByClientId.set(cid, new Set(scopes));
        visibleClientIds.add(cid);
      }
    }
  }

  return {
    isAdmin: ctx.isFlavorAdmin,
    flavorId: ctx.flavorId,
    userId: ctx.userId,
    fullClientIds,
    scopesByClientId,
    visibleClientIds,
  };
}

export function isClientVisible(access: McpClientAccessMap, clientId: string): boolean {
  if (access.isAdmin) return true;
  return access.visibleClientIds.has(clientId);
}

/**
 * Replica `client_access.task_allowed(t public.tasks, uid uuid)`.
 */
export function isTaskAllowed(
  access: McpClientAccessMap,
  task: TaskLikeForAccess,
): boolean {
  if (task.flavor_id && task.flavor_id !== access.flavorId) return false;
  if (access.isAdmin) return true;

  const clientId = task.client_id ? String(task.client_id) : null;
  if (!clientId) {
    const assignees = Array.isArray(task.assignee_ids) ? task.assignee_ids.map(String) : [];
    const unassigned = !task.assigned_to && assignees.length === 0;
    return (
      unassigned ||
      task.created_by === access.userId ||
      task.assigned_to === access.userId ||
      assignees.includes(access.userId)
    );
  }

  if (access.fullClientIds.has(clientId)) return true;
  const scoped = access.scopesByClientId.get(clientId);
  if (!scoped || scoped.size === 0) return false;
  if (scoped.has("all")) return true;

  const codes = taskCodesForRow(task);
  return codes.some((code) => scoped.has(code));
}

export function isResourceAllowed(
  access: McpClientAccessMap,
  resource: { client_id?: string | null; task_id?: string | null },
  accessibleTaskIds?: Set<string>,
): boolean {
  if (access.isAdmin) return true;
  if (resource.client_id && !isClientVisible(access, String(resource.client_id))) {
    return false;
  }
  if (resource.task_id && accessibleTaskIds && !accessibleTaskIds.has(String(resource.task_id))) {
    return false;
  }
  return true;
}

/**
 * Evalúa si el dueño del token puede leer un canal de `chat_channels`,
 * respetando `kind = 'dm'`, `chat_channels.member_ids` y acceso al cliente.
 */
export function isChannelAllowed(
  access: McpClientAccessMap,
  channel: {
    kind?: string | null;
    client_id?: string | null;
    participant_low?: string | null;
    participant_high?: string | null;
    member_ids?: string[] | null;
  },
): boolean {
  if (channel.kind === "dm") {
    return (
      channel.participant_low === access.userId ||
      channel.participant_high === access.userId
    );
  }
  if (channel.client_id && !isClientVisible(access, String(channel.client_id))) {
    return false;
  }
  if (Array.isArray(channel.member_ids)) {
    return channel.member_ids.map(String).includes(access.userId);
  }
  return true;
}

export async function ensureAccessibleClient(
  db: AdminDb,
  ctx: McpAuthContext,
  clientId: string,
  access?: McpClientAccessMap,
) {
  const { data, error } = await db
    .from("clients")
    .select(
      "id, name, industry, palette, website_url, next_milestone, description, dossier, member_ids, flavor_id, archived_at, deleted_at, updated_at",
    )
    .eq("id", clientId)
    .eq("flavor_id", ctx.flavorId)
    .is("deleted_at", null)
    .maybeSingle();

  if (error || !data) {
    throw new Error("Cliente no encontrado en esta agencia (flavor).");
  }

  const map = access ?? (await loadMcpClientAccess(db, ctx));
  if (!isClientVisible(map, clientId)) {
    throw new Error("No tenés permiso para acceder a este cliente.");
  }

  return data;
}
