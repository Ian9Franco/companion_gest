import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { DriveError, ensure, result } from "@/lib/drive/server";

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

  const profile = result(
    await db
      .from("profiles")
      .select("approval_status,active_flavor_id,flavor_id")
      .eq("id", user.id)
      .single(),
  );
  ensure(profile?.approval_status === "approved");
  const flavor: string = profile.active_flavor_id || profile.flavor_id;

  return { db, supabase, uid: user.id, flavor };
}

/** Approved member with service-role DB access (for server routes). */
export async function metaSession(): Promise<MetaSession> {
  return baseSession();
}

export async function metaAdminSession(): Promise<MetaSession> {
  const session = await baseSession();
  const isAdmin = result(
    await session.db.rpc("is_flavor_admin", { p_flavor: session.flavor }),
  );
  ensure(isAdmin, "Solo administradores pueden gestionar cuentas de Meta Ads.", 403);
  return session;
}

export { DriveError };