import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  authenticateMcpToken,
  extractBearerToken,
  hasMcpScope,
} from "@/lib/mcp/agentKeys";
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
    return rpcOk(id, {
      prompts: MCP_AGENT_SKILLS.map((s) => ({
        name: s.id,
        description: s.description,
        arguments: s.arguments,
      })),
    });
  }

  if (method === "prompts/get") {
    const promptName = typeof params?.name === "string" ? params.name : "";
    const skill = getMcpSkillById(promptName);
    if (!skill) {
      return rpcErr(id, -32602, `Skill/prompt desconocido: ${promptName}`, 404);
    }
    const promptArgs =
      params?.arguments && typeof params.arguments === "object"
        ? (params.arguments as Record<string, unknown>)
        : {};
    return rpcOk(id, {
      description: skill.description,
      messages: buildMcpPromptMessages(skill, promptArgs),
    });
  }

  if (method === "resources/list") {
    return rpcOk(id, {
      resources: MCP_AGENT_SKILLS.map((s) => ({
        uri: getMcpSkillResourceUri(s.id),
        name: s.name,
        description: s.description,
        mimeType: "text/markdown",
      })),
    });
  }

  if (method === "resources/read") {
    const uri = typeof params?.uri === "string" ? params.uri : "";
    if (!uri.startsWith(SKILL_RESOURCE_PREFIX)) {
      return rpcErr(id, -32602, `Recurso no encontrado: ${uri}`, 404);
    }
    const skillId = uri.slice(SKILL_RESOURCE_PREFIX.length);
    const skill = getMcpSkillById(skillId);
    if (!skill) {
      return rpcErr(id, -32602, `Skill no encontrada: ${skillId}`, 404);
    }
    return rpcOk(id, {
      contents: [
        {
          uri,
          mimeType: "text/markdown",
          text: formatSkillMarkdown(skill),
        },
      ],
    });
  }

  return rpcErr(id, -32601, `Método no soportado: ${method}`, 404);
}
