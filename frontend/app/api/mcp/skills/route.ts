import { NextRequest, NextResponse } from "next/server";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import {
  cloneSharedSkillToMine,
  deleteUserSkill,
  getUserSkillBySlug,
  getUserSkillResourceUri,
  listTeamSharedSkills,
  listUserSkills,
  setUserSkillShared,
  upsertUserSkill,
} from "@/lib/mcp/userSkills";

async function resolveOwnerName(
  db: Awaited<ReturnType<typeof metaFlavorMemberSession>>["db"],
  uid: string,
): Promise<string> {
  const { data } = await db
    .from("profiles")
    .select("display_name, username, email")
    .eq("id", uid)
    .maybeSingle();
  return (
    String(data?.display_name ?? "").trim() ||
    String(data?.username ?? "").trim() ||
    String(data?.email ?? "").split("@")[0] ||
    "Usuario"
  );
}

/** Lista las skills propias del usuario + skills compartidas del equipo en el flavor activo. */
export async function GET() {
  try {
    const { db, uid, flavor } = await metaFlavorMemberSession();
    const [mySkills, sharedSkills] = await Promise.all([
      listUserSkills(db, uid, flavor),
      listTeamSharedSkills(db, uid, flavor),
    ]);
    return NextResponse.json({ ok: true, flavor, mySkills, sharedSkills, skills: mySkills });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    }
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "Error inesperado" },
      { status: 500 },
    );
  }
}

/** Crea/actualiza una skill propia, clona una compartida o la publica en el canal de agentes. */
export async function POST(request: NextRequest) {
  try {
    const { db, uid, flavor } = await metaFlavorMemberSession();
    const ownerName = await resolveOwnerName(db, uid);
    const body = (await request.json().catch(() => ({}))) as {
      action?: "save" | "clone" | "share_to_channel";
      sourceId?: string;
      targetSlug?: string;
      slug?: string;
      name?: string;
      description?: string;
      category?: string;
      body?: string;
      tools?: string[];
      shared?: boolean;
      active?: boolean;
    };

    if (body.action === "clone") {
      if (!body.sourceId) {
        return NextResponse.json({ ok: false, error: "Falta sourceId." }, { status: 400 });
      }
      const skill = await cloneSharedSkillToMine(
        db,
        uid,
        ownerName,
        flavor,
        body.sourceId,
        body.targetSlug,
      );
      return NextResponse.json({ ok: true, skill });
    }

    if (body.action === "share_to_channel") {
      const slug = typeof body.slug === "string" ? body.slug : "";
      const existing = await getUserSkillBySlug(db, uid, flavor, slug);
      if (!existing) {
        return NextResponse.json({ ok: false, error: "Skill no encontrada." }, { status: 404 });
      }
      if (!existing.shared) {
        await setUserSkillShared(db, uid, flavor, existing.id, true);
      }
      const uri = getUserSkillResourceUri(existing.slug, true);
      const msgBody = [
        `Skill compartida: **${existing.name}** (\`${existing.slug}\`)`,
        existing.description ? existing.description : null,
        `Leer: \`${uri}\` · Clonar: \`clone_skill({ slugOrId: "${existing.slug}" })\``,
      ]
        .filter(Boolean)
        .join("\n");

      const { data: msg, error } = await db
        .from("agent_workspace_messages")
        .insert({
          flavor_id: flavor,
          from_user_id: uid,
          from_agent_badge: `${ownerName} · Centro IA`,
          kind: "status",
          status: "open",
          body: msgBody,
        })
        .select("id")
        .single();
      if (error) {
        return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true, messageId: msg.id, uri });
    }

    const skill = await upsertUserSkill(db, uid, flavor, {
      slug: typeof body.slug === "string" ? body.slug : "",
      name: typeof body.name === "string" ? body.name : "",
      ownerName,
      description: typeof body.description === "string" ? body.description : "",
      category: typeof body.category === "string" ? body.category : "custom",
      body: typeof body.body === "string" ? body.body : "",
      tools: Array.isArray(body.tools) ? body.tools : [],
      shared: Boolean(body.shared),
      active: body.active,
    });

    return NextResponse.json({ ok: true, skill });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    }
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "Error inesperado" },
      { status: 400 },
    );
  }
}

/** Alterna visibilidad compartida de una skill propia. */
export async function PATCH(request: NextRequest) {
  try {
    const { db, uid, flavor } = await metaFlavorMemberSession();
    const body = (await request.json().catch(() => ({}))) as {
      id?: string;
      shared?: boolean;
    };
    if (!body.id || typeof body.shared !== "boolean") {
      return NextResponse.json({ ok: false, error: "Faltan id o shared." }, { status: 400 });
    }
    const skill = await setUserSkillShared(db, uid, flavor, body.id, body.shared);
    if (!skill) {
      return NextResponse.json({ ok: false, error: "Skill no encontrada." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, skill });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    }
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "Error inesperado" },
      { status: 500 },
    );
  }
}

/** Elimina una skill MCP personal propia. */
export async function DELETE(request: NextRequest) {
  try {
    const { db, uid, flavor } = await metaFlavorMemberSession();
    const id = request.nextUrl.searchParams.get("id")?.trim() ?? "";
    const slug = request.nextUrl.searchParams.get("slug")?.trim() ?? "";
    const target = id || slug;
    if (!target) {
      return NextResponse.json({ ok: false, error: "Falta id o slug." }, { status: 400 });
    }
    await deleteUserSkill(db, uid, flavor, target);
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    }
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "Error inesperado" },
      { status: 500 },
    );
  }
}
