import { randomUUID } from "node:crypto";
import type { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { ensureAccessibleClient } from "./accessControl";
import type { McpAuthContext } from "./agentKeys";
import { logMcpAudit } from "./auditLog";
import { validateFlavorUserIds } from "./taskHandlers";

type AdminDb = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_PALETTES = new Set([
  "amber",
  "rose",
  "sage",
  "lavender",
  "peach",
  "violet",
  "sky",
  "stone",
]);

function asString(value: unknown, maxLen = 12000): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

function assertUuid(value: unknown, label: string): string {
  const s = asString(value, 64);
  if (!UUID_RE.test(s)) throw new Error(`${label} debe ser un UUID válido.`);
  return s;
}

function defaultClientDossier() {
  return {
    brief: "",
    communicationStrategy: "",
    activePromos: "",
    responseProtocol: "",
    marketingBudget: "",
    socialLinks: [],
    contacts: [],
    locations: [],
    websites: [],
    services: [],
    activeCampaigns: [],
    audiences: [],
    history: [],
  };
}

/**
 * Crea un cliente replicando el comportamiento de la app:
 * - Solo admins del flavor (`ctx.isFlavorAdmin`).
 * - Incluye `member_ids` válidos del flavor (siempre incluye al creador).
 * - Crea defaults del dossier y canal de chat del cliente (`kind = 'client'`).
 */
export async function handleCreateClient(
  db: AdminDb,
  ctx: McpAuthContext,
  args: Record<string, unknown>,
) {
  if (!ctx.isFlavorAdmin) {
    throw new Error("Solo administradores del flavor pueden crear clientes.");
  }

  const name = asString(args.name, 140);
  if (!name) throw new Error("name es obligatorio.");
  const industry = asString(args.industry, 80) || "General";
  const paletteRaw = asString(args.palette, 24).toLowerCase();
  const palette = VALID_PALETTES.has(paletteRaw) ? paletteRaw : "sage";
  const websiteUrl = asString(args.websiteUrl, 500) || null;
  const description = asString(args.description, 4000);
  const nextMilestone = asString(args.nextMilestone, 200);

  const requestedMembers = Array.isArray(args.memberIds)
    ? args.memberIds.filter((v): v is string => typeof v === "string" && UUID_RE.test(v))
    : [];
  const validMembers = await validateFlavorUserIds(db, ctx.flavorId, requestedMembers);
  const memberIds = Array.from(new Set([ctx.userId, ...validMembers]));

  const dossier: Record<string, unknown> = {
    ...defaultClientDossier(),
    contacts: Array.isArray(args.contacts) ? args.contacts.slice(0, 30) : [],
    history: [
      {
        id: `mcp-${randomUUID().slice(0, 8)}`,
        sectionLabel: "Alta de cliente",
        authorName: ctx.authorBadge,
        viaAgent: true,
        agentLabel: ctx.agentLabel,
        createdAt: new Date().toISOString(),
        previousText: "",
        newText: `Cliente "${name}" creado vía MCP.`,
      },
    ],
  };

  const clientId = randomUUID();
  const now = new Date().toISOString();
  const { data: created, error } = await db
    .from("clients")
    .insert({
      id: clientId,
      flavor_id: ctx.flavorId,
      name,
      industry,
      palette,
      website_url: websiteUrl,
      description,
      next_milestone: nextMilestone,
      member_ids: memberIds,
      dossier,
      updated_at: now,
    })
    .select("id, name, industry, palette, website_url, member_ids, updated_at")
    .single();

  if (error) throw new Error(error.message);

  // Crear canal de chat del cliente (best-effort para no romper si ya existe por trigger).
  let channelId: string | null = null;
  try {
    const { data: existingChannel } = await db
      .from("chat_channels")
      .select("id")
      .eq("flavor_id", ctx.flavorId)
      .eq("client_id", clientId)
      .maybeSingle();

    if (existingChannel?.id) {
      channelId = String(existingChannel.id);
    } else {
      const { data: ch } = await db
        .from("chat_channels")
        .insert({
          flavor_id: ctx.flavorId,
          kind: "client",
          name,
          client_id: clientId,
          member_ids: memberIds,
          created_by: ctx.userId,
        })
        .select("id")
        .maybeSingle();
      channelId = ch?.id ? String(ch.id) : null;
    }
  } catch {
    channelId = null;
  }

  await logMcpAudit(db, ctx, {
    section: "clients",
    action: "creó cliente",
    target: name,
    toolName: "create_client",
    entityType: "client",
    entityId: clientId,
    diff: { industry, palette, websiteUrl, memberIds, channelId },
  });

  return { client: created, channelId, author: ctx.authorBadge };
}

/**
 * Actualiza datos base de un cliente con control de concurrencia (`expectedUpdatedAt`)
 * y registra el diff en `dossier.history`. Cambiar `memberIds` o archivar requiere admin.
 */
export async function handleUpdateClient(
  db: AdminDb,
  ctx: McpAuthContext,
  args: Record<string, unknown>,
) {
  const clientId = assertUuid(args.clientId, "clientId");
  const client = await ensureAccessibleClient(db, ctx, clientId);
  const expectedUpdatedAt =
    asString(args.expectedUpdatedAt, 64) ||
    (typeof client.updated_at === "string" ? client.updated_at : "");

  const dossier =
    client.dossier && typeof client.dossier === "object"
      ? { ...(client.dossier as Record<string, unknown>) }
      : defaultClientDossier();

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  const diff: Record<string, unknown> = {};
  const historyDiffs: Array<{ label: string; prev: string; next: string }> = [];

  if (typeof args.name === "string") {
    const name = asString(args.name, 140);
    if (!name) throw new Error("name no puede quedar vacío.");
    if (name !== client.name) {
      updates.name = name;
      diff.name = { from: client.name, to: name };
      historyDiffs.push({ label: "Nombre", prev: String(client.name ?? ""), next: name });
    }
  }
  if (typeof args.industry === "string") {
    const industry = asString(args.industry, 80);
    if (industry && industry !== client.industry) {
      updates.industry = industry;
      diff.industry = { from: client.industry, to: industry };
      historyDiffs.push({ label: "Rubro", prev: String(client.industry ?? ""), next: industry });
    }
  }
  if (typeof args.palette === "string") {
    const palette = asString(args.palette, 24).toLowerCase();
    if (!VALID_PALETTES.has(palette)) throw new Error("palette inválida.");
    updates.palette = palette;
    diff.palette = { from: client.palette, to: palette };
  }
  if (args.websiteUrl !== undefined) {
    const websiteUrl = args.websiteUrl ? asString(args.websiteUrl, 500) : null;
    updates.website_url = websiteUrl;
    diff.websiteUrl = { from: client.website_url ?? null, to: websiteUrl };
    historyDiffs.push({
      label: "Sitio web",
      prev: String(client.website_url ?? ""),
      next: String(websiteUrl ?? ""),
    });
  }
  if (Array.isArray(args.contacts)) {
    const prevContacts = JSON.stringify(dossier.contacts ?? []);
    const nextContactsArr = args.contacts.slice(0, 30);
    dossier.contacts = nextContactsArr;
    diff.contactsCount = nextContactsArr.length;
    historyDiffs.push({
      label: "Contactos",
      prev: prevContacts.slice(0, 600),
      next: JSON.stringify(nextContactsArr).slice(0, 600),
    });
  }
  if (args.memberIds !== undefined) {
    if (!ctx.isFlavorAdmin) {
      throw new Error("Solo administradores del flavor pueden cambiar `memberIds` de un cliente.");
    }
    const raw = Array.isArray(args.memberIds)
      ? args.memberIds.filter((v): v is string => typeof v === "string" && UUID_RE.test(v))
      : [];
    const validMembers = await validateFlavorUserIds(db, ctx.flavorId, raw);
    updates.member_ids = validMembers;
    diff.memberIds = validMembers;
    historyDiffs.push({
      label: "Miembros",
      prev: JSON.stringify(client.member_ids ?? []),
      next: JSON.stringify(validMembers),
    });
  }
  if (typeof args.archived === "boolean") {
    const isFullMember =
      ctx.isFlavorAdmin ||
      (Array.isArray(client.member_ids) && client.member_ids.map(String).includes(ctx.userId));
    if (!isFullMember) {
      throw new Error("Solo admins o miembros con acceso completo pueden archivar clientes.");
    }
    updates.archived_at = args.archived ? new Date().toISOString() : null;
    diff.archived = args.archived;
    historyDiffs.push({
      label: "Estado de cliente",
      prev: client.archived_at ? "Archivado" : "Activo",
      next: args.archived ? "Archivado" : "Activo",
    });
  }

  if (Object.keys(diff).length === 0) {
    return { changed: false, clientId, message: "Sin cambios para aplicar." };
  }

  if (historyDiffs.length > 0) {
    const prevHistory = Array.isArray(dossier.history) ? dossier.history : [];
    const nowIso = new Date().toISOString();
    const entries = historyDiffs.map((h) => ({
      id: `mcp-${randomUUID().slice(0, 8)}`,
      sectionLabel: h.label,
      authorName: ctx.authorBadge,
      viaAgent: true,
      agentLabel: ctx.agentLabel,
      createdAt: nowIso,
      previousText: h.prev,
      newText: h.next,
    }));
    dossier.history = [...entries, ...prevHistory].slice(0, 300);
  }
  updates.dossier = dossier;

  let query = db
    .from("clients")
    .update(updates)
    .eq("id", clientId)
    .eq("flavor_id", ctx.flavorId)
    .is("deleted_at", null);

  if (expectedUpdatedAt) {
    query = query.eq("updated_at", expectedUpdatedAt);
  }

  const { data, error } = await query
    .select("id, name, industry, palette, website_url, member_ids, archived_at, updated_at")
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) {
    throw new Error(
      "Conflicto de concurrencia: el cliente fue modificado por otro usuario. Volvé a leer `get_client_dossier` antes de reintentar.",
    );
  }

  await logMcpAudit(db, ctx, {
    section: "clients",
    action: "actualizó cliente",
    target: String(data.name),
    toolName: "update_client",
    entityType: "client",
    entityId: clientId,
    diff,
  });

  return { changed: true, client: data, updatedBy: ctx.authorBadge };
}

export async function handleUpdateClientDossierField(
  db: AdminDb,
  ctx: McpAuthContext,
  args: Record<string, unknown>,
) {
  const clientId = assertUuid(args.clientId, "clientId");
  const field = asString(args.field, 40);
  const value = asString(args.value, 12000);
  const fieldLabels: Record<string, string> = {
    brief: "Brief",
    communicationStrategy: "Estrategia de comunicación",
    activePromos: "Promociones activas",
    responseProtocol: "Protocolo de respuesta",
    marketingBudget: "Presupuesto de pauta",
    nextMilestone: "Próximo hito",
    description: "Descripción",
    websiteUrl: "Sitio web",
  };
  if (!(field in fieldLabels)) {
    throw new Error(`Campo no permitido: ${field}`);
  }

  const client = await ensureAccessibleClient(db, ctx, clientId);
  const expectedUpdatedAt =
    asString(args.expectedUpdatedAt, 64) ||
    (typeof client.updated_at === "string" ? client.updated_at : "");

  const dossier =
    client.dossier && typeof client.dossier === "object"
      ? { ...(client.dossier as Record<string, unknown>) }
      : {};

  const topLevelMap: Record<string, string> = {
    nextMilestone: "next_milestone",
    description: "description",
    websiteUrl: "website_url",
  };
  const dbCol = topLevelMap[field];
  const previousText = dbCol
    ? String((client as Record<string, unknown>)[dbCol] ?? "")
    : String(dossier[field] ?? "");

  if (previousText.trim() === value.trim()) {
    return { changed: false, field, message: "Sin cambios respecto al valor actual." };
  }

  const prevHistory = Array.isArray(dossier.history) ? dossier.history : [];
  const entry = {
    id: `mcp-${randomUUID().slice(0, 8)}`,
    sectionLabel: fieldLabels[field]!,
    authorName: ctx.authorBadge,
    viaAgent: true,
    agentLabel: ctx.agentLabel,
    createdAt: new Date().toISOString(),
    previousText,
    newText: value,
  };
  dossier.history = [entry, ...prevHistory].slice(0, 300);

  const updatePayload: Record<string, unknown> = {
    dossier,
    updated_at: new Date().toISOString(),
  };
  if (dbCol) updatePayload[dbCol] = value;
  else dossier[field] = value;

  let query = db
    .from("clients")
    .update(updatePayload)
    .eq("id", clientId)
    .eq("flavor_id", ctx.flavorId)
    .is("deleted_at", null);

  if (expectedUpdatedAt) {
    query = query.eq("updated_at", expectedUpdatedAt);
  }

  const { data, error } = await query.select("id, updated_at").maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) {
    throw new Error(
      "Conflicto de concurrencia: el dossier cambió mientras editabas. Volvé a leer `get_client_dossier` y reintentá.",
    );
  }

  await logMcpAudit(db, ctx, {
    section: "clients",
    action: "actualizó dossier",
    target: `${client.name} · ${fieldLabels[field]}`,
    toolName: "update_client_dossier_field",
    entityType: "client_dossier",
    entityId: clientId,
    diff: { field, prevLen: previousText.length, nextLen: value.length },
  });

  return { changed: true, field, entry, updatedAt: data.updated_at, author: ctx.authorBadge };
}

export async function handleLogExternalChange(
  db: AdminDb,
  ctx: McpAuthContext,
  args: Record<string, unknown>,
) {
  const clientId = assertUuid(args.clientId, "clientId");
  const sectionLabel = asString(args.sectionLabel, 120);
  const summary = asString(args.summary, 4000);
  if (!sectionLabel || !summary) {
    throw new Error("sectionLabel y summary son obligatorios.");
  }

  const client = await ensureAccessibleClient(db, ctx, clientId);
  const expectedUpdatedAt =
    asString(args.expectedUpdatedAt, 64) ||
    (typeof client.updated_at === "string" ? client.updated_at : "");

  const dossier =
    client.dossier && typeof client.dossier === "object"
      ? { ...(client.dossier as Record<string, unknown>) }
      : {};
  const prevHistory = Array.isArray(dossier.history) ? dossier.history : [];
  const entry = {
    id: `ext-${randomUUID().slice(0, 8)}`,
    sectionLabel: `Externo · ${sectionLabel}`,
    authorName: ctx.authorBadge,
    viaAgent: true,
    external: true,
    agentLabel: ctx.agentLabel,
    createdAt: new Date().toISOString(),
    previousText: "",
    newText: summary,
  };
  dossier.history = [entry, ...prevHistory].slice(0, 300);

  let query = db
    .from("clients")
    .update({ dossier, updated_at: new Date().toISOString() })
    .eq("id", clientId)
    .eq("flavor_id", ctx.flavorId)
    .is("deleted_at", null);

  if (expectedUpdatedAt) {
    query = query.eq("updated_at", expectedUpdatedAt);
  }

  const { data, error } = await query.select("id, updated_at").maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) {
    throw new Error(
      "Conflicto de concurrencia: el dossier cambió mientras registrabas el evento. Reintentá luego de leer `get_client_dossier`.",
    );
  }

  await logMcpAudit(db, ctx, {
    section: "clients",
    action: "registró cambio externo",
    target: `${client.name} · ${sectionLabel}`,
    toolName: "log_external_change",
    entityType: "client_dossier",
    entityId: clientId,
    diff: { sectionLabel, summary: summary.slice(0, 300) },
  });

  return { entry, updatedAt: data.updated_at, author: ctx.authorBadge };
}
