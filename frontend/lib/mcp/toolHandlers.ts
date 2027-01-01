import type { getSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  ensureAccessibleClient,
  isClientVisible,
  loadMcpClientAccess,
} from "./accessControl";
import { hasMcpScope, type McpAuthContext } from "./agentKeys";
import { logMcpAudit } from "./auditLog";
import { enqueueHumanApproval, requiresHumanApproval } from "./humanApproval";
import { checkMcpRateLimit } from "./rateLimit";
import { UNTRUSTED_CONTENT_TOOLS, wrapUntrustedToolData } from "./untrustedData";
import {
  handleCreateClient,
  handleLogExternalChange,
  handleUpdateClient,
  handleUpdateClientDossierField,
} from "./clientHandlers";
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
  handleArchivePlannerEntry,
  handleCreatePlannerEntry,
  handleListPlannerEntries,
  handleUpdatePlannerEntry,
} from "./plannerHandlers";
import {
  handleArchiveResource,
  handleCreateResource,
  handleDeleteResource,
  handleGetResource,
  handleListResources,
  handleUpdateResource,
  handleUploadResourceMedia,
} from "./resourceHandlers";
import {
  handleArchiveTask,
  handleCreateTask,
  handleListTasks,
  handleUpdateTask,
  handleUpdateTaskStatus,
} from "./taskHandlers";
import {
  handleAddTaskComment,
  handleListTaskComments,
  handleUploadTaskMedia,
} from "./taskCommentHandlers";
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
import {
  handleGetAuditLog,
  handleGetClientStoreOrders,
  handleGetTeamOverview,
  handleReadTeamChats,
  handleRefreshClientCompetitor,
  handleRefreshClientInstagramOrganic,
} from "./workspaceHandlers";

type AdminDb = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  const canWriteClients = hasMcpScope(ctx, "clients:write");

  // Rate limit más estricto para escrituras (20 req / 60s) cuando no viene de aprobación humana.
  if (!ctx.humanApproved && def.requiredScope.endsWith(":write")) {
    const writeRate = await checkMcpRateLimit(db, ctx.keyId, {
      windowSeconds: 60,
      maxRequests: 20,
    });
    if (!writeRate.allowed) {
      return {
        ok: false,
        error: "Límite de escrituras excedido para este token MCP. Esperá un minuto antes de reintentar.",
      };
    }
  }

  // Freno humano (Human-in-the-Loop) para acciones críticas.
  if (!ctx.humanApproved && requiresHumanApproval(toolName, args)) {
    try {
      const pending = await enqueueHumanApproval(db, ctx, toolName, args);
      return { ok: true, data: pending };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "No se pudo encolar la aprobación humana.",
      };
    }
  }

  const finalize = (res: { ok: true; data: unknown } | { ok: false; error: string }) => {
    if (res.ok && UNTRUSTED_CONTENT_TOOLS.has(toolName)) {
      return { ok: true as const, data: wrapUntrustedToolData(toolName, res.data) };
    }
    return res;
  };

  try {
    const result = await (async (): Promise<{ ok: true; data: unknown } | { ok: false; error: string }> => {
    switch (toolName) {
      case "list_clients": {
        const search = asString(args.search, 120).toLowerCase();
        const limit = asLimit(args.limit, 50, 100);
        const access = await loadMcpClientAccess(db, ctx);
        const { data, error } = await db
          .from("clients")
          .select("id, name, industry, website_url, next_milestone, archived_at")
          .eq("flavor_id", ctx.flavorId)
          .is("deleted_at", null)
          .order("name", { ascending: true })
          .limit(Math.min(250, limit * 3));
        if (error) throw new Error(error.message);

        const rows = (data ?? [])
          .filter((c) => !c.archived_at && isClientVisible(access, String(c.id)))
          .filter((c) => {
            if (!search) return true;
            return `${c.name ?? ""} ${c.industry ?? ""}`.toLowerCase().includes(search);
          })
          .slice(0, limit);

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
        const client = await ensureAccessibleClient(db, ctx, clientId);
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
            palette: client.palette ?? null,
            websiteUrl: client.website_url ?? null,
            nextMilestone: client.next_milestone ?? "",
            description: client.description ?? "",
            brief: dossier.brief ?? "",
            communicationStrategy: dossier.communicationStrategy ?? "",
            activePromos: dossier.activePromos ?? "",
            responseProtocol: dossier.responseProtocol ?? "",
            marketingBudget: dossier.marketingBudget ?? "",
            publicationPresets: Array.isArray(dossier.publicationPresets)
              ? dossier.publicationPresets
              : [],
            updatedAt: client.updated_at ?? null,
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

        const client = await ensureAccessibleClient(db, ctx, clientId);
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
        await logMcpAudit(db, ctx, {
          section: "clients",
          action: "agregó nota",
          target: String(client.name),
          toolName: "add_client_note",
          entityType: "client_note",
          entityId: String(data.id),
          diff: { clientId, sectionKey, pinned, bodyLen: body.length },
        });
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

      case "create_client":
        return { ok: true, data: await handleCreateClient(db, ctx, args) };
      case "update_client":
        return { ok: true, data: await handleUpdateClient(db, ctx, args) };
      case "update_client_dossier_field":
        return { ok: true, data: await handleUpdateClientDossierField(db, ctx, args) };
      case "log_external_change":
        return { ok: true, data: await handleLogExternalChange(db, ctx, args) };

      case "list_tasks":
        return { ok: true, data: await handleListTasks(db, ctx, args) };
      case "create_task":
        return { ok: true, data: await handleCreateTask(db, ctx, args) };
      case "update_task":
        return { ok: true, data: await handleUpdateTask(db, ctx, args) };
      case "archive_task":
        return { ok: true, data: await handleArchiveTask(db, ctx, args) };
      case "update_task_status":
        return { ok: true, data: await handleUpdateTaskStatus(db, ctx, args) };
      case "list_task_comments":
        return { ok: true, data: await handleListTaskComments(db, ctx, args) };
      case "add_task_comment":
        return { ok: true, data: await handleAddTaskComment(db, ctx, args) };
      case "upload_task_media":
        return { ok: true, data: await handleUploadTaskMedia(db, ctx, args) };

      case "list_planner_entries":
        return { ok: true, data: await handleListPlannerEntries(db, ctx, args) };
      case "create_planner_entry":
        return { ok: true, data: await handleCreatePlannerEntry(db, ctx, args) };
      case "update_planner_entry":
        return { ok: true, data: await handleUpdatePlannerEntry(db, ctx, args) };
      case "archive_planner_entry":
        return { ok: true, data: await handleArchivePlannerEntry(db, ctx, args) };

      case "list_resources":
        return { ok: true, data: await handleListResources(db, ctx, args) };
      case "get_resource":
        return { ok: true, data: await handleGetResource(db, ctx, args) };
      case "create_resource":
        return { ok: true, data: await handleCreateResource(db, ctx, args) };
      case "update_resource":
        return { ok: true, data: await handleUpdateResource(db, ctx, args) };
      case "upload_resource_media":
        return { ok: true, data: await handleUploadResourceMedia(db, ctx, args) };
      case "archive_resource":
        return { ok: true, data: await handleArchiveResource(db, ctx, args) };
      case "delete_resource":
        return { ok: true, data: await handleDeleteResource(db, ctx, args) };

      case "agent_post_message": {
        const body = asString(args.body, 4000);
        if (!body) throw new Error("body es obligatorio.");
        const kindRaw = asString(args.kind, 16) || "chat";
        const kind = ["chat", "handoff", "status"].includes(kindRaw) ? kindRaw : "chat";
        const toAgentLabel = asString(args.toAgentLabel, 60) || null;
        const clientId = args.clientId ? assertUuid(args.clientId, "clientId") : null;
        if (clientId) await ensureAccessibleClient(db, ctx, clientId);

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
        await logMcpAudit(db, ctx, {
          section: "agents",
          action: "publicó mensaje",
          target: toAgentLabel ?? kind,
          toolName: "agent_post_message",
          entityType: "agent_message",
          entityId: String(data.id),
          diff: { kind, clientId },
        });
        return { ok: true, data: { message: data, from: ctx.authorBadge } };
      }

      case "agent_read_messages": {
        const limit = asLimit(args.limit, 30, 80);
        const access = await loadMcpClientAccess(db, ctx);
        let query = db
          .from("agent_workspace_messages")
          .select("id, client_id, from_agent_badge, to_agent_label, kind, status, body, created_at")
          .eq("flavor_id", ctx.flavorId)
          .order("created_at", { ascending: false })
          .limit(Math.min(200, limit * 2));

        if (args.status === "open" || args.status === "done") {
          query = query.eq("status", args.status);
        }
        if (args.kind === "chat" || args.kind === "handoff" || args.kind === "status") {
          query = query.eq("kind", args.kind);
        }
        const { data, error } = await query;
        if (error) throw new Error(error.message);
        const filtered = (data ?? [])
          .filter((m) => !m.client_id || isClientVisible(access, String(m.client_id)))
          .slice(0, limit);
        return { ok: true, data: { count: filtered.length, messages: filtered } };
      }

      case "agent_resolve_message": {
        const messageId = assertUuid(args.messageId, "messageId");
        const { data: existing } = await db
          .from("agent_workspace_messages")
          .select("id, client_id")
          .eq("id", messageId)
          .eq("flavor_id", ctx.flavorId)
          .maybeSingle();
        if (!existing) throw new Error("Mensaje no encontrado en este flavor.");
        if (existing.client_id) await ensureAccessibleClient(db, ctx, String(existing.client_id));

        const { data, error } = await db
          .from("agent_workspace_messages")
          .update({ status: "done", resolved_at: new Date().toISOString() })
          .eq("id", messageId)
          .eq("flavor_id", ctx.flavorId)
          .select("id, status, resolved_at")
          .maybeSingle();

        if (error) throw new Error(error.message);
        if (!data) throw new Error("Mensaje no encontrado en este flavor.");
        await logMcpAudit(db, ctx, {
          section: "agents",
          action: "resolvió mensaje",
          target: messageId,
          toolName: "agent_resolve_message",
          entityType: "agent_message",
          entityId: messageId,
          diff: { status: "done" },
        });
        return { ok: true, data: { message: data, resolvedBy: ctx.authorBadge } };
      }

      case "get_client_instagram_organic": {
        const clientId = assertUuid(args.clientId, "clientId");
        const client = await ensureAccessibleClient(db, ctx, clientId);
        return { ok: true, data: await handleGetClientInstagramOrganic(db, client, args) };
      }

      case "get_client_competitors_feed": {
        const clientId = assertUuid(args.clientId, "clientId");
        const client = await ensureAccessibleClient(db, ctx, clientId);
        return { ok: true, data: await handleGetClientCompetitorsFeed(db, client, args) };
      }

      case "get_client_meta_alerts": {
        const clientId = assertUuid(args.clientId, "clientId");
        const client = await ensureAccessibleClient(db, ctx, clientId);
        return { ok: true, data: await handleGetClientMetaAlerts(db, client, args) };
      }

      case "get_client_meta_billing": {
        const clientId = assertUuid(args.clientId, "clientId");
        const client = await ensureAccessibleClient(db, ctx, clientId);
        return {
          ok: true,
          data: await handleGetClientMetaBilling(db, client, args, { canPersist: canWriteClients }),
        };
      }

      case "refresh_client_meta_ads": {
        const clientId = assertUuid(args.clientId, "clientId");
        const client = await ensureAccessibleClient(db, ctx, clientId);
        const res = await handleRefreshClientMetaAds(db, client, args);
        await logMcpAudit(db, ctx, {
          section: "clients",
          action: "refrescó Meta Ads",
          target: String(client.name),
          toolName: "refresh_client_meta_ads",
          entityType: "client_meta",
          entityId: clientId,
          diff: { skippedCooldown: res.skippedCooldown, succeeded: (res as { succeeded?: number }).succeeded ?? null },
        });
        return { ok: true, data: res };
      }

      case "get_client_store_orders": {
        const clientId = assertUuid(args.clientId, "clientId");
        const client = await ensureAccessibleClient(db, ctx, clientId);
        return { ok: true, data: await handleGetClientStoreOrders(db, client, args) };
      }

      case "refresh_client_instagram_organic": {
        const clientId = assertUuid(args.clientId, "clientId");
        const client = await ensureAccessibleClient(db, ctx, clientId);
        const res = await handleRefreshClientInstagramOrganic(db, client, args);
        await logMcpAudit(db, ctx, {
          section: "clients",
          action: "refrescó Instagram orgánico",
          target: String(client.name),
          toolName: "refresh_client_instagram_organic",
          entityType: "client_instagram",
          entityId: clientId,
          diff: { skippedCooldown: res.skippedCooldown },
        });
        return { ok: true, data: res };
      }

      case "refresh_client_competitor": {
        const clientId = assertUuid(args.clientId, "clientId");
        const client = await ensureAccessibleClient(db, ctx, clientId);
        const res = await handleRefreshClientCompetitor(db, client, args);
        await logMcpAudit(db, ctx, {
          section: "clients",
          action: "refrescó competencia",
          target: String(client.name),
          toolName: "refresh_client_competitor",
          entityType: "client_competitor",
          entityId: clientId,
        });
        return { ok: true, data: res };
      }

      case "get_team_overview":
        return { ok: true, data: await handleGetTeamOverview(db, ctx) };
      case "get_audit_log":
        return { ok: true, data: await handleGetAuditLog(db, ctx, args) };
      case "read_team_chats":
        return { ok: true, data: await handleReadTeamChats(db, ctx, args) };

      case "estimate_client_ecommerce_ticket": {
        const clientId = assertUuid(args.clientId, "clientId");
        const client = await ensureAccessibleClient(db, ctx, clientId);
        return {
          ok: true,
          data: await handleEstimateClientEcommerceTicket(db, client, args, {
            canPersist: canWriteClients,
          }),
        };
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
        await logMcpAudit(db, ctx, {
          section: "skills",
          action: "guardó skill",
          target: skill.slug,
          toolName: "save_my_skill",
          entityType: "skill",
          entityId: skill.id,
          diff: { shared },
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
        await logMcpAudit(db, ctx, {
          section: "skills",
          action: "clonó skill",
          target: skill.slug,
          toolName: "clone_skill",
          entityType: "skill",
          entityId: skill.id,
        });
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
        await logMcpAudit(db, ctx, {
          section: "skills",
          action: "compartió skill",
          target: existing.slug,
          toolName: "share_skill_to_channel",
          entityType: "skill",
          entityId: existing.id,
        });
        return { ok: true, data: { message, uri, slug: existing.slug } };
      }

      case "delete_my_skill": {
        const slugOrId = asString(args.slugOrId, 80);
        if (!slugOrId) throw new Error("slugOrId es obligatorio.");
        const deleted = await deleteUserSkill(db, ctx.userId, ctx.flavorId, slugOrId);
        await logMcpAudit(db, ctx, {
          section: "skills",
          action: "eliminó skill",
          target: slugOrId,
          toolName: "delete_my_skill",
          entityType: "skill",
        });
        return { ok: true, data: { deleted, target: slugOrId } };
      }

      default:
        return { ok: false, error: `Herramienta no implementada: ${toolName}` };
    }
    })();
    return finalize(result);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error ejecutando tool MCP.",
    };
  }
}
