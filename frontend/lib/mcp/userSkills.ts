import type { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseSchemaCacheMiss } from "@/lib/meta/supabaseSchema";
import { getMcpSkillById, type McpSkillArgument, type McpSkillCategory } from "./agentSkills";

type AdminDb = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

export const USER_SKILL_RESOURCE_PREFIX = "companion://my-skills/";
export const SHARED_SKILL_RESOURCE_PREFIX = "companion://shared-skills/";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface UserMcpSkill {
  id: string;
  userId: string;
  flavorId: string;
  ownerName: string;
  slug: string;
  name: string;
  description: string;
  category: McpSkillCategory | "custom";
  body: string;
  tools: string[];
  arguments: McpSkillArgument[];
  shared: boolean;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type SaveUserSkillInput = {
  slug: string;
  name: string;
  ownerName?: string;
  description?: string;
  category?: string;
  body: string;
  tools?: string[];
  arguments?: unknown;
  shared?: boolean;
  active?: boolean;
};

export function normalizeSkillSlug(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63);
}

function mapUserSkillRow(row: Record<string, unknown>): UserMcpSkill {
  const rawArgs = Array.isArray(row.arguments) ? row.arguments : [];
  const args: McpSkillArgument[] = rawArgs
    .filter((a) => a && typeof a === "object" && typeof (a as { name?: unknown }).name === "string")
    .map((a) => {
      const obj = a as Record<string, unknown>;
      return {
        name: String(obj.name).trim(),
        description: String(obj.description ?? "").trim(),
        required: Boolean(obj.required),
      };
    });

  const catRaw = String(row.category ?? "custom");
  const category =
    catRaw === "performance" || catRaw === "operations" || catRaw === "growth"
      ? catRaw
      : "custom";

  return {
    id: String(row.id),
    userId: String(row.user_id),
    flavorId: String(row.flavor_id),
    ownerName: String(row.owner_name ?? "").trim(),
    slug: String(row.slug),
    name: String(row.name ?? row.slug),
    description: String(row.description ?? ""),
    category,
    body: String(row.body ?? ""),
    tools: Array.isArray(row.tools) ? row.tools.filter((t): t is string => typeof t === "string") : [],
    arguments: args,
    shared: Boolean(row.shared),
    active: row.active !== false,
    createdAt: String(row.created_at ?? ""),
    updatedAt: String(row.updated_at ?? ""),
  };
}

export function getUserSkillResourceUri(slug: string, shared = false): string {
  return `${shared ? SHARED_SKILL_RESOURCE_PREFIX : USER_SKILL_RESOURCE_PREFIX}${slug}`;
}

export function formatUserSkillMarkdown(skill: UserMcpSkill): string {
  const scopeLabel = skill.shared
    ? `team_shared${skill.ownerName ? ` (autor: ${skill.ownerName})` : ""}`
    : "personal";
  return [
    "---",
    `name: ${skill.slug}`,
    `description: "${skill.description.replaceAll('"', '\\"')}"`,
    `category: ${skill.category}`,
    `scope: ${scopeLabel}`,
    "---",
    "",
    skill.body,
    ...(skill.tools.length > 0
      ? ["", "## Tools MCP sugeridas", skill.tools.map((t) => `- \`${t}\``).join("\n")]
      : []),
    "",
  ].join("\n");
}

export async function listUserSkills(
  db: AdminDb,
  userId: string,
  flavorId: string,
  options: { onlyActive?: boolean } = {},
): Promise<UserMcpSkill[]> {
  let query = db
    .from("mcp_user_skills")
    .select("*")
    .eq("user_id", userId)
    .eq("flavor_id", flavorId)
    .order("updated_at", { ascending: false });

  if (options.onlyActive) query = query.eq("active", true);
  const { data, error } = await query;
  if (error) {
    if (isSupabaseSchemaCacheMiss(error)) return [];
    throw new Error(error.message);
  }
  return (data ?? []).map((r) => mapUserSkillRow(r as Record<string, unknown>));
}

export async function listTeamSharedSkills(
  db: AdminDb,
  currentUserId: string,
  flavorId: string,
): Promise<UserMcpSkill[]> {
  const { data, error } = await db
    .from("mcp_user_skills")
    .select("*")
    .eq("flavor_id", flavorId)
    .eq("shared", true)
    .eq("active", true)
    .neq("user_id", currentUserId)
    .order("updated_at", { ascending: false });

  if (error) {
    if (isSupabaseSchemaCacheMiss(error)) return [];
    throw new Error(error.message);
  }
  return (data ?? []).map((r) => mapUserSkillRow(r as Record<string, unknown>));
}

export async function getUserSkillBySlug(
  db: AdminDb,
  userId: string,
  flavorId: string,
  slug: string,
): Promise<UserMcpSkill | null> {
  const clean = normalizeSkillSlug(slug);
  if (!clean) return null;
  const { data, error } = await db
    .from("mcp_user_skills")
    .select("*")
    .eq("user_id", userId)
    .eq("flavor_id", flavorId)
    .eq("slug", clean)
    .maybeSingle();

  if (error) {
    if (isSupabaseSchemaCacheMiss(error)) return null;
    throw new Error(error.message);
  }
  return data ? mapUserSkillRow(data as Record<string, unknown>) : null;
}

export async function getSharedSkillBySlugOrId(
  db: AdminDb,
  flavorId: string,
  slugOrId: string,
): Promise<UserMcpSkill | null> {
  const value = slugOrId.trim();
  if (!value) return null;
  let query = db
    .from("mcp_user_skills")
    .select("*")
    .eq("flavor_id", flavorId)
    .eq("shared", true)
    .eq("active", true);

  query = UUID_RE.test(value)
    ? query.eq("id", value)
    : query.eq("slug", normalizeSkillSlug(value));

  const { data, error } = await query.limit(1).maybeSingle();
  if (error) {
    if (isSupabaseSchemaCacheMiss(error)) return null;
    throw new Error(error.message);
  }
  return data ? mapUserSkillRow(data as Record<string, unknown>) : null;
}

export async function upsertUserSkill(
  db: AdminDb,
  userId: string,
  flavorId: string,
  input: SaveUserSkillInput,
): Promise<UserMcpSkill> {
  const slug = normalizeSkillSlug(input.slug || input.name);
  if (!/^[a-z0-9][a-z0-9_-]{1,62}$/.test(slug)) {
    throw new Error("El identificador (slug) debe tener entre 2 y 63 caracteres (a-z, 0-9, - o _).");
  }
  if (getMcpSkillById(slug)) {
    throw new Error(`El slug "${slug}" ya pertenece a una skill base del sistema. Elegí otro nombre.`);
  }
  const name = input.name.trim().slice(0, 100);
  const body = input.body.trim().slice(0, 20000);
  if (!name || !body) throw new Error("name y body son obligatorios.");

  const description = (input.description ?? "").trim().slice(0, 300);
  const catRaw = (input.category ?? "custom").trim();
  const category =
    catRaw === "performance" || catRaw === "operations" || catRaw === "growth"
      ? catRaw
      : "custom";
  const tools = Array.isArray(input.tools)
    ? input.tools.filter((t): t is string => typeof t === "string" && t.trim() !== "").slice(0, 20)
    : [];
  const args = Array.isArray(input.arguments) ? input.arguments.slice(0, 10) : [];

  const { data, error } = await db
    .from("mcp_user_skills")
    .upsert(
      {
        user_id: userId,
        flavor_id: flavorId,
        owner_name: (input.ownerName ?? "").trim().slice(0, 80),
        slug,
        name,
        description,
        category,
        body,
        tools,
        arguments: args,
        shared: Boolean(input.shared),
        active: input.active !== false,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,flavor_id,slug" },
    )
    .select("*")
    .single();

  if (error) {
    if (isSupabaseSchemaCacheMiss(error)) {
      throw new Error(
        "Falta aplicar la migración supabase/migrations/20261231033000_mcp_user_skills.sql en Supabase.",
      );
    }
    throw new Error(error.message);
  }
  return mapUserSkillRow(data as Record<string, unknown>);
}

export async function setUserSkillShared(
  db: AdminDb,
  userId: string,
  flavorId: string,
  idOrSlug: string,
  shared: boolean,
): Promise<UserMcpSkill | null> {
  const value = idOrSlug.trim();
  if (!value) return null;
  let query = db
    .from("mcp_user_skills")
    .update({ shared, updated_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("flavor_id", flavorId);

  query = UUID_RE.test(value)
    ? query.eq("id", value)
    : query.eq("slug", normalizeSkillSlug(value));

  const { data, error } = await query.select("*").maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapUserSkillRow(data as Record<string, unknown>) : null;
}

export async function cloneSharedSkillToMine(
  db: AdminDb,
  userId: string,
  ownerName: string,
  flavorId: string,
  sourceSlugOrId: string,
  targetSlug?: string,
): Promise<UserMcpSkill> {
  const source =
    (await getSharedSkillBySlugOrId(db, flavorId, sourceSlugOrId)) ??
    (await getUserSkillBySlug(db, userId, flavorId, sourceSlugOrId));

  if (!source) {
    throw new Error("Skill compartida no encontrada en esta agencia.");
  }

  const desiredSlug = normalizeSkillSlug(targetSlug || `${source.slug}`);
  return upsertUserSkill(db, userId, flavorId, {
    slug: desiredSlug,
    name: source.name,
    ownerName,
    description: source.description,
    category: source.category,
    body: source.body,
    tools: source.tools,
    arguments: source.arguments,
    shared: false,
    active: true,
  });
}

export async function deleteUserSkill(
  db: AdminDb,
  userId: string,
  flavorId: string,
  slugOrId: string,
): Promise<boolean> {
  const value = slugOrId.trim();
  if (!value) return false;
  let query = db
    .from("mcp_user_skills")
    .delete()
    .eq("user_id", userId)
    .eq("flavor_id", flavorId);

  query = UUID_RE.test(value)
    ? query.eq("id", value)
    : query.eq("slug", normalizeSkillSlug(value));

  const { error, count } = await query.select("id");
  if (error) {
    if (isSupabaseSchemaCacheMiss(error)) return false;
    throw new Error(error.message);
  }
  return (count ?? 1) > 0;
}
