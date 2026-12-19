import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { folderType } from "@/lib/teamDrive";

export class DriveError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export function ensure(test: unknown, message = "Acceso no autorizado.", status = 403): asserts test {
  if (!test) throw new DriveError(message, status);
}
export function result<T>({ data, error }: { data: T; error: { message: string } | null }) {
  if (error)
    throw new DriveError(
      error.message.includes("drive_budget_exceeded")
        ? "La operación supera el límite de este flavor."
        : "No se pudo consultar Drive en Supabase. Revisá la migración y los permisos.",
      503,
    );
  return data;
}

export const client = process.env.DRIVE_CLIENT_ID?.trim();
const secret = process.env.DRIVE_CLIENT_SECRET?.trim();
const key = Buffer.from(process.env.DRIVE_ENCRYPTION_KEY ?? "", "base64");
const scope = "https://www.googleapis.com/auth/drive.file";
export const origin = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, "");
const callback = origin + "/api/drive";
export const pickerKey = process.env.DRIVE_PICKER_API_KEY?.trim();
export const configured = !!(origin && client && secret && key.length === 32);
const api = "https://www.googleapis.com/drive/v3/";
const cookieName = "companion_drive_state";

export function seal(value: string, context: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(context));
  const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url");
}
export function unseal(value: string, context: string) {
  const data = Buffer.from(value, "base64url");
  const cipher = createDecipheriv("aes-256-gcm", key, data.subarray(0, 12));
  cipher.setAAD(Buffer.from(context));
  cipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]).toString();
}

export async function session() {
  ensure(configured, "Falta configurar OAuth de Google en el servidor.", 503);
  const supabase = await createSupabaseServerClient();
  const db = getSupabaseAdminClient();
  ensure(db && supabase, "Falta configurar Supabase en el servidor.", 503);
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
  ensure(
    result(
      await db
        .from("user_flavors")
        .select("user_id")
        .eq("user_id", user.id)
        .eq("flavor_id", flavor)
        .maybeSingle(),
    ),
  );
  return { db, uid: user.id, flavor };
}

type Session = Awaited<ReturnType<typeof session>>;
export async function signIn({ uid, flavor }: Session) {
  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(48).toString("base64url");
  (await cookies()).set(
    cookieName,
    seal(JSON.stringify({ state, verifier, expires: Date.now() + 600000 }), uid + ":" + flavor),
    {
      path: "/api/drive",
      httpOnly: true,
      secure: origin!.startsWith("https:"),
      sameSite: "lax",
      maxAge: 600,
    },
  );
  const params = new URLSearchParams({
    client_id: client!,
    redirect_uri: callback,
    response_type: "code",
    access_type: "offline",
    prompt: "select_account consent",
    scope,
    state,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  });
  return { url: "https://accounts.google.com/o/oauth2/v2/auth?" + params };
}
async function exchange(fields: Record<string, string>) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    cache: "no-store",
    body: new URLSearchParams({ ...fields, client_id: client!, client_secret: secret! }),
  });
  const data = await res.json();
  ensure(res.ok && data.access_token, "Google rechazó el acceso. Volvé a conectar la cuenta.", 401);
  ensure(
    !data.scope || data.scope === scope,
    "Usá un cliente de Google exclusivo con permiso drive.file.",
  );
  return data;
}

export async function connect({ uid, flavor, db }: Session, params: URLSearchParams) {
  const jar = await cookies();
  const encrypted = jar.get(cookieName)?.value;
  ensure(encrypted);
  const flow = JSON.parse(unseal(encrypted, uid + ":" + flavor));
  ensure(flow.expires > Date.now() && flow.state === params.get("state"));
  jar.set(cookieName, "", { path: "/api/drive", maxAge: 0 });
  const code = params.get("code");
  ensure(code);
  const grant = await exchange({
    code,
    code_verifier: flow.verifier,
    redirect_uri: callback,
    grant_type: "authorization_code",
  });
  ensure(grant.refresh_token);
  const { user } = await google(grant.access_token).json("about?fields=user(permissionId,emailAddress)");
  ensure(user.permissionId && user.emailAddress);
  const previous = result(
    await db
      .from("drive_accounts")
      .select("id,owner_id")
      .eq("google_id", user.permissionId)
      .maybeSingle(),
  );
  ensure(!previous || previous.owner_id === uid);
  const values = {
    secret: seal(grant.refresh_token, uid + ":" + user.permissionId),
    email: user.emailAddress,
    connected_at: new Date().toISOString(),
  };
  if (previous) {
    invalidateAccessToken(previous.id);
    result(await db.from("drive_accounts").update(values).eq("id", previous.id).eq("owner_id", uid));
  } else {
    result(
      await db.from("drive_accounts").insert({ ...values, owner_id: uid, google_id: user.permissionId }),
    );
  }
}

export type Connection = {
  id: string;
  owner_id: string;
  google_id: string;
  secret: string | null;
  email: string;
};
const TOKEN_REFRESH_MARGIN_MS = 60_000;
const accessTokenCache = new Map<string, { token: string; expiresAt: number }>();
const accessTokenInFlight = new Map<string, Promise<string>>();

export function invalidateAccessToken(accountId: string): void {
  accessTokenCache.delete(accountId);
  accessTokenInFlight.delete(accountId);
}

function refresh(account: Connection) {
  ensure(account.secret, "La cuenta está desconectada.");
  return unseal(account.secret, account.owner_id + ":" + account.google_id);
}

/**
 * Obtiene y cachea en memoria el access token de Google con margen de 60 s
 * y deduplicación de refreshes simultáneos por cuenta.
 */
export async function access(account: Connection): Promise<string> {
  const now = Date.now();
  const cached = accessTokenCache.get(account.id);
  if (cached && cached.expiresAt - TOKEN_REFRESH_MARGIN_MS > now) {
    return cached.token;
  }

  const inFlight = accessTokenInFlight.get(account.id);
  if (inFlight) return inFlight;

  const promise = (async () => {
    try {
      const data = await exchange({
        grant_type: "refresh_token",
        refresh_token: refresh(account),
      });
      const ttlMs =
        typeof data.expires_in === "number" && data.expires_in > 0
          ? data.expires_in * 1000
          : 3_600_000;
      accessTokenCache.set(account.id, {
        token: data.access_token as string,
        expiresAt: Date.now() + ttlMs,
      });
      return data.access_token as string;
    } finally {
      accessTokenInFlight.delete(account.id);
    }
  })();

  accessTokenInFlight.set(account.id, promise);
  return promise;
}

export async function disconnect({ db, uid }: Session, account: Connection) {
  ensure(account.owner_id === uid);
  invalidateAccessToken(account.id);
  // Quitar primero la capacidad local, incluso si Google no responde.
  result(
    await db
      .from("drive_accounts")
      .update({ secret: null, connected_at: null })
      .eq("id", account.id)
      .eq("owner_id", uid),
  );
  result(
    await db
      .from("drive_spaces")
      .update({ audience: "private", recipients: [], permission: "view" })
      .eq("account_id", account.id),
  );
  try {
    const res = await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      body: new URLSearchParams({ token: refresh(account) }),
    });
    return { revoked: res.ok };
  } catch {
    return { revoked: false };
  }
}

export function google(token: string) {
  async function request(url: string, init: RequestInit = {}) {
    const res = await fetch(url, {
      ...init,
      cache: "no-store",
      redirect: "manual",
      headers: { ...init.headers, Authorization: "Bearer " + token },
    });
    if (res.status === 429) throw new DriveError("Google pide esperar. Reintentá en unos minutos.", 429);
    if (!res.ok && !(res.status === 308 && init.method === "PUT"))
      throw new DriveError(
        "Google no completó la operación. Revisá el acceso, el espacio libre y la conexión (" +
          res.status +
          ").",
        502,
      );
    return res;
  }
  async function json(path: string, body?: object, method = "POST") {
    return (
      await request(
        api + path,
        body
          ? { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
          : {},
      )
    ).json();
  }
  async function folder(parent: string, name: string, tag: string) {
    const q =
      "'" +
      parent +
      "' in parents and trashed=false and mimeType='" +
      folderType +
      "' and appProperties has { key='companion' and value='" +
      tag +
      "' }";
    const { files } = await json("files?" + new URLSearchParams({ q, fields: "files(id)" }));
    if (files[0]) return files[0].id as string;
    return (
      await json("files", {
        name,
        parents: [parent],
        mimeType: folderType,
        appProperties: { companion: tag },
      })
    ).id as string;
  }
  // Bloquear también si se cambió el acceso en Drive después de vincular.
  async function privateItem(id: string, parent?: string, isFolder = true) {
    const meta = await json(
      "files/" +
        encodeURIComponent(id) +
        "?fields=ownedByMe,permissions(id,role,type),trashed,mimeType,parents",
    );
    ensure(
      meta.ownedByMe &&
        !meta.trashed &&
        meta.permissions?.length === 1 &&
        meta.permissions[0].role === "owner" &&
        (!isFolder || meta.mimeType === folderType) &&
        (!parent || (meta.parents?.length === 1 && meta.parents[0] === parent)),
      "Acceso detenido. La carpeta y sus archivos deben ser privados, del titular y estar en su ubicación original.",
    );
  }
  return { json, request, folder, privateItem };
}
