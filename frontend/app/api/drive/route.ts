import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/auth/rateLimit";
import {
  access,
  client,
  configured,
  connect,
  disconnect,
  DriveError,
  ensure,
  google,
  origin,
  pickerKey,
  result,
  seal,
  session,
  signIn,
  unseal,
  type Connection,
} from "@/lib/drive/server";
import {
  allows,
  effectivePermission,
  folderType,
  partSize,
  permissions,
  type Space,
} from "@/lib/teamDrive";

export const runtime = "nodejs";
const teamRoot = process.env.DRIVE_TEAM_ROOT_ID?.trim();
const labels: Record<string, string> = { fanger: "Fanger", "palo-alto": "Palo Alto" };
const VERIFIED_SPACE_TTL_MS = 180_000;
const verifiedSpaceCache = new Map<string, number>();
const verifiedDirCache = new Map<string, number>();

function isFresh(cache: Map<string, number>, key: string): boolean {
  const ts = cache.get(key);
  return ts !== undefined && Date.now() - ts < VERIFIED_SPACE_TTL_MS;
}

function invalidateSpaceVerification(spaceId: string): void {
  const dirPrefix = `${spaceId}:`;
  for (const key of verifiedSpaceCache.keys()) {
    if (key.endsWith(`:${spaceId}`)) verifiedSpaceCache.delete(key);
  }
  for (const key of verifiedDirCache.keys()) {
    if (key.startsWith(dirPrefix)) verifiedDirCache.delete(key);
  }
}

async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<void>,
): Promise<void> {
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const idx = cursor++;
      if (idx >= items.length) return;
      await worker(items[idx]!, idx);
    }
  });
  await Promise.all(runners);
}

const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};
function response(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers });
}
function safeName(value: unknown) {
  ensure(
    typeof value === "string" && value.trim() && value.length <= 180 && !/[\\/\x00-\x1f]/.test(value),
    "Nombre inválido.",
    400,
  );
  return value.trim();
}

const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|avif)$/i;
const MAX_DIRECT_THUMB_BYTES = 2 * 1024 * 1024;

export async function GET(request: Request) {
  if (!configured) return response({ error: "Falta configurar Google." }, 503);
  const url = new URL(request.url);
  if (url.searchParams.get("thumb") === "1") {
    try {
      const { uid, db, flavor } = await session();
      const rate = checkRateLimit(`drive:${uid}:thumb`, 180, 60_000);
      if (!rate.ok) return response({ error: "Demasiadas solicitudes." }, 429);
      const reqFlavor = url.searchParams.get("flavor");
      const spaceId = url.searchParams.get("space");
      const itemId = url.searchParams.get("item");
      ensure(reqFlavor === flavor && spaceId && itemId, "Solicitud inválida.", 400);

      const space = result(
        await db
          .from("drive_spaces")
          .select("id,account_id,root_id,managed,audience,permission,recipients")
          .eq("flavor_id", flavor)
          .eq("id", spaceId)
          .maybeSingle(),
      );
      ensure(space);
      const account = result(
        await db.from("drive_accounts").select("*").eq("id", space.account_id).maybeSingle(),
      ) as Connection | null;
      ensure(account?.secret);
      const role = effectivePermission(space, account.owner_id, uid);
      ensure(role && allows(role, "download"));

      const entry = result(
        await db
          .from("drive_entries")
          .select("google_id,name,mime,bytes")
          .eq("space_id", space.id)
          .eq("id", itemId)
          .not("google_id", "is", null)
          .maybeSingle(),
      );
      ensure(entry && entry.mime !== folderType);
      const isImage =
        (typeof entry.mime === "string" && entry.mime.startsWith("image/")) ||
        IMAGE_EXT_RE.test(entry.name);
      ensure(isImage, "No es una imagen.", 404);

      const token = await access(account);
      const api = google(token);
      const meta = await api.json(
        "files/" + encodeURIComponent(entry.google_id) + "?fields=thumbnailLink,mimeType",
      );

      const cacheHeaders = {
        "Cache-Control": "private, max-age=1800, stale-while-revalidate=600",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
      };

      if (typeof meta.thumbnailLink === "string" && meta.thumbnailLink.startsWith("https://")) {
        const thumbRes = await fetch(meta.thumbnailLink, { cache: "no-store" });
        if (thumbRes.ok) {
          const contentType = thumbRes.headers.get("content-type") || "image/jpeg";
          return new Response(thumbRes.body, {
            headers: { ...cacheHeaders, "Content-Type": contentType },
          });
        }
      }

      if (Number(entry.bytes) > 0 && Number(entry.bytes) <= MAX_DIRECT_THUMB_BYTES) {
        const rawRes = await api.request(
          "https://www.googleapis.com/drive/v3/files/" +
            encodeURIComponent(entry.google_id) +
            "?alt=media",
        );
        const contentType =
          typeof meta.mimeType === "string" && meta.mimeType.startsWith("image/")
            ? meta.mimeType
            : "image/jpeg";
        return new Response(rawRes.body, {
          headers: { ...cacheHeaders, "Content-Type": contentType },
        });
      }

      return response({ error: "Miniatura no disponible." }, 404);
    } catch (e) {
      if (e instanceof DriveError) return response({ error: e.message }, e.status);
      return response({ error: "No se pudo cargar la miniatura." }, 502);
    }
  }

  const destination = new URL("/team", origin);
  try {
    await connect(await session(), url.searchParams);
    destination.searchParams.set("drive", "connected");
  } catch {
    destination.searchParams.set("drive", "cancelled");
  }
  return NextResponse.redirect(destination, { status: 303, headers });
}

export async function POST(req: Request) {
  try {
    ensure(configured, "Falta completar la configuración de Google Drive en el servidor.", 503);
    ensure(origin && req.headers.get("origin") === origin, "Revisá NEXT_PUBLIC_APP_URL.", 403);
    const ctx = await session();
    const { uid, db, flavor } = ctx;
    const binary = req.headers.get("content-type") === "application/octet-stream";
    const input = binary ? Object.fromEntries(new URL(req.url).searchParams) : await req.json();
    ensure(input.flavor === flavor, "El equipo activo cambió. Recargá la página.");
    const action = binary ? "chunk" : input.action;
    const rate = checkRateLimit(`drive:${uid}:${binary ? "chunk" : "api"}`, binary ? 240 : 120, 60_000);
    if (!rate.ok) {
      return NextResponse.json(
        { error: `Demasiadas solicitudes a Drive. Esperá ${rate.retryAfterSec} s.` },
        { status: 429, headers: { ...headers, "Retry-After": String(rate.retryAfterSec) } },
      );
    }
    if (action === "connect") return response(await signIn(ctx));

    const members = async () => {
      const users = result(await db.from("user_flavors").select("user_id").eq("flavor_id", flavor));
      return result(
        await db
          .from("profiles")
          .select("id,name:display_name")
          .eq("approval_status", "approved")
          .in(
            "id",
            users!.map((u) => u.user_id),
          ),
      )!;
    };
    const activeOwners = async () => new Set((await members()).map((member) => member.id));
    const accountFor = async (id: string) => {
      const account = result(
        await db.from("drive_accounts").select("*").eq("id", id).maybeSingle(),
      ) as Connection | null;
      ensure(account);
      return account;
    };
    const log = async (space: string, action: string, detail: string) => {
      result(await db.from("drive_activity").insert({ space_id: space, actor: uid, action, detail }));
    };
    if (action === "overview") {
      const people = await members();
      const owners = new Set(people.map((p) => p.id));
      const mine = result(
        await db.from("drive_accounts").select("id,email,connected_at").eq("owner_id", uid),
      )!;
      const accounts = await Promise.all(
        mine.map(async (account) => {
          const limit = result(
            await db
              .from("drive_allocations")
              .select("limit_bytes")
              .eq("account_id", account.id)
              .eq("flavor_id", flavor)
              .maybeSingle(),
          );
          const used = result(await db.rpc("drive_usage", { a: account.id, f: flavor }));
          return {
            id: account.id,
            email: account.email,
            connected: !!account.connected_at,
            limit: limit?.limit_bytes ?? null,
            used: Number(used),
          };
        }),
      );
      const rows = result(
        await db
          .from("drive_spaces")
          .select("id,name,account_id,audience,permission,recipients")
          .eq("flavor_id", flavor),
      )!;
      const connections = result(
        await db
          .from("drive_accounts")
          .select("id,owner_id")
          .in("owner_id", [...owners])
          .not("secret", "is", null),
      )!;
      const spaces: Space[] = [];
      for (const row of rows) {
        const owner = connections.find((c) => c.id === row.account_id)?.owner_id;
        if (!owner) continue;
        const permission = effectivePermission(row, owner, uid);
        if (!permission) continue;
        spaces.push({
          ...row,
          mine: owner === uid,
          account_id: owner === uid ? row.account_id : "",
          recipients: permission === "admin" ? row.recipients : [],
          permission: owner === uid ? row.permission : permission,
        });
      }
      return response({
        accounts,
        spaces,
        members: people,
        managed:
          !!teamRoot &&
          Object.hasOwn(labels, flavor) &&
          mine.length > 0 &&
          result(
            await db
              .from("user_flavors")
              .select("flavor_id")
              .eq("user_id", uid)
              .in("flavor_id", Object.keys(labels)),
          )?.length === 2,
      });
    }
    if (["disconnect", "quota", "budget", "picker", "createSpace", "provision"].includes(action)) {
      const account = await accountFor(input.account);
      ensure(account.owner_id === uid && account.secret);
      if (action === "disconnect") return response(await disconnect(ctx, account));
      if (action === "budget") {
        ensure(input.limit === null || (Number.isSafeInteger(input.limit) && input.limit > 0));
        result(
          await db
            .from("drive_allocations")
            .upsert({ account_id: account.id, flavor_id: flavor, limit_bytes: input.limit }),
        );
        return response({});
      }
      const token = await access(account);
      const api = google(token);
      if (action === "quota")
        return response((await api.json("about?fields=storageQuota")).storageQuota);
      if (action === "picker") {
        ensure(pickerKey, "Falta la clave de Google Picker.");
        // Solo el propio titular usa Picker. Nunca se entrega un token a un colaborador.
        return response({ token, key: pickerKey, appId: client!.split("-")[0] });
      }
      const managed = action === "provision";
      if (managed) {
        ensure(
          teamRoot && input.selection === teamRoot && Object.hasOwn(labels, flavor),
          "Elegí la carpeta raíz configurada por el administrador.",
        );
        await api.privateItem(teamRoot);
      }
      const root = managed ? teamRoot! : await api.folder("root", "Companion Gest", "personal");
      if (!managed) await api.privateItem(root);
      const allowed = result(await db.from("user_flavors").select("flavor_id").eq("user_id", uid))!;
      const targets = managed
        ? Object.keys(labels).filter((f) => allowed.some((row) => row.flavor_id === f))
        : [flavor];
      ensure(
        !managed || targets.length === 2,
        "El titular debe tener acceso a Fanger y Palo Alto para configurar la raíz común.",
      );
      for (const target of targets) {
        const label = labels[target] || target;
        if (managed) {
          const prev = result(
            await db
              .from("drive_spaces")
              .select("id,account_id")
              .eq("managed", true)
              .eq("flavor_id", target)
              .maybeSingle(),
          );
          if (prev) {
            ensure(prev.account_id === account.id, "El espacio de equipo ya tiene otro titular.");
            continue;
          }
        }
        const name = managed ? label : safeName(input.name);
        result(
          await db
            .from("drive_allocations")
            .upsert({ account_id: account.id, flavor_id: target }, { ignoreDuplicates: true }),
        );
        const folder = await api.folder(root, label, (managed ? "team_" : "personal_") + target);
        await api.privateItem(folder, root);
        const rootId = managed ? folder : await api.folder(folder, name, crypto.randomUUID());
        if (!managed) await api.privateItem(rootId, folder);
        const created = result(
          await db
            .from("drive_spaces")
            .insert({
              name,
              managed,
              account_id: account.id,
              flavor_id: target,
              root_id: rootId,
              audience: managed ? "team" : "private",
              permission: managed ? "edit" : "view",
            })
            .select("id")
            .single(),
        );
        await log(created!.id, "Creó el espacio", name);
      }
      return response({ targets });
    }

    const space = result(
      await db
        .from("drive_spaces")
        .select("*")
        .eq("flavor_id", flavor)
        .eq("id", input.space)
        .maybeSingle(),
    );
    ensure(space);
    const account = await accountFor(space.account_id);
    ensure(account.secret && (await activeOwners()).has(account.owner_id));
    const owner = uid === account.owner_id;
    const role = effectivePermission(space, account.owner_id, uid);
    ensure(role);
    if (action === "share") {
      ensure(
        role === "admin" &&
          ["private", "selected", "team"].includes(input.audience) &&
          Object.hasOwn(permissions, input.permission) &&
          Array.isArray(input.recipients),
      );
      const allowed = await activeOwners();
      const recipients = input.audience === "selected" ? input.recipients : [];
      ensure(
        recipients.every((id: unknown) => typeof id === "string" && allowed.has(id)),
        "Hay miembros de otro equipo.",
      );
      ensure(input.audience !== "selected" || recipients.length, "Seleccioná al menos un integrante.");
      result(
        await db
          .from("drive_spaces")
          .update({ audience: input.audience, recipients, permission: input.permission })
          .eq("id", space.id),
      );
      invalidateSpaceVerification(space.id);
      await log(space.id, "Cambió los permisos", input.audience + " · " + input.permission);
      return response({});
    }
    if (action === "activity") {
      ensure(role === "admin");
      return response(
        result(
          await db
            .from("drive_activity")
            .select("actor,action,detail,created_at")
            .eq("space_id", space.id)
            .order("created_at", { ascending: false })
            .limit(100),
        ),
      );
    }
    const isIndexRead = action === "list" || action === "resolve";
    const spaceVerifyKey = `${uid}:${space.id}`;
    const api = google(await access(account));
    if (!isIndexRead || !isFresh(verifiedSpaceCache, spaceVerifyKey)) {
      if (space.managed) {
        ensure(teamRoot);
        await api.privateItem(teamRoot);
      }
      await api.privateItem(space.root_id, space.managed ? teamRoot : undefined);
      verifiedSpaceCache.set(spaceVerifyKey, Date.now());
    }

    const get = async (id: string) => {
      const row = result(
        await db
          .from("drive_entries")
          .select("*")
          .eq("space_id", space.id)
          .eq("id", id)
          .not("google_id", "is", null)
          .maybeSingle(),
      );
      ensure(row);
      return row;
    };
    async function directory(id?: string, exclude?: string, allowCache = false) {
      const dirKey = `${space.id}:${uid}:${id || "root"}`;
      let next = id;
      const chain: { id: string; google_id: string }[] = [];
      while (next) {
        ensure(
          next !== exclude && chain.length < 32,
          "No se puede mover una carpeta dentro de sí misma o superar 32 niveles.",
        );
        const row = await get(next);
        ensure(row.mime === folderType);
        chain.push(row);
        next = row.parent_id;
      }
      const ordered = chain.reverse();
      if (allowCache && !exclude && isFresh(verifiedDirCache, dirKey)) {
        return ordered.at(-1)?.google_id ?? (space.root_id as string);
      }
      const checks = ordered.map((row, idx) => ({
        googleId: row.google_id,
        expectedParent: idx === 0 ? (space.root_id as string) : ordered[idx - 1]!.google_id,
      }));
      await runWithConcurrency(checks, 4, async (check) => {
        await api.privateItem(check.googleId, check.expectedParent);
      });
      if (!exclude) verifiedDirCache.set(dirKey, Date.now());
      return ordered.at(-1)?.google_id ?? (space.root_id as string);
    }

    if (action === "resolve") {
      ensure(Array.isArray(input.items));
      const paths: Record<string, unknown> = {};
      const cache = new Map<string, Promise<Awaited<ReturnType<typeof get>>>>();
      for (const item of input.items) {
        ensure(typeof item === "string");
        let id = item;
        const path = [];
        const seen = new Set<string>();
        let file;
        try {
          while (id) {
            ensure(!seen.has(id) && seen.size <= 32);
            seen.add(id);
            if (!cache.has(id)) cache.set(id, get(id));
            const row = await cache.get(id)!;
            const node = { id: row.id, name: row.name };
            if (row.mime === folderType) path.unshift(node);
            else {
              ensure(id === item);
              file = node;
            }
            id = row.parent_id;
          }
          paths[space.id + (item ? "/" + item : "")] = { name: space.name, path, file };
        } catch (e) {
          if (!(e instanceof DriveError && e.status === 403)) throw e;
        }
      }
      return response(paths);
    }

    if (action === "list") {
      await directory(input.parent, undefined, true);
      let query = db
        .from("drive_entries")
        .select("id,name,mime,bytes,updated_at")
        .eq("space_id", space.id)
        .not("google_id", "is", null);
      query = input.parent ? query.eq("parent_id", input.parent) : query.is("parent_id", null);
      const offset = Number(input.offset || 0);
      ensure(Number.isSafeInteger(offset) && offset >= 0);
      return response(
        result(
          await query
            .order("name")
            .order("id")
            .range(offset, offset + 199),
        ),
      );
    }

    if (action === "download" || action === "move") {
      ensure(allows(role, action === "download" ? "download" : "edit"));
      const item = await get(input.item);
      const from = await directory(item.parent_id);
      await api.privateItem(item.google_id, from, item.mime === folderType);
      if (action === "move") {
        const to = await directory(input.parent, item.id);
        ensure(from !== to, "Ya está en esa carpeta.");
        await api.json(
          "files/" + item.google_id + "?addParents=" + to + "&removeParents=" + from,
          {},
          "PATCH",
        );
        result(
          await db
            .from("drive_entries")
            .update({ parent_id: input.parent || null, updated_at: new Date().toISOString() })
            .eq("id", item.id),
        );
        invalidateSpaceVerification(space.id);
        await log(space.id, "Movió", item.name);
        return response({});
      }
      ensure(item.mime !== folderType);
      const stream = await api.request(
        "https://www.googleapis.com/drive/v3/files/" + item.google_id + "?alt=media",
      );
      await log(space.id, "Abrió o descargó", item.name);
      return new Response(stream.body, {
        headers: {
          ...headers,
          "Content-Type": "application/octet-stream",
          "Content-Disposition": "attachment",
        },
      });
    }

    ensure(allows(role, "edit"));
    if (action === "chunk" && binary) {
      const upload = result(
        await db
          .from("drive_entries")
          .select("*")
          .eq("id", input.item)
          .eq("actor", uid)
          .eq("space_id", space.id)
          .is("google_id", null)
          .maybeSingle(),
      );
      ensure(
        upload?.upload_secret && Date.now() - Date.parse(upload.updated_at) < 3600000,
        "La subida venció. Volvé a intentarlo.",
      );
      await directory(upload.parent_id);
      const start = Number(input.start);
      const length = Number(req.headers.get("content-length"));
      ensure(
        Number.isSafeInteger(start) &&
          start >= 0 &&
          start % partSize === 0 &&
          length > 0 &&
          length === Math.min(partSize, upload.bytes - start),
      );
      const body = await req.arrayBuffer();
      ensure(body.byteLength === length);
      const end = start + length - 1;
      const res = await api.request(unseal(upload.upload_secret, upload.id), {
        method: "PUT",
        body,
        headers: {
          "Content-Range": "bytes " + start + "-" + end + "/" + upload.bytes,
          "Content-Type": "application/octet-stream",
        },
      });
      if (res.status === 308) {
        ensure(
          res.headers.get("range") === "bytes=0-" + end && end + 1 < upload.bytes,
          "Carga parcial. Volvé a intentar.",
        );
        return response({ complete: false });
      }
      const file = await res.json();
      ensure(file.id && end + 1 === upload.bytes);
      result(
        await db
          .from("drive_entries")
          .update({ google_id: file.id, upload_secret: null, updated_at: new Date().toISOString() })
          .eq("id", upload.id),
      );
      await log(space.id, "Subió", upload.name);
      return response({ complete: true });
    }
    ensure(["folder", "upload", "import"].includes(action));
    const parent = await directory(input.parent);
    let name: string, mime: string, bytes: number;
    if (action === "import") {
      ensure(owner && /^[\w-]+$/.test(input.selection));
      const file = await api.json(
        "files/" + input.selection + "?fields=name,size,mimeType,trashed,capabilities(canCopy)",
      );
      ensure(
        !file.trashed &&
          file.capabilities?.canCopy &&
          !file.mimeType.startsWith("application/vnd.google-apps."),
        "Seleccioná un archivo descargable. Exportá primero los documentos nativos de Google.",
      );
      name = safeName(file.name);
      mime = file.mimeType;
      bytes = Number(file.size);
    } else {
      name = safeName(input.name);
      mime = action === "folder" ? folderType : "application/octet-stream";
      bytes = action === "folder" ? 0 : Number(input.bytes);
      if (action === "upload") ensure(bytes > 0, "Seleccioná un archivo con contenido.");
    }
    ensure(Number.isSafeInteger(bytes) && bytes >= 0);
    const entry = result(
      await db
        .from("drive_entries")
        .insert({ space_id: space.id, parent_id: input.parent || null, actor: uid, name, mime, bytes })
        .select("id")
        .single(),
    )!;
    const metadata = { name, parents: [parent] };
    if (action === "upload") {
      const init = await api.request(
        "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Upload-Content-Length": String(bytes),
            "X-Upload-Content-Type": mime,
          },
          body: JSON.stringify(metadata),
        },
      );
      const location = init.headers.get("location");
      ensure(location && new URL(location).origin === "https://www.googleapis.com");
      result(
        await db
          .from("drive_entries")
          .update({ upload_secret: seal(location, entry.id) })
          .eq("id", entry.id),
      );
    } else {
      const file =
        action === "folder"
          ? await api.json("files", { ...metadata, mimeType: mime })
          : await api.json("files/" + input.selection + "/copy", metadata);
      result(await db.from("drive_entries").update({ google_id: file.id }).eq("id", entry.id));
      await log(space.id, action === "folder" ? "Creó carpeta" : "Importó copia", name);
    }
    return response(entry);
  } catch (error) {
    if (error instanceof DriveError) return response({ error: error.message }, error.status);
    return response(
      { error: "Drive no completó la operación. Revisá la configuración o volvé a intentar." },
      500,
    );
  }
}
