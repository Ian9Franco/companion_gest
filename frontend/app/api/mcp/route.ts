import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  authenticateMcpToken,
  extractBearerToken,
  hasMcpScope,
} from "@/lib/mcp/agentKeys";
import { checkMcpRateLimit } from "@/lib/mcp/rateLimit";
import { MCP_TOOLS } from "@/lib/mcp/toolDefinitions";
import { executeMcpTool } from "@/lib/mcp/toolHandlers";
import {
  MCP_AGENT_SKILLS,
  SKILL_RESOURCE_PREFIX,
  buildMcpPromptMessages,
  buildMcpServerInstructions,
  formatSkillMarkdown,
  getMcpSkillById,
  getMcpSkillResourceUri,
} from "@/lib/mcp/agentSkills";
import {
  SHARED_SKILL_RESOURCE_PREFIX,
  USER_SKILL_RESOURCE_PREFIX,
  formatUserSkillMarkdown,
  getSharedSkillBySlugOrId,
  getUserSkillBySlug,
  getUserSkillResourceUri,
  listTeamSharedSkills,
  listUserSkills,
} from "@/lib/mcp/userSkills";

type JsonRpcRequest = {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
};

const SERVER_INFO = {
  name: "companion-gest-mcp",
  version: "1.0.0",
};

function rpcOk(id: string | number | null | undefined, result: unknown) {
  return NextResponse.json({ jsonrpc: "2.0", id: id ?? null, result });
}

function rpcErr(
  id: string | number | null | undefined,
  code: number,
  message: string,
  status = 200,
) {
  return NextResponse.json(
    { jsonrpc: "2.0", id: id ?? null, error: { code, message } },
    { status },
  );
}

/** Healthcheck / info pública del endpoint MCP (no expone datos ni tokens). */
export async function GET() {
  return NextResponse.json({
    ok: true,
    server: SERVER_INFO.name,
    version: SERVER_INFO.version,
    protocol: "MCP Streamable HTTP (JSON-RPC 2.0)",
    auth: "Authorization: Bearer cgm_<token>",
    toolsCount: MCP_TOOLS.length,
    skillsCount: MCP_AGENT_SKILLS.length,
  });
}

/**
 * Endpoint MCP Streamable HTTP (`POST /api/mcp`).
 * Compatible con Antigravity, Cursor, Claude Code/Desktop, Grok y cualquier cliente MCP.
 */
export async function POST(request: NextRequest) {
  const db = getSupabaseAdminClient();
  if (!db) {
    return rpcErr(null, -32000, "Supabase no está configurado en el servidor.", 503);
  }

  const rawToken = extractBearerToken(request.headers.get("authorization"));
  const ctx = await authenticateMcpToken(db, rawToken);
  if (!ctx) {
    return rpcErr(
      null,
      -32001,
      "Token MCP inválido, revocado o ausente. Usá Authorization: Bearer cgm_...",
      401,
    );
  }

  const rate = await checkMcpRateLimit(db, ctx.keyId);
  if (!rate.allowed) {
    const retrySec = rate.resetAt
      ? Math.max(1, Math.ceil((Date.parse(rate.resetAt) - Date.now()) / 1000))
      : 60;
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: {
          code: -32029,
          message: `Límite de solicitudes excedido para este token MCP. Reintentá en ${retrySec}s.`,
        },
      },
      { status: 429, headers: { "Retry-After": String(retrySec) } },
    );
  }

  let body: JsonRpcRequest;
  try {
    body = (await request.json()) as JsonRpcRequest;
  } catch {
    return rpcErr(null, -32700, "JSON inválido.", 400);
  }

  const { id, method, params } = body;
  if (!method || typeof method !== "string") {
    return rpcErr(id, -32600, "Falta el campo method.", 400);
  }

  if (method === "initialize") {
    return rpcOk(id, {
      protocolVersion: "2024-11-05",
      serverInfo: SERVER_INFO,
      capabilities: {
        tools: { listChanged: false },
        prompts: { listChanged: false },
        resources: { listChanged: false },
      },
      instructions: buildMcpServerInstructions(ctx),
    });
  }

  if (method === "notifications/initialized") {
    return new NextResponse(null, { status: 204 });
  }

  if (method === "ping") {
    return rpcOk(id, {});
  }

  if (method === "tools/list") {
    const allowedTools = MCP_TOOLS.filter((t) => hasMcpScope(ctx, t.requiredScope)).map(
      (t) => ({
        name: t.name,
        description: t.description,
        inputSchema: t.inputSchema,
      }),
    );
    return rpcOk(id, { tools: allowedTools });
  }

  if (method === "tools/call") {
    const toolName = typeof params?.name === "string" ? params.name : "";
    const toolArgs =
      params?.arguments && typeof params.arguments === "object"
        ? (params.arguments as Record<string, unknown>)
        : {};
    if (!toolName) {
      return rpcErr(id, -32602, "Falta params.name.", 400);
    }

    const result = await executeMcpTool(db, ctx, toolName, toolArgs);
    if (!result.ok) {
      return rpcOk(id, {
        isError: true,
        content: [{ type: "text", text: result.error }],
      });
    }
    return rpcOk(id, {
      content: [{ type: "text", text: JSON.stringify(result.data, null, 2) }],
    });
  }

  if (method === "prompts/list") {
    const [personal, shared] = await Promise.all([
      listUserSkills(db, ctx.userId, ctx.flavorId, { onlyActive: true }),
      listTeamSharedSkills(db, ctx.userId, ctx.flavorId),
    ]);
    return rpcOk(id, {
      prompts: [
        ...MCP_AGENT_SKILLS.map((s) => ({
          name: s.id,
          description: s.description,
          arguments: s.arguments,
        })),
        ...personal.map((s) => ({
          name: s.slug,
          description: `[Personal] ${s.description || s.name}`,
          arguments: s.arguments,
        })),
        ...shared.map((s) => ({
          name: s.slug,
          description: `[Equipo${s.ownerName ? ` · ${s.ownerName}` : ""}] ${s.description || s.name}`,
          arguments: s.arguments,
        })),
      ],
    });
  }

  if (method === "prompts/get") {
    const promptName = typeof params?.name === "string" ? params.name : "";
    const promptArgs =
      params?.arguments && typeof params.arguments === "object"
        ? (params.arguments as Record<string, unknown>)
        : {};
    const builtIn = getMcpSkillById(promptName);
    if (builtIn) {
      return rpcOk(id, {
        description: builtIn.description,
        messages: buildMcpPromptMessages(builtIn, promptArgs),
      });
    }
    const personal = await getUserSkillBySlug(db, ctx.userId, ctx.flavorId, promptName);
    const resolved =
      personal && personal.active
        ? personal
        : await getSharedSkillBySlugOrId(db, ctx.flavorId, promptName);

    if (resolved) {
      const prefix =
        resolved.userId === ctx.userId
          ? "[Personal]"
          : `[Equipo${resolved.ownerName ? ` · ${resolved.ownerName}` : ""}]`;
      return rpcOk(id, {
        description: `${prefix} ${resolved.description || resolved.name}`,
        messages: buildMcpPromptMessages(
          {
            id: resolved.slug,
            name: resolved.name,
            category: resolved.category === "custom" ? "operations" : resolved.category,
            description: resolved.description,
            arguments: resolved.arguments,
            tools: resolved.tools,
            body: resolved.body,
          },
          promptArgs,
        ),
      });
    }
    return rpcErr(id, -32602, `Skill/prompt desconocido: ${promptName}`, 404);
  }

  if (method === "resources/list") {
    const [personal, shared] = await Promise.all([
      listUserSkills(db, ctx.userId, ctx.flavorId, { onlyActive: true }),
      listTeamSharedSkills(db, ctx.userId, ctx.flavorId),
    ]);
    return rpcOk(id, {
      resources: [
        ...MCP_AGENT_SKILLS.map((s) => ({
          uri: getMcpSkillResourceUri(s.id),
          name: s.name,
          description: s.description,
          mimeType: "text/markdown",
        })),
        ...personal.map((s) => ({
          uri: getUserSkillResourceUri(s.slug, false),
          name: `${s.name} (Personal)`,
          description: s.description || "Skill personal privada",
          mimeType: "text/markdown",
        })),
        ...shared.map((s) => ({
          uri: getUserSkillResourceUri(s.slug, true),
          name: `${s.name} (Equipo${s.ownerName ? ` · ${s.ownerName}` : ""})`,
          description: s.description || "Skill compartida del equipo",
          mimeType: "text/markdown",
        })),
      ],
    });
  }

  if (method === "resources/read") {
    const uri = typeof params?.uri === "string" ? params.uri : "";
    if (uri.startsWith(SKILL_RESOURCE_PREFIX)) {
      const skillId = uri.slice(SKILL_RESOURCE_PREFIX.length);
      const skill = getMcpSkillById(skillId);
      if (!skill) {
        return rpcErr(id, -32602, `Skill no encontrada: ${skillId}`, 404);
      }
      return rpcOk(id, {
        contents: [{ uri, mimeType: "text/markdown", text: formatSkillMarkdown(skill) }],
      });
    }
    if (uri.startsWith(USER_SKILL_RESOURCE_PREFIX)) {
      const slug = uri.slice(USER_SKILL_RESOURCE_PREFIX.length);
      const personal = await getUserSkillBySlug(db, ctx.userId, ctx.flavorId, slug);
      if (!personal || !personal.active) {
        return rpcErr(id, -32602, `Skill personal no encontrada: ${slug}`, 404);
      }
      return rpcOk(id, {
        contents: [{ uri, mimeType: "text/markdown", text: formatUserSkillMarkdown(personal) }],
      });
    }
    if (uri.startsWith(SHARED_SKILL_RESOURCE_PREFIX)) {
      const slug = uri.slice(SHARED_SKILL_RESOURCE_PREFIX.length);
      const shared = await getSharedSkillBySlugOrId(db, ctx.flavorId, slug);
      if (!shared) {
        return rpcErr(id, -32602, `Skill compartida no encontrada: ${slug}`, 404);
      }
      return rpcOk(id, {
        contents: [{ uri, mimeType: "text/markdown", text: formatUserSkillMarkdown(shared) }],
      });
    }
    return rpcErr(id, -32602, `Recurso no encontrado: ${uri}`, 404);
  }

  return rpcErr(id, -32601, `Método no soportado: ${method}`, 404);
}
