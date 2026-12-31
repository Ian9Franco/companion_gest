import { readInstagramOrganicCache } from "@/lib/apify/instagramOrganicCache";
import { syncClientInstagramOrganic } from "@/lib/apify/syncClientInstagramOrganic";
import {
  createCompetitorProviderManager,
  syncCompetitorPosts,
} from "@/lib/instagram-providers";
import { normalizeInstagramFeedMode } from "@/lib/instagram/feedMode";
import type { getSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  isChannelAllowed,
  isClientVisible,
  isTaskAllowed,
  loadMcpClientAccess,
} from "./accessControl";
import type { McpAuthContext } from "./agentKeys";
import type { FlavorClientRecord } from "./intelligenceHandlers";

type AdminDb = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

const SOCIAL_SYNC_COOLDOWN_MS = 10 * 60 * 1000;

function asInt(value: unknown, fallback: number, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function cleanHandle(raw: string): string {
  const trimmed = raw.trim().replace(/^@/, "");
  const m = trimmed.match(/instagram\.com\/([^/?#]+)/i);
  return (m?.[1] ?? trimmed).trim().replace(/^@/, "").toLowerCase();
}

function extractClientInstagramHandle(dossier: unknown): string {
  if (!dossier || typeof dossier !== "object") return "";
  const d = dossier as Record<string, unknown>;
  const raw =
    typeof d.instagramHandle === "string"
      ? d.instagramHandle
      : typeof d.instagram === "string"
        ? d.instagram
        : "";
  return cleanHandle(raw);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export type OrderLineItem = {
  name?: string;
  product_name?: string;
  title?: string;
  quantity?: number;
  price?: number | string;
};

/** Agrega los productos más vendidos a partir del `line_items` de órdenes pagadas. */
export function aggregateTopProducts(
  orders: Array<{ line_items: unknown }>,
  limit = 15,
) {
  const map = new Map<string, { name: string; units: number; revenue: number; ordersCount: number }>();

  for (const order of orders) {
    const items = Array.isArray(order.line_items) ? (order.line_items as OrderLineItem[]) : [];
    const seenInOrder = new Set<string>();
    for (const item of items) {
      const name = String(item.name ?? item.product_name ?? item.title ?? "").trim();
      if (!name) continue;
      const qtyRaw = Number(item.quantity ?? 1);
      const qty = Number.isFinite(qtyRaw) && qtyRaw > 0 ? qtyRaw : 1;
      const priceRaw = Number(item.price ?? 0);
      const revenue = Number.isFinite(priceRaw) && priceRaw > 0 ? priceRaw * qty : 0;
      const key = name.toLowerCase();

      const curr = map.get(key) ?? { name, units: 0, revenue: 0, ordersCount: 0 };
      curr.units += qty;
      curr.revenue += revenue;
      if (!seenInOrder.has(key)) {
        curr.ordersCount += 1;
        seenInOrder.add(key);
      }
      map.set(key, curr);
    }
  }

  return [...map.values()]
    .sort((a, b) => b.units - a.units || b.revenue - a.revenue)
    .slice(0, limit)
    .map((p) => ({ ...p, revenue: round2(p.revenue) }));
}

export async function handleGetClientStoreOrders(
  db: AdminDb,
  client: FlavorClientRecord,
  args: Record<string, unknown>,
) {
  const limit = asInt(args.limit, 50, 1, 100);

  const [storeLinkRes, ordersRes] = await Promise.all([
    db
      .from("client_store_links")
      .select("source, store_id, store_name, last_synced_at, last_error")
      .eq("client_id", client.id)
      .eq("flavor_id", client.flavor_id)
      .maybeSingle(),
    db
      .from("client_tiendanube_orders")
      .select(
        "order_number, payment_status, created_at_art, ordered_at, subtotal, shipping, total, currency, line_items",
      )
      .eq("client_id", client.id)
      .eq("flavor_id", client.flavor_id)
      .order("ordered_at", { ascending: false })
      .limit(limit),
  ]);

  if (ordersRes.error) throw new Error(ordersRes.error.message);
  const rows = ordersRes.data ?? [];

  if (!storeLinkRes.data && rows.length === 0) {
    return {
      client: { id: client.id, name: client.name },
      storeConnected: false,
      message:
        "Este cliente no tiene Tiendanube conectada en Companion. Podés usar `estimate_client_ecommerce_ticket` para relevar precios públicos.",
      orders: [],
      topProducts: [],
    };
  }

  const totalRevenue = rows.reduce((s, r) => s + Number(r.subtotal ?? r.total ?? 0), 0);
  const totalGross = rows.reduce((s, r) => s + Number(r.total ?? 0), 0);
  const totalShipping = rows.reduce((s, r) => s + Number(r.shipping ?? 0), 0);
  const currency = rows[0]?.currency ? String(rows[0].currency) : "ARS";
  const topProducts = aggregateTopProducts(rows, 15);

  return {
    client: { id: client.id, name: client.name },
    storeConnected: Boolean(storeLinkRes.data),
    store: storeLinkRes.data
      ? {
          source: storeLinkRes.data.source,
          storeName: storeLinkRes.data.store_name,
          lastSyncedAt: storeLinkRes.data.last_synced_at,
          lastError: storeLinkRes.data.last_error,
        }
      : null,
    summary: {
      orderCount: rows.length,
      currency,
      totalSubtotal: round2(totalRevenue),
      totalGross: round2(totalGross),
      totalShipping: round2(totalShipping),
      avgOrderValue: rows.length > 0 ? round2(totalRevenue / rows.length) : null,
      newestOrderAt: rows[0]?.ordered_at ?? null,
      oldestOrderAt: rows[rows.length - 1]?.ordered_at ?? null,
    },
    topProducts,
    orders: rows.map((r) => ({
      orderNumber: r.order_number,
      paymentStatus: r.payment_status,
      orderedAt: r.ordered_at,
      createdAtArt: r.created_at_art,
      subtotal: Number(r.subtotal ?? 0),
      shipping: Number(r.shipping ?? 0),
      total: Number(r.total ?? 0),
      currency: r.currency,
      items: Array.isArray(r.line_items) ? r.line_items : [],
    })),
  };
}

export async function handleRefreshClientInstagramOrganic(
  db: AdminDb,
  client: FlavorClientRecord,
  args: Record<string, unknown>,
) {
  const overrideHandle =
    typeof args.username === "string" ? cleanHandle(args.username) : "";
  const username = overrideHandle || extractClientInstagramHandle(client.dossier);
  if (!username) {
    return {
      ok: false,
      client: { id: client.id, name: client.name },
      message:
        "El cliente no tiene un @ de Instagram cargado en su ficha. Pasá `username` o actualizalo primero.",
    };
  }

  const force = Boolean(args.force);
  const existing = await readInstagramOrganicCache(db, client.id);
  if (!force && existing?.last_synced_at) {
    const elapsed = Date.now() - Date.parse(existing.last_synced_at);
    if (Number.isFinite(elapsed) && elapsed < SOCIAL_SYNC_COOLDOWN_MS) {
      const waitMin = Math.ceil((SOCIAL_SYNC_COOLDOWN_MS - elapsed) / 60_000);
      return {
        ok: true,
        skippedCooldown: true,
        retryAfterMinutes: waitMin,
        message: `Feed sincronizado hace poco. Esperá ${waitMin} min o usá \`force: true\` si necesitás refrescar ahora.`,
        fetchedAt: existing.last_synced_at,
        postsCount: existing.posts.length,
        storiesCount: existing.stories.length,
      };
    }
  }

  const mode = normalizeInstagramFeedMode(
    typeof args.mode === "string" ? args.mode : "feed",
  );
  const postsLimit = asInt(args.limit, 6, 1, 12);
  const includeStories = args.includeStories !== false;

  const res = await syncClientInstagramOrganic(db, {
    clientId: client.id,
    flavorId: client.flavor_id,
    username,
    profileUrl: `https://www.instagram.com/${username}/`,
    postsLimit,
    mode,
    includeStories,
    source: "manual",
    force,
  });

  return {
    ok: res.ok,
    skippedCooldown: false,
    username,
    fetchedAt: res.fetchedAt ?? null,
    syncStatus: res.syncStatus,
    postsCount: res.posts.length,
    storiesCount: res.stories.length,
    lastError: res.lastError ?? null,
    hints: res.hints,
  };
}

export async function handleRefreshClientCompetitor(
  db: AdminDb,
  client: FlavorClientRecord,
  args: Record<string, unknown>,
) {
  const manager = createCompetitorProviderManager(db);
  if (manager.getConfiguredProviders().length === 0) {
    return {
      ok: false,
      message: "No hay proveedores de Instagram (Bright Data / Apify) configurados en el servidor.",
    };
  }

  const competitorId =
    typeof args.competitorId === "string" ? args.competitorId.trim() : "";
  const username =
    typeof args.username === "string" ? cleanHandle(args.username) : "";
  const limit = asInt(args.limit, 5, 1, 12);
  const mode = normalizeInstagramFeedMode(
    typeof args.mode === "string" ? args.mode : "feed",
  );

  let query = db
    .from("client_competitors")
    .select("id, client_id, flavor_id, instagram_username, last_synced_at, active")
    .eq("client_id", client.id)
    .eq("flavor_id", client.flavor_id);

  if (competitorId) query = query.eq("id", competitorId);
  else if (username) query = query.eq("instagram_username", username);
  else query = query.eq("active", true).limit(3);

  const { data: targets, error } = await query;
  if (error) throw new Error(error.message);
  if (!targets || targets.length === 0) {
    return {
      ok: false,
      message: "No se encontraron competidores que coincidan con el filtro.",
    };
  }

  const results: Array<Record<string, unknown>> = [];
  for (const comp of targets) {
    const lastMs = comp.last_synced_at ? Date.parse(String(comp.last_synced_at)) : 0;
    const waitMs = lastMs ? lastMs + SOCIAL_SYNC_COOLDOWN_MS - Date.now() : 0;
    if (waitMs > 0 && !args.force) {
      results.push({
        competitorId: comp.id,
        username: comp.instagram_username,
        skippedCooldown: true,
        retryAfterMinutes: Math.ceil(waitMs / 60_000),
      });
      continue;
    }

    const r = await syncCompetitorPosts(
      db,
      manager,
      {
        competitorId: String(comp.id),
        clientId: client.id,
        flavorId: client.flavor_id,
        instagramUsername: String(comp.instagram_username),
      },
      { limit, mode },
    );
    results.push({
      competitorId: r.competitorId,
      username: r.username,
      ok: r.ok,
      skippedCooldown: false,
      provider: r.provider ?? null,
      itemsReturned: r.itemsReturned,
      itemsNew: r.itemsNew,
      error: r.error ?? null,
    });
  }

  return {
    ok: results.some((r) => r.ok || r.skippedCooldown),
    client: { id: client.id, name: client.name },
    results,
  };
}

export async function handleGetTeamOverview(db: AdminDb, ctx: McpAuthContext) {
  const [access, ufRes, clientsRes, tasksRes] = await Promise.all([
    loadMcpClientAccess(db, ctx),
    db
      .from("user_flavors")
      .select("user_id, role, profiles(id, name, full_name, email, role_label, app_role)")
      .eq("flavor_id", ctx.flavorId),
    db
      .from("clients")
      .select("id, archived_at")
      .eq("flavor_id", ctx.flavorId)
      .is("deleted_at", null),
    db
      .from("tasks")
      .select("id, client_id, flavor_id, created_by, status, assigned_to, assignee_ids, service_type, content_type, item_type, platforms, platform_statuses, dis_count, vid_count, pub_count, due_date")
      .eq("flavor_id", ctx.flavorId)
      .is("deleted_at", null),
  ]);

  if (ufRes.error) throw new Error(ufRes.error.message);
  if (tasksRes.error) throw new Error(tasksRes.error.message);

  const memberStats = new Map<
    string,
    {
      userId: string;
      name: string;
      roleLabel: string;
      flavorRole: string;
      aPlanificar: number;
      planificada: number;
      enProgreso: number;
      enRevision: number;
      completada: number;
      totalActive: number;
    }
  >();

  for (const row of ufRes.data ?? []) {
    const prof = (Array.isArray(row.profiles) ? row.profiles[0] : row.profiles) as
      | Record<string, unknown>
      | null;
    const uid = String(row.user_id);
    const name =
      String(prof?.name ?? "").trim() ||
      String(prof?.full_name ?? "").trim() ||
      String(prof?.email ?? "").split("@")[0] ||
      "Miembro";
    memberStats.set(uid, {
      userId: uid,
      name,
      roleLabel: String(prof?.role_label ?? ""),
      flavorRole: String(row.role ?? "member"),
      aPlanificar: 0,
      planificada: 0,
      enProgreso: 0,
      enRevision: 0,
      completada: 0,
      totalActive: 0,
    });
  }

  let unassignedActive = 0;
  for (const t of tasksRes.data ?? []) {
    if (!isTaskAllowed(access, t as Record<string, unknown>)) continue;
    const status = String(t.status ?? "a_planificar");
    if (status === "descartada") continue;
    const assignees = new Set<string>();
    if (Array.isArray(t.assignee_ids)) {
      for (const a of t.assignee_ids) if (typeof a === "string" && a) assignees.add(a);
    }
    if (assignees.size === 0 && typeof t.assigned_to === "string" && t.assigned_to) {
      assignees.add(t.assigned_to);
    }
    if (assignees.size === 0 && status !== "completada") unassignedActive += 1;

    for (const uid of assignees) {
      const m = memberStats.get(uid);
      if (!m) continue;
      if (status === "a_planificar") m.aPlanificar += 1;
      else if (status === "planificada") m.planificada += 1;
      else if (status === "en_progreso") m.enProgreso += 1;
      else if (status === "en_revision") m.enRevision += 1;
      else if (status === "completada") m.completada += 1;
      if (status !== "completada") m.totalActive += 1;
    }
  }

  const activeClientsCount = (clientsRes.data ?? []).filter(
    (c) => !c.archived_at && isClientVisible(access, String(c.id)),
  ).length;

  return {
    flavor: ctx.flavorId,
    activeClientsCount,
    unassignedActiveTasks: unassignedActive,
    membersCount: memberStats.size,
    members: [...memberStats.values()].sort((a, b) => b.totalActive - a.totalActive),
  };
}

export async function handleGetAuditLog(
  db: AdminDb,
  ctx: McpAuthContext,
  args: Record<string, unknown>,
) {
  const limit = asInt(args.limit, 40, 1, 100);
  const section = typeof args.section === "string" ? args.section.trim() : "";
  const actor = typeof args.actor === "string" ? args.actor.trim().toLowerCase() : "";

  let query = db
    .from("audit_log")
    .select("id, actor_name, section, action, target, detail, created_at")
    .eq("flavor_id", ctx.flavorId)
    .order("created_at", { ascending: false })
    .limit(actor ? Math.min(200, limit * 3) : limit);

  if (section) query = query.eq("section", section);

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  const entries = (data ?? [])
    .filter((row) =>
      actor ? String(row.actor_name ?? "").toLowerCase().includes(actor) : true,
    )
    .slice(0, limit);

  return {
    flavor: ctx.flavorId,
    count: entries.length,
    entries,
  };
}

/**
 * Lee los canales y mensajes recientes de equipo del flavor.
 * Privacidad estricta: solo incluye `#general`, canales de cliente y DMs donde
 * participa el dueño del token MCP (`ctx.userId`).
 */
export async function handleReadTeamChats(
  db: AdminDb,
  ctx: McpAuthContext,
  args: Record<string, unknown>,
) {
  const limit = asInt(args.limit, 40, 1, 100);
  const requestedChannel =
    typeof args.channelId === "string" ? args.channelId.trim() : "";

  const [access, channelsRes, profilesRes] = await Promise.all([
    loadMcpClientAccess(db, ctx),
    db
      .from("chat_channels")
      .select("id, kind, name, client_id, participant_low, participant_high, member_ids, archived_at")
      .eq("flavor_id", ctx.flavorId)
      .is("archived_at", null),
    db
      .from("user_flavors")
      .select("user_id, profiles(id, name, full_name, email)")
      .eq("flavor_id", ctx.flavorId),
  ]);

  if (channelsRes.error) throw new Error(channelsRes.error.message);

  const namesByUid = new Map<string, string>();
  for (const row of profilesRes.data ?? []) {
    const prof = (Array.isArray(row.profiles) ? row.profiles[0] : row.profiles) as
      | Record<string, unknown>
      | null;
    namesByUid.set(
      String(row.user_id),
      String(prof?.name ?? "").trim() ||
        String(prof?.full_name ?? "").trim() ||
        String(prof?.email ?? "").split("@")[0] ||
        "Miembro",
    );
  }

  const allowedChannels: Array<{
    id: string;
    kind: "general" | "client" | "dm";
    name: string;
    clientId: string | null;
  }> = [{ id: "general", kind: "general", name: "#General", clientId: null }];

  const allowedIds = new Set<string>(["general"]);

  for (const ch of channelsRes.data ?? []) {
    const isDm = ch.kind === "dm";
    if (
      !isChannelAllowed(access, {
        kind: ch.kind,
        client_id: ch.client_id ? String(ch.client_id) : null,
        participant_low: ch.participant_low ? String(ch.participant_low) : null,
        participant_high: ch.participant_high ? String(ch.participant_high) : null,
        member_ids: Array.isArray(ch.member_ids) ? ch.member_ids.map(String) : null,
      })
    ) {
      continue;
    }
    const id = String(ch.id);
    allowedIds.add(id);
    if (typeof ch.client_id === "string" && ch.client_id) {
      allowedIds.add(ch.client_id);
    }
    const otherUid =
      isDm && ch.participant_low === ctx.userId
        ? String(ch.participant_high)
        : String(ch.participant_low);
    allowedChannels.push({
      id,
      kind: isDm ? "dm" : "client",
      name: isDm
        ? `DM · ${namesByUid.get(otherUid) ?? "Miembro"}`
        : String(ch.name || "Canal cliente"),
      clientId: ch.client_id ? String(ch.client_id) : null,
    });
  }

  if (requestedChannel && !allowedIds.has(requestedChannel)) {
    throw new Error("Canal no encontrado o sin permisos de lectura para este usuario.");
  }

  let msgQuery = db
    .from("team_messages")
    .select("id, channel_id, author_id, content, linked_task_id, is_meeting_invite, created_at")
    .eq("flavor_id", ctx.flavorId)
    .order("created_at", { ascending: false })
    .limit(requestedChannel ? limit : Math.min(200, limit * 2));

  if (requestedChannel) {
    msgQuery = msgQuery.eq("channel_id", requestedChannel);
  } else {
    msgQuery = msgQuery.in("channel_id", [...allowedIds]);
  }

  const { data: msgRows, error: msgError } = await msgQuery;
  if (msgError) throw new Error(msgError.message);

  const channelNameById = new Map<string, string>();
  for (const ch of allowedChannels) {
    channelNameById.set(ch.id, ch.name);
    if (ch.clientId) channelNameById.set(ch.clientId, ch.name);
  }

  const messages = (msgRows ?? []).slice(0, limit).map((m) => ({
    id: m.id,
    channelId: m.channel_id,
    channelName: channelNameById.get(String(m.channel_id)) ?? String(m.channel_id),
    authorName: m.author_id ? namesByUid.get(String(m.author_id)) ?? "Equipo" : "Sistema",
    content: m.content,
    linkedTaskId: m.linked_task_id ?? null,
    isMeetingInvite: Boolean(m.is_meeting_invite),
    createdAt: m.created_at,
  }));

  return {
    flavor: ctx.flavorId,
    channels: allowedChannels,
    count: messages.length,
    messages,
  };
}
