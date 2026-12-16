import { NextRequest, NextResponse } from "next/server";
import { normalizeActId } from "@/lib/meta/graph";
import { DriveError, metaAdminSession, metaSession } from "@/lib/meta/serverAuth";

type Ctx = { params: Promise<{ clientId: string }> };

export async function GET(_request: NextRequest, ctx: Ctx) {
  const { clientId } = await ctx.params;
  try {
    const { supabase, flavor } = await metaSession();
    const { data: client, error: clientErr } = await supabase
      .from("clients")
      .select("id, flavor_id")
      .eq("id", clientId)
      .maybeSingle();
    if (clientErr || !client || client.flavor_id !== flavor) {
      return NextResponse.json({ error: "Cliente no encontrado" }, { status: 404 });
    }

    const { data, error } = await supabase
      .from("client_ad_account_links")
      .select("*")
      .eq("client_id", clientId)
      .order("created_at", { ascending: true });
    if (error) throw error;
    return NextResponse.json({ links: data ?? [] });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    return NextResponse.json({ error: "No se pudieron cargar vínculos" }, { status: 500 });
  }
}

type PostBody = {
  externalAccountId?: string;
  name?: string;
  source?: string;
};

export async function POST(request: NextRequest, ctx: Ctx) {
  const { clientId } = await ctx.params;
  try {
    const { db, supabase, uid, flavor } = await metaAdminSession();
    const body = (await request.json().catch(() => ({}))) as PostBody;
    const source = body.source === "meta" ? "meta" : "meta";
    const externalAccountId = normalizeActId(String(body.externalAccountId || ""));
    if (!/^act_[0-9]+$/.test(externalAccountId)) {
      return NextResponse.json(
        { error: "ID inválido. Usá el formato act_1234567890." },
        { status: 400 },
      );
    }

    const { data: client, error: clientErr } = await supabase
      .from("clients")
      .select("id, flavor_id, name")
      .eq("id", clientId)
      .maybeSingle();
    if (clientErr || !client || client.flavor_id !== flavor) {
      return NextResponse.json({ error: "Cliente no encontrado" }, { status: 404 });
    }

    const name = (body.name || "").trim() || client.name || externalAccountId;
    const { data, error } = await db
      .from("client_ad_account_links")
      .insert({
        client_id: clientId,
        flavor_id: flavor,
        source,
        external_account_id: externalAccountId,
        name,
        created_by: uid,
      })
      .select()
      .single();
    if (error) {
      if (error.code === "23505") {
        return NextResponse.json({ error: "Esa cuenta ya está vinculada a este cliente." }, { status: 409 });
      }
      throw error;
    }
    return NextResponse.json({ link: data }, { status: 201 });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    return NextResponse.json({ error: "No se pudo vincular la cuenta" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, ctx: Ctx) {
  const { clientId } = await ctx.params;
  try {
    const { db, flavor } = await metaAdminSession();
    const body = (await request.json().catch(() => ({}))) as {
      linkId?: string;
      active?: boolean;
      name?: string;
    };
    if (!body.linkId) {
      return NextResponse.json({ error: "linkId requerido" }, { status: 400 });
    }

    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (typeof body.active === "boolean") patch.active = body.active;
    if (typeof body.name === "string") patch.name = body.name.trim();

    const { data, error } = await db
      .from("client_ad_account_links")
      .update(patch)
      .eq("id", body.linkId)
      .eq("client_id", clientId)
      .eq("flavor_id", flavor)
      .select()
      .maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Vínculo no encontrado" }, { status: 404 });
    return NextResponse.json({ link: data });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    return NextResponse.json({ error: "No se pudo actualizar" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, ctx: Ctx) {
  const { clientId } = await ctx.params;
  try {
    const { db, flavor } = await metaAdminSession();
    const linkId = request.nextUrl.searchParams.get("linkId");
    if (!linkId) {
      return NextResponse.json({ error: "linkId requerido" }, { status: 400 });
    }
    const { error } = await db
      .from("client_ad_account_links")
      .delete()
      .eq("id", linkId)
      .eq("client_id", clientId)
      .eq("flavor_id", flavor);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    return NextResponse.json({ error: "No se pudo eliminar" }, { status: 500 });
  }
}