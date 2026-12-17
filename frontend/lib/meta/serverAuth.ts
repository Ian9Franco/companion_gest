import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { DriveError, ensure } from "@/lib/drive/server";
import { assertSupabaseRow } from "@/lib/supabase/query";

export type MetaSession = {
  db: NonNullable<ReturnType<typeof getSupabaseAdminClient>>;
  supabase: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>;
  uid: string;
  flavor: string;
};

async function baseSession(): Promise<MetaSession> {
  const supabase = await createSupabaseServerClient();
  const db = getSupabaseAdminClient();
  ensure(supabase && db, "Falta configurar Supabase en el servidor.", 503);
  const user = (await supabase.auth.getUser()).data.user;
  ensure(user, "Iniciá sesión en Companion.", 401);

  const profile = assertSupabaseRow(
    await db
      .from("profiles")
      .select("approval_status,active_flavor_id,flavor_id")
      .eq("id", user.id)
      .single(),
    "No se encontró tu perfil en Supabase.",
  );
  ensure(profile?.approval_status === "approved");
  const flavor: string = profile.active_flavor_id || profile.flavor_id;

  return { db, supabase, uid: user.id, flavor };
}

/** Approved member with service-role DB access (for server routes). */
export async function metaSession(): Promise<MetaSession> {
  return baseSession();
}

/** Approved flavor member (any role) — manual Meta sync and linked-client reads. */
export async function metaFlavorMemberSession(): Promise<MetaSession> {
  const session = await baseSession();
  const membership = assertSupabaseRow(
    await session.db
      .from("user_flavors")
      .select("user_id")
      .eq("user_id", session.uid)
      .eq("flavor_id", session.flavor)
      .maybeSingle(),
    "No se pudo verificar membresía de agencia.",
  );
  ensure(membership, "No tenés acceso a esta agencia.", 403);
  return session;
}

export async function metaAdminSession(): Promise<MetaSession> {
  const session = await baseSession();
  const isAdmin = assertSupabaseRow(
    await session.supabase.rpc("is_flavor_admin", { p_flavor: session.flavor }),
    "No se pudo verificar permisos de administrador (is_flavor_admin).",
  );
  ensure(isAdmin, "Solo administradores pueden gestionar cuentas de Meta Ads.", 403);
  return session;
}

export { DriveError };