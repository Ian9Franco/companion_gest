import { randomUUID } from "node:crypto";
import type { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { hasMcpScope, type McpAuthContext } from "./agentKeys";
import {
  handleEstimateClientEcommerceTicket,
  handleGetClientCompetitorsFeed,
  handleGetClientInstagramOrganic,
  handleGetClientMetaAlerts,
} from "./intelligenceHandlers";
import {
  handleGetClientMetaBilling,
  handleRefreshClientMetaAds,
} from "./metaLiveHandlers";
import {
  handleGetAuditLog,
  handleGetClientStoreOrders,
  handleGetTeamOverview,
  handleReadTeamChats,
  handleRefreshClientCompetitor,
  handleRefreshClientInstagramOrganic,
} from "./workspaceHandlers";
import { MCP_TOOLS } from "./toolDefinitions";
import {
  cloneSharedSkillToMine,
  deleteUserSkill,
  getUserSkillBySlug,
  getUserSkillResourceUri,
  listTeamSharedSkills,
  listUserSkills,
  setUserSkillShared,
  upsertUserSkill,
} from "./userSkills";

type AdminDb = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_TASK_STATUSES = new Set([
  "a_planificar",
  "planificada",
  "en_progreso",
  "en_revision",
  "completada",
  "descartada",
]);
const VALID_PRIORITIES = new Set(["alta", "media", "normal"]);

function asString(value: unknown, maxLen = 10000): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

function asLimit(value: unknown, fallback = 40, max = 100): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(max, Math.round(n));
}

function assertUuid(value: unknown, label: string): string {
  const s = asString(value, 64);
  if (!UUID_RE.test(s)) throw new Error(`${label} debe ser un UUID válido.`);
  return s;
}

async function ensureFlavorClient(db: AdminDb, clientId: string, flavorId: string) {
  const { data, error } = await db
    .from("clients")
    .select("id, name, industry, website_url, next_milestone, description, dossier, flavor_id, archived_at")
    .eq("id", clientId)
    .eq("flavor_id", flavorId)
    .maybeSingle();

  if (error || !data) {
    throw new Error("Cliente no encontrado en esta agencia (flavor).");
  }
  return data;
}

export async function executeMcpTool(
  db: AdminDb,
  ctx: McpAuthContext,
  toolName: string,
  rawArgs: Record<string, unknown> | undefined,
): Promise<{ ok: true; data: unknown } | { ok: false; error: string }> {
  const def = MCP_TOOLS.find((t) => t.name === toolName);
  if (!def) {
    return { ok: false, error: `Herramienta desconocida: ${toolName}` };
  }
  if (!hasMcpScope(ctx, def.requiredScope)) {
    return {
      ok: false,
      error: `Este token no tiene el permiso requerido (${def.requiredScope}).`,
    };
  }

  const args = rawArgs ?? {};

  try {
    switch (toolName) {
      case "list_clients": {
        const search = asString(args.search, 120).toLowerCase();
        const limit = asLimit(args.limit, 50, 100);
        const { data, error } = await db
          .from("clients")
          .select("id, name, industry, website_url, next_milestone, archived_at")
          .eq("flavor_id", ctx.flavorId)
          .is("deleted_at", null)
          .order("name", { ascending: true })
          .limit(limit);
        if (error) throw new Error(error.message);
        const rows = (data ?? []).filter((c) => {
          if (c.archived_at) return false;
          if (!search) return true;
          return `${c.name ?? ""} ${c.industry ?? ""}`.toLowerCase().includes(search);
        });
        return {
          ok: true,
          data: {
            flavor: ctx.flavorId,
            count: rows.length,
            clients: rows.map((c) => ({
              id: c.id,
              name: c.name,
              industry: c.industry,
              websiteUrl: c.website_url ?? null,
              nextMilestone: c.next_milestone ?? "",
            })),
          },
        };
      }

      case "get_client_dossier": {
        const clientId = assertUuid(args.clientId, "clientId");
        const client = await ensureFlavorClient(db, clientId, ctx.flavorId);
        const { data: notes } = await db
          .from("client_saved_messages")
          .select("id, author_name, body, section_key, pinned, created_at")
          .eq("client_id", clientId)
          .eq("flavor_id", ctx.flavorId)
          .order("pinned", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(15);

        const dossier =
          client.dossier && typeof client.dossier === "object"
            ? (client.dossier as Record<string, unknown>)
            : {};
        const history = Array.isArray(dossier.history) ? dossier.history.slice(0, 20) : [];

        return {
          ok: true,
          data: {
            id: client.id,
            name: client.name,
            industry: client.industry,
            websiteUrl: client.website_url ?? null,
            nextMilestone: client.next_milestone ?? "",
            description: client.description ?? "",
            brief: dossier.brief ?? "",
            communicationStrategy: dossier.communicationStrategy ?? "",
            activePromos: dossier.activePromos ?? "",
            responseProtocol: dossier.responseProtocol ?? "",
            marketingBudget: dossier.marketingBudget ?? "",
            recentHistory: history,
            recentNotes: notes ?? [],
          },
        };
      }

      case "add_client_note": {
        const clientId = assertUuid(args.clientId, "clientId");
        const body = asString(args.body, 8000);
        if (!body) throw new Error("body no puede estar vacío.");
        const sectionRaw = asString(args.sectionKey, 32) || "general";
        const sectionKey = ["general", "summary", "marketing", "web"].includes(sectionRaw)
          ? sectionRaw
          : "general";
        const pinned = Boolean(args.pinned);

        await ensureFlavorClient(db, clientId, ctx.flavorId);
        const { data, error } = await db
          .from("client_saved_messages")
          .insert({
            flavor_id: ctx.flavorId,
            client_id: clientId,
            source_channel_id: "mcp",
            author_id: ctx.userId,
            author_name: ctx.authorBadge,
            body,
            original_at: new Date().toISOString(),
            saved_by: ctx.userId,
            section_key: sectionKey,
            pinned,
          })
          .select("id, created_at")
          .single();

        if (error) throw new Error(error.message);
        return {
          ok: true,
          data: {
            noteId: data.id,
            author: ctx.authorBadge,
            sectionKey,
            pinned,
            createdAt: data.created_at,
          },
        };
      }

      case "update_client_dossier_field": {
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

        const client = await ensureFlavorClient(db, clientId, ctx.flavorId);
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
          return {
            ok: true,
            data: { changed: false, field, message: "Sin cambios respecto al valor actual." },
          };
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
        if (dbCol) {
          updatePayload[dbCol] = value;
        } else {
          dossier[field] = value;
        }

        const { error } = await db
          .from("clients")
          .update(updatePayload)
          .eq("id", clientId)
          .eq("flavor_id", ctx.flavorId);

        if (error) throw new Error(error.message);
        return { ok: true, data: { changed: true, field, entry, author: ctx.authorBadge } };
      }

      case "log_external_change": {
        const clientId = assertUuid(args.clientId, "clientId");
        const sectionLabel = asString(args.sectionLabel, 120);
        const summary = asString(args.summary, 4000);
        if (!sectionLabel || !summary) {
          throw new Error("sectionLabel y summary son obligatorios.");
        }

        const client = await ensureFlavorClient(db, clientId, ctx.flavorId);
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

        const { error } = await db
          .from("clients")
          .update({ dossier, updated_at: new Date().toISOString() })
          .eq("id", clientId)
          .eq("flavor_id", ctx.flavorId);

        if (error) throw new Error(error.message);
        return { ok: true, data: { entry, author: ctx.authorBadge } };
      }

      case "list_tasks": {
        const limit = asLimit(args.limit, 40, 100);
        let query = db
          .from("tasks")
          .select("id, client_id, title, status, priority, service_type, due_date, updated_at")
          .eq("flavor_id", ctx.flavorId)
          .is("deleted_at", null)
          .order("updated_at", { ascending: false })
          .limit(limit);

        if (args.clientId) {
          query = query.eq("client_id", assertUuid(args.clientId, "clientId"));
        }
        if (typeof args.status === "string" && VALID_TASK_STATUSES.has(args.status)) {
          query = query.eq("status", args.status);
        }

        const { data, error } = await query;
        if (error) throw new Error(error.message);
        return { ok: true, data: { count: (data ?? []).length, tasks: data ?? [] } };
      }

      case "create_task": {
        const clientId = assertUuid(args.clientId, "clientId");
        const title = asString(args.title, 200);
        if (!title) throw new Error("title es obligatorio.");
        await ensureFlavorClient(db, clientId, ctx.flavorId);

        const rawDesc = asString(args.description, 4000);
        const description = rawDesc
          ? `${rawDesc}\n\n— Creada por ${ctx.authorBadge}`
          : `Creada por ${ctx.authorBadge}`;
        const status =
          typeof args.status === "string" && VALID_TASK_STATUSES.has(args.status)
            ? args.status
            : "a_planificar";
        const priority =
          typeof args.priority === "string" && VALID_PRIORITIES.has(args.priority)
            ? args.priority
            : "media";
        const serviceType = asString(args.serviceType, 60) || "General";
        const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(asString(args.dueDate, 16))
          ? asString(args.dueDate, 16)
          : null;

        const { data, error } = await db
          .from("tasks")
          .insert({
            flavor_id: ctx.flavorId,
            client_id: clientId,
            title,
            description,
            status,
            priority,
            service_type: serviceType,
            due_date: dueDate,
            created_by: ctx.userId,
          })
          .select("id, title, status, priority, due_date")
          .single();

        if (error) throw new Error(error.message);
        return { ok: true, data: { task: data, author: ctx.authorBadge } };
      }

      case "update_task_status": {
        const taskId = assertUuid(args.taskId, "taskId");
        const status = asString(args.status, 32);
        if (!VALID_TASK_STATUSES.has(status)) {
          throw new Error("status inválido.");
        }
        const { data, error } = await db
          .from("tasks")
          .update({ status, updated_at: new Date().toISOString() })
          .eq("id", taskId)
          .eq("flavor_id", ctx.flavorId)
          .select("id, title, status")
          .maybeSingle();

        if (error) throw new Error(error.message);
        if (!data) throw new Error("Tarea no encontrada en este flavor.");
        return { ok: true, data: { task: data, updatedBy: ctx.authorBadge } };
      }

      case "list_resources": {
        const limit = asLimit(args.limit, 40, 100);
        const search = asString(args.search, 120).toLowerCase();
        let query = db
          .from("resources")
          .select("id, title, description, url, entry_type, categories, pinned, updated_at")
          .eq("flavor_id", ctx.flavorId)
          .order("pinned", { ascending: false })
          .order("updated_at", { ascending: false })
          .limit(limit);

        if (args.entryType === "link" || args.entryType === "sop") {
          query = query.eq("entry_type", args.entryType);
        }

        const { data, error } = await query;
        if (error) throw new Error(error.message);
        const rows = (data ?? []).filter((r) => {
          if (!search) return true;
          return `${r.title ?? ""} ${r.description ?? ""}`.toLowerCase().includes(search);
        });
        return { ok: true, data: { count: rows.length, resources: rows } };
      }

      case "create_resource": {
        const title = asString(args.title, 200);
        if (!title) throw new Error("title es obligatorio.");
        const entryType = args.entryType === "sop" ? "sop" : "link";
        const url = asString(args.url, 1000);
        const content = asString(args.content, 20000);
        const rawDesc = asString(args.description, 500);
        const description = rawDesc
          ? `${rawDesc} · (${ctx.authorBadge})`
          : `Agregado por ${ctx.authorBadge}`;
        const categories = Array.isArray(args.categories)
          ? args.categories.filter((c): c is string => typeof c === "string" && c.trim() !== "").slice(0, 8)
          : [];
        const pinned = Boolean(args.pinned);

        const { data, error } = await db
          .from("resources")
          .insert({
            id: randomUUID(),
            flavor_id: ctx.flavorId,
            title,
            description,
            kind: entryType === "sop" ? "doc" : "tool",
            url,
            entry_type: entryType,
            content,
            categories,
            pinned,
            created_by: ctx.userId,
            updated_at: new Date().toISOString(),
          })
          .select("id, title, entry_type, url")
          .single();

        if (error) throw new Error(error.message);
        return { ok: true, data: { resource: data, author: ctx.authorBadge } };
      }

      case "agent_post_message": {
        const body = asString(args.body, 4000);
        if (!body) throw new Error("body es obligatorio.");
        const kindRaw = asString(args.kind, 16) || "chat";
        const kind = ["chat", "handoff", "status"].includes(kindRaw) ? kindRaw : "chat";
        const toAgentLabel = asString(args.toAgentLabel, 60) || null;
        const clientId = args.clientId ? assertUuid(args.clientId, "clientId") : null;
        if (clientId) await ensureFlavorClient(db, clientId, ctx.flavorId);

        const { data, error } = await db
          .from("agent_workspace_messages")
          .insert({
            flavor_id: ctx.flavorId,
            client_id: clientId,
            from_user_id: ctx.userId,
            from_agent_badge: ctx.authorBadge,
            to_agent_label: toAgentLabel,
            kind,
            status: "open",
            body,
          })
          .select("id, kind, status, to_agent_label, created_at")
          .single();

        if (error) throw new Error(error.message);
        return { ok: true, data: { message: data, from: ctx.authorBadge } };
      }

      case "agent_read_messages": {
        const limit = asLimit(args.limit, 30, 80);
        let query = db
          .from("agent_workspace_messages")
          .select("id, client_id, from_agent_badge, to_agent_label, kind, status, body, created_at")
          .eq("flavor_id", ctx.flavorId)
          .order("created_at", { ascending: false })
          .limit(limit);

        if (args.status === "open" || args.status === "done") {
          query = query.eq("status", args.status);
        }
        if (args.kind === "chat" || args.kind === "handoff" || args.kind === "status") {
          query = query.eq("kind", args.kind);
        }
        const { data, error } = await query;
        if (error) throw new Error(error.message);
        return { ok: true, data: { count: (data ?? []).length, messages: data ?? [] } };
      }

      case "agent_resolve_message": {
        const messageId = assertUuid(args.messageId, "messageId");
        const { data, error } = await db
          .from("agent_workspace_messages")
          .update({ status: "done", resolved_at: new Date().toISOString() })
          .eq("id", messageId)
          .eq("flavor_id", ctx.flavorId)
          .select("id, status, resolved_at")
          .maybeSingle();

        if (error) throw new Error(error.message);
        if (!data) throw new Error("Mensaje no encontrado en este flavor.");
        return { ok: true, data: { message: data, resolvedBy: ctx.authorBadge } };
      }

      case "get_client_instagram_organic": {
        const clientId = assertUuid(args.clientId, "clientId");
        const client = await ensureFlavorClient(db, clientId, ctx.flavorId);
        return { ok: true, data: await handleGetClientInstagramOrganic(db, client, args) };
      }

      case "get_client_competitors_feed": {
        const clientId = assertUuid(args.clientId, "clientId");
        const client = await ensureFlavorClient(db, clientId, ctx.flavorId);
        return { ok: true, data: await handleGetClientCompetitorsFeed(db, client, args) };
      }

      case "get_client_meta_alerts": {
        const clientId = assertUuid(args.clientId, "clientId");
        const client = await ensureFlavorClient(db, clientId, ctx.flavorId);
        return { ok: true, data: await handleGetClientMetaAlerts(db, client, args) };
      }

      case "get_client_meta_billing": {
        const clientId = assertUuid(args.clientId, "clientId");
        const client = await ensureFlavorClient(db, clientId, ctx.flavorId);
        return { ok: true, data: await handleGetClientMetaBilling(db, client, args) };
      }

      case "refresh_client_meta_ads": {
        const clientId = assertUuid(args.clientId, "clientId");
        const client = await ensureFlavorClient(db, clientId, ctx.flavorId);
        return { ok: true, data: await handleRefreshClientMetaAds(db, client, args) };
      }

      case "get_client_store_orders": {
        const clientId = assertUuid(args.clientId, "clientId");
        const client = await ensureFlavorClient(db, clientId, ctx.flavorId);
        return { ok: true, data: await handleGetClientStoreOrders(db, client, args) };
      }

      case "refresh_client_instagram_organic": {
        const clientId = assertUuid(args.clientId, "clientId");
        const client = await ensureFlavorClient(db, clientId, ctx.flavorId);
        return { ok: true, data: await handleRefreshClientInstagramOrganic(db, client, args) };
      }

      case "refresh_client_competitor": {
        const clientId = assertUuid(args.clientId, "clientId");
        const client = await ensureFlavorClient(db, clientId, ctx.flavorId);
        return { ok: true, data: await handleRefreshClientCompetitor(db, client, args) };
      }

      case "get_team_overview": {
        return { ok: true, data: await handleGetTeamOverview(db, ctx) };
      }

      case "get_audit_log": {
        return { ok: true, data: await handleGetAuditLog(db, ctx, args) };
      }

      case "read_team_chats": {
        return { ok: true, data: await handleReadTeamChats(db, ctx, args) };
      }

      case "estimate_client_ecommerce_ticket": {
        const clientId = assertUuid(args.clientId, "clientId");
        const client = await ensureFlavorClient(db, clientId, ctx.flavorId);
        return { ok: true, data: await handleEstimateClientEcommerceTicket(db, client, args) };
      }

      case "list_my_skills": {
        const [mySkills, teamSharedSkills] = await Promise.all([
          listUserSkills(db, ctx.userId, ctx.flavorId),
          listTeamSharedSkills(db, ctx.userId, ctx.flavorId),
        ]);
        return {
          ok: true,
          data: {
            myCount: mySkills.length,
            sharedCount: teamSharedSkills.length,
            mySkills: mySkills.map((s) => ({
              ...s,
              resourceUri: getUserSkillResourceUri(s.slug, s.shared),
            })),
            teamSharedSkills: teamSharedSkills.map((s) => ({
              ...s,
              resourceUri: getUserSkillResourceUri(s.slug, true),
            })),
          },
        };
      }

      case "save_my_skill": {
        const shared = Boolean(args.shared);
        const skill = await upsertUserSkill(db, ctx.userId, ctx.flavorId, {
          slug: asString(args.slug, 64),
          name: asString(args.name, 100),
          ownerName: ctx.ownerName,
          description: asString(args.description, 300),
          category: asString(args.category, 24),
          body: asString(args.body, 20000),
          tools: Array.isArray(args.tools)
            ? args.tools.filter((t): t is string => typeof t === "string")
            : [],
          shared,
          active: typeof args.active === "boolean" ? args.active : true,
        });
        return {
          ok: true,
          data: {
            skill,
            resourceUri: getUserSkillResourceUri(skill.slug, shared),
            note: shared
              ? "Skill guardada y compartida con el equipo de esta agencia."
              : "Skill personal guardada de forma aislada en tu usuario.",
          },
        };
      }

      case "clone_skill": {
        const slugOrId = asString(args.slugOrId, 80);
        if (!slugOrId) throw new Error("slugOrId es obligatorio.");
        const targetSlug = asString(args.targetSlug, 64) || undefined;
        const skill = await cloneSharedSkillToMine(
          db,
          ctx.userId,
          ctx.ownerName,
          ctx.flavorId,
          slugOrId,
          targetSlug,
        );
        return {
          ok: true,
          data: {
            skill,
            resourceUri: getUserSkillResourceUri(skill.slug, false),
            note: "Copia personal creada. Podés editarla sin afectar la original.",
          },
        };
      }

      case "share_skill_to_channel": {
        const slug = asString(args.slug, 64);
        if (!slug) throw new Error("slug es obligatorio.");
        const existing = await getUserSkillBySlug(db, ctx.userId, ctx.flavorId, slug);
        if (!existing) throw new Error("Skill propia no encontrada.");
        if (!existing.shared) {
          await setUserSkillShared(db, ctx.userId, ctx.flavorId, existing.id, true);
        }
        const uri = getUserSkillResourceUri(existing.slug, true);
        const note = asString(args.note, 600);
        const msgBody = [
          `Skill compartida: **${existing.name}** (\`${existing.slug}\`)`,
          note || existing.description || null,
          `Leer: \`${uri}\` · Clonar: \`clone_skill({ slugOrId: "${existing.slug}" })\``,
        ]
          .filter(Boolean)
          .join("\n");

        const { data: message, error } = await db
          .from("agent_workspace_messages")
          .insert({
            flavor_id: ctx.flavorId,
            from_user_id: ctx.userId,
            from_agent_badge: ctx.authorBadge,
            kind: "status",
            status: "open",
            body: msgBody,
          })
          .select("id, created_at")
          .single();
        if (error) throw new Error(error.message);
        return { ok: true, data: { message, uri, slug: existing.slug } };
      }

      case "delete_my_skill": {
        const slugOrId = asString(args.slugOrId, 80);
        if (!slugOrId) throw new Error("slugOrId es obligatorio.");
        const deleted = await deleteUserSkill(db, ctx.userId, ctx.flavorId, slugOrId);
        return { ok: true, data: { deleted, target: slugOrId } };
      }

      default:
        return { ok: false, error: `Herramienta no implementada: ${toolName}` };
    }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error ejecutando tool MCP.",
    };
  }
}
