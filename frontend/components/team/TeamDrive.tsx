"use client";

import type { DriveLocation } from "@/lib/teamDrive";
import { useEffectEvent, useEffect, useRef, useState } from "react";
import {
  Cloud,
  Download,
  FileText,
  Folder,
  FolderInput,
  FolderPlus,
  Link2,
  MessageSquare,
  Pin,
  PinOff,
  RefreshCw,
  Share2,
  Star,
  Upload,
  X,
  ArrowLeft,
  CalendarDays,
  CheckSquare,
  Settings2,
  Users,
  History,
} from "lucide-react";
import { useAppStore } from "@/lib/store";
import { FluidDrawer } from "@/components/ui/FluidDrawer";
import {
  DrivePreviewWindows,
  type DrivePreviewItem,
} from "@/components/team/DrivePreviewWindows";
import {
  getCachedDriveList,
  getCachedDriveOverview,
  getCachedDrivePreviewBlob,
  invalidateDriveOverview,
  invalidateDriveSpaceCache,
  readLastDriveLocation,
  saveLastDriveLocation,
  setCachedDriveList,
  setCachedDriveOverview,
  setCachedDrivePreviewBlob,
  warmDriveOverview,
  type DriveConfig,
} from "@/lib/drive/clientCache";
import {
  allows,
  permissions,
  folderType,
  partSize,
  formatBytes,
  type Account,
  type Entry,
  type EventRow,
  type Quota,
  type Space,
  type Permission,
  type Audience,
} from "@/lib/teamDrive";

const button =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3 text-xs font-bold hover:bg-[var(--ui-hover)] disabled:opacity-50 cursor-pointer";
const field = "ui-field min-w-0 rounded-xl p-2 text-sm";
const icon = "size-4 shrink-0";
const caption = "text-xs text-[var(--text-secondary)]";
const audiences = { private: "Solo yo", selected: "Miembros elegidos", team: "Todo el equipo" };
type Directory = { id: string; name: string };
type Tab = "Espacios" | "Favoritos" | "Recientes" | "Mis archivos" | "Compartidos" | "Conexiones";
type Config = DriveConfig;
type Payload = Record<string, unknown>;

async function request<T>(flavor: string, action: string, data: Payload = {}, body?: Blob): Promise<T> {
  const query = body
    ? "?" +
      new URLSearchParams({
        flavor,
        space: String(data.space),
        item: String(data.item),
        start: String(data.start),
      })
    : "";
  const res = await fetch("/api/drive" + query, {
    method: "POST",
    cache: "no-store",
    redirect: "error",
    headers: { "Content-Type": body ? "application/octet-stream" : "application/json" },
    body: body ?? JSON.stringify({ ...data, flavor, action }),
  });
  if (!res.ok) throw new Error((await res.json()).error || "Revisá el acceso al espacio.");
  if (action === "download") return (await res.blob()) as T;
  return res.json();
}

export default function TeamDrive({
  close,
  entry,
  selection,
  target,
}: {
  close: () => void;
  entry: string | null;
  target?: string;
  selection?: { refs: string[]; toggle: (ref: string) => void };
}) {
  const { activeFlavor, currentUser } = useAppStore();
  const flavor = activeFlavor.id;
  const prefix = "companion.drive." + currentUser?.id + "." + flavor + ".";
  const picker = useRef<HTMLInputElement>(null);
  const [config, setConfig] = useState<Config | undefined>(() =>
    getCachedDriveOverview(flavor),
  );
  const [tab, setTab] = useState<Tab>(() => (entry !== null ? "Conexiones" : "Espacios"));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(() => (getCachedDriveOverview(flavor) ? "" : "Cargando…"));
  const [note, setNote] = useState(() =>
    entry === "cancelled"
      ? "No se pudo vincular la cuenta. Revisá la autorización y el cliente OAuth."
      : entry === "connected"
        ? "Cuenta conectada. Elegí una carpeta o creá un espacio."
        : "",
  );
  const [space, setSpace] = useState<Space>();
  const [path, setPath] = useState<Directory[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [pending, setPending] = useState<{ item: Entry; parent: string }>();
  const [shareItemId, setShareItemId] = useState<string | null>(null);
  const [floating, setFloating] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem(prefix + "floating") === "1";
  });
  const [previews, setPreviews] = useState<DrivePreviewItem[]>([]);
  const previewUrlsRef = useRef<string[]>([]);
  const previewSeqRef = useRef(0);
  const previewZRef = useRef(130);
  const [quota, setQuota] = useState<Record<string, Quota>>({});
  const [sharing, setSharing] = useState<Space>();
  const [events, setEvents] = useState<EventRow[]>();
  const [sort, setSort] = useState("name");
  const [filter, setFilter] = useState("");
  const [stars, setStars] = useState<string[]>(() =>
    JSON.parse(localStorage.getItem(prefix + "stars") || "[]"),
  );
  const [recent, setRecent] = useState<string[]>(() =>
    JSON.parse(localStorage.getItem(prefix + "recent") || "[]"),
  );
  const parent = path.at(-1)?.id || "";
  const role = space?.mine ? "admin" : (space?.permission ?? null);
  const editable = !selection && allows(role, "edit");
  function pickButton(id: string, label: string) {
    if (!selection || !space) return null;
    const ref = space.id + (id ? "/" + id : "");
    const selected = selection.refs.includes(ref);
    return (
      <button
        type="button"
        aria-pressed={selected}
        onClick={() => selection.toggle(ref)}
        className={button + (selected ? " ui-accent-soft" : " ui-field")}
      >
        {selected ? "✓ Vinculado" : label}
      </button>
    );
  }
  const openTarget = useEffectEvent(async (data: Config, ref: string) => {
    const [spaceId, item = ""] = ref.split("/");
    const origin = data.spaces.find((s) => s.id === spaceId);
    if (!origin) throw new Error("No tenés acceso a este espacio.");
    const resolved = await call<Record<string, DriveLocation>>("resolve", {
      space: spaceId,
      items: [item],
    });
    const location = resolved[ref];
    if (!location) throw new Error("Este elemento ya no está disponible.");
    await open(origin, location.path);
    if (location.file) setFilter(location.file.name);
  });
  const canDownload = allows(role, "download");

  useEffect(() => {
    let live = true;
    void import("@/lib/drive/picker").catch(() => {});
    warmDriveOverview(flavor)
      .then(async (data) => {
        if (!live) return;
        setConfig(data);
        if (target) {
          await openTarget(data, target);
        } else if (entry === null) {
          const saved = readLastDriveLocation(prefix);
          if (saved) {
            const matchedSpace = data.spaces.find((s) => s.id === saved.spaceId);
            if (matchedSpace) {
              await open(matchedSpace, saved.path);
            }
          }
        }
      })
      .catch((e) => {
        if (live) setError(e instanceof Error ? e.message : "Revisá el acceso al espacio.");
      })
      .finally(() => {
        if (live) setBusy("");
      });
    return () => {
      live = false;
    };
  }, [flavor, target]);
  useEffect(() => {
    const urls = previewUrlsRef.current;
    return () => {
      for (const url of urls) URL.revokeObjectURL(url);
      urls.length = 0;
    };
  }, []);

  function focusPreview(id: string) {
    const nextZ = ++previewZRef.current;
    setPreviews((prev) => prev.map((p) => (p.id === id ? { ...p, zIndex: nextZ } : p)));
  }

  function closePreview(id: string) {
    setPreviews((prev) => {
      const targetItem = prev.find((p) => p.id === id);
      if (targetItem) {
        URL.revokeObjectURL(targetItem.url);
        previewUrlsRef.current = previewUrlsRef.current.filter((u) => u !== targetItem.url);
      }
      return prev.filter((p) => p.id !== id);
    });
  }

  function closeAllPreviews() {
    for (const url of previewUrlsRef.current) URL.revokeObjectURL(url);
    previewUrlsRef.current = [];
    setPreviews([]);
  }

  function call<T = unknown>(action: string, data: Payload = {}, blob?: Blob) {
    return request<T>(flavor, action, { space: space?.id, parent, ...data }, blob);
  }
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy("Procesando…");
    setError("");
    setNote("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo completar la operación.");
    } finally {
      setBusy("");
    }
  }
  function home() {
    setSpace(undefined);
    setPath([]);
    setEntries([]);
    setPending(undefined);
    setShareItemId(null);
    setSharing(undefined);
    setEvents(undefined);
    setFilter("");
    setError("");
    saveLastDriveLocation(prefix, null);
  }
  async function refresh() {
    invalidateDriveOverview(flavor);
    const next = await call<Config>("overview");
    setCachedDriveOverview(flavor, next);
    setConfig(next);
    if (space) {
      const matched = next.spaces.find((s) => s.id === space.id);
      if (matched) setSpace(matched);
      else home();
    }
  }
  async function open(target: Space, next: Directory[] = [], bypassCache = false) {
    const nextParentId = next.at(-1)?.id || "";
    const cachedEntries = bypassCache
      ? undefined
      : getCachedDriveList(flavor, target.id, nextParentId);
    if (cachedEntries) {
      setSpace(target);
      setPath(next);
      setEntries(cachedEntries);
      setFilter("");
    }
    const all: Entry[] = [];
    while (true) {
      const page = await call<Entry[]>("list", {
        space: target.id,
        parent: nextParentId,
        offset: all.length,
      });
      all.push(...page);
      if (page.length < 200) break;
    }
    setCachedDriveList(flavor, target.id, nextParentId, all);
    setSpace(target);
    setPath(next);
    setEntries(all);
    setFilter("");
    const ids = [target.id, ...recent.filter((id) => id !== target.id)].slice(0, 20);
    setRecent(ids);
    localStorage.setItem(prefix + "recent", JSON.stringify(ids));
    saveLastDriveLocation(prefix, { spaceId: target.id, path: next });
  }
  async function reload() {
    if (space) invalidateDriveSpaceCache(flavor, space.id);
    await open(space!, path, true);
    await refresh();
  }
  function favorite(id: string) {
    const ids = stars.includes(id) ? stars.filter((v) => v !== id) : [...stars, id];
    setStars(ids);
    localStorage.setItem(prefix + "stars", JSON.stringify(ids));
  }

  async function select(account: string, folder: boolean) {
    const { choose } = await import("@/lib/drive/picker");
    const selection = await choose(null, await call("picker", { account }), folder);
    if (!selection) return;
    if (folder) {
      if (
        !confirm(
          "¿Crear los espacios de Fanger y Palo Alto en la raíz privada elegida? Cada equipo podrá editar únicamente su propio espacio.",
        )
      )
        return;
      await call("provision", { account, selection });
      await refresh();
      setTab("Espacios");
      setNote("Espacios configurados. Cada equipo ve su propia carpeta.");
    } else {
      if (
        !confirm(
          "Se copiará el archivo al espacio actual. Sus miembros podrán verlo según los permisos. ¿Continuar?",
        )
      )
        return;
      await call("import", { selection });
      await reload();
    }
  }

  function connections(a: Account) {
    const q = quota[a.id];
    const fraction = (used: number, limit: number) => Math.min(100, (100 * used) / limit);
    return (
      <section key={a.id} className="ui-panel space-y-3 rounded-2xl p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Cloud className={icon} />
          <b className="break-all">{a.email}</b>
          <span className={caption}>{a.connected ? "Conectada" : "Desconectada"}</span>
        </div>
        {a.connected && (
          <>
            <p className={caption}>
              Registrado por Companion en {activeFlavor.agencyName} · {formatBytes(a.used)}{" "}
              {a.limit ? " de " + formatBytes(a.limit) : " · sin límite asignado"}
            </p>
            {a.limit && <Meter value={fraction(a.used, a.limit)} />}
            {q && (
              <>
                <p className={caption}>
                  Cuenta completa · {formatBytes(+q.usage)}{" "}
                  {q.limit ? " de " + formatBytes(+q.limit) : ""}
                </p>
                {q.limit && <Meter value={fraction(+q.usage, +q.limit)} />}
              </>
            )}
            <div className="flex flex-wrap gap-1">
              <button
                className={button + " ui-accent-soft"}
                onClick={() =>
                  run(async () => {
                    const name = prompt("Nombre del nuevo espacio privado");
                    if (!name) return;
                    await call("createSpace", { account: a.id, name });
                    await refresh();
                    setTab("Espacios");
                  })
                }
              >
                <FolderPlus className={icon} />
                Espacio privado
              </button>
              {config?.managed && (
                <button className={button} onClick={() => run(() => select(a.id, true))}>
                  Vincular raíz de equipos
                </button>
              )}
              <button
                className={button}
                onClick={() =>
                  run(async () => {
                    const value = await call<Quota>("quota", { account: a.id });
                    setQuota({ ...quota, [a.id]: value });
                  })
                }
              >
                Consultar uso total
              </button>
              <button
                className={button}
                onClick={() =>
                  run(async () => {
                    const value = prompt(
                      "Límite en GB para este equipo. Dejá vacío para quitarlo.",
                      a.limit ? String(a.limit / 1e9) : "",
                    );
                    if (value === null) return;
                    const limit = value.trim()
                      ? Math.round(Number(value.replace(",", ".")) * 1e9)
                      : null;
                    if (limit !== null && (!Number.isSafeInteger(limit) || limit <= 0))
                      throw new Error("Ingresá un límite positivo.");
                    await call("budget", { account: a.id, limit });
                    await refresh();
                  })
                }
              >
                Ajustar límite
              </button>
              <button
                className={button + " text-red-600"}
                onClick={() =>
                  run(async () => {
                    if (
                      !confirm(
                        "¿Desconectar esta cuenta de todos los equipos? Se cerrarán los accesos compartidos. Los archivos seguirán en Google.",
                      )
                    )
                      return;
                    const data = await call<{ revoked: boolean }>("disconnect", { account: a.id });
                    await refresh();
                    setNote(
                      data.revoked
                        ? "Cuenta desconectada."
                        : "Se desactivó la conexión. Revisá también los permisos en tu cuenta de Google.",
                    );
                  })
                }
              >
                Desconectar
              </button>
            </div>
          </>
        )}
      </section>
    );
  }

  function move(item: Entry, destination: string) {
    if (item.id === destination || !confirm("¿Mover «" + item.name + "» a la carpeta elegida?")) return;
    void run(async () => {
      await call("move", { item: item.id, parent: destination });
      setPending(undefined);
      await reload();
    });
  }
  function upload(files: File[]) {
    if (
      !files.length ||
      !editable ||
      !confirm("¿Subir " + files.length + " archivo(s) a " + (path.at(-1)?.name || space?.name) + "?")
    )
      return;
    void run(async () => {
      const folders = new Map<string, string>();
      try {
        for (const [index, file] of files.entries()) {
          let dest = parent;
          for (const name of file.webkitRelativePath.split("/").slice(0, -1)) {
            const key = dest + "/" + name;
            if (!folders.has(key))
              folders.set(key, (await call<Directory>("folder", { parent: dest, name })).id);
            dest = folders.get(key)!;
          }
          const { id } = await call<Directory>("upload", {
            parent: dest,
            name: file.name,
            bytes: file.size,
          });
          for (let start = 0; start < file.size; start += partSize) {
            setBusy(
              "Subiendo " +
                (index + 1) +
                "/" +
                files.length +
                " · " +
                file.name +
                " · " +
                Math.floor((start / file.size) * 100) +
                " %",
            );
            await call("chunk", { item: id, start }, file.slice(start, start + partSize));
          }
        }
      } finally {
        await reload();
      }
    });
  }
  function download(item: Entry, inline = false) {
    void run(async () => {
      const types: Record<string, string> = {
        png: "image/png",
        jpg: "image/jpeg",
        jpeg: "image/jpeg",
        webp: "image/webp",
        gif: "image/gif",
        pdf: "application/pdf",
        mp4: "video/mp4",
        mp3: "audio/mpeg",
      };
      const type = types[item.name.split(".").pop()?.toLowerCase() || ""];
      if (inline && type) {
        const existing = previews.find((p) => p.id === item.id);
        if (existing) {
          focusPreview(item.id);
          return;
        }
        const cachedBlob = space
          ? getCachedDrivePreviewBlob(flavor, space.id, item.id)
          : undefined;
        const blob = cachedBlob ?? (await call<Blob>("download", { item: item.id }));
        if (!cachedBlob && space) {
          setCachedDrivePreviewBlob(flavor, space.id, item.id, blob);
        }
        const url = URL.createObjectURL(blob.slice(0, blob.size, type));
        previewUrlsRef.current.push(url);
        const offsetIndex = previewSeqRef.current++;
        const zIndex = ++previewZRef.current;
        setPreviews((prev) => [
          ...prev,
          { id: item.id, url, type, name: item.name, zIndex, offsetIndex },
        ]);
        return;
      }
      const blob = await call<Blob>("download", { item: item.id });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = item.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    });
  }

  const spaces = (config?.spaces ?? []).filter((s) =>
    tab === "Favoritos"
      ? stars.includes(s.id)
      : tab === "Recientes"
        ? recent.includes(s.id)
        : tab === "Mis archivos"
          ? s.mine
          : tab === "Compartidos"
            ? !s.mine
            : true,
  );
  if (tab === "Recientes") spaces.sort((a, b) => recent.indexOf(a.id) - recent.indexOf(b.id));
  const visible = entries
    .filter((e) => e.name.toLowerCase().includes(filter.toLowerCase()))
    .sort(
      (a, b) =>
        Number(b.mime === folderType) - Number(a.mime === folderType) ||
        (sort === "date"
          ? b.updated_at.localeCompare(a.updated_at)
          : a.name.localeCompare(b.name, "es", { numeric: true })),
    );
  const [isOpen, setIsOpen] = useState(true);
  const closingTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (closingTimerRef.current !== null) window.clearTimeout(closingTimerRef.current);
    };
  }, []);

  function dismiss() {
    if (busy || !isOpen) return;
    if (sharing) setSharing(undefined);
    else if (events) setEvents(undefined);
    else {
      // Permite que FluidDrawer reproduzca la animación de salida antes de desmontar.
      setIsOpen(false);
      closingTimerRef.current = window.setTimeout(() => close(), 290);
    }
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      dismiss();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  function toggleFloating() {
    setFloating((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(prefix + "floating", next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  function shareDriveItem(item: Entry, mode: "copy" | "chat" | "task" | "planner") {
    if (!space) return;
    const ref = `${space.id}/${item.id}`;
    const link = `${window.location.origin}/team?driveRef=${encodeURIComponent(ref)}`;
    if (mode === "task" || mode === "planner") {
      window.dispatchEvent(
        new CustomEvent("companion:new-task-with-drive", {
          detail: { ref, itemType: mode === "planner" ? "publication" : "task" },
        }),
      );
      setShareItemId(null);
      setNote(
        mode === "planner"
          ? `Vinculado en Planificador: ${item.name}`
          : `Vinculado en Nueva tarea: ${item.name}`,
      );
      return;
    }
    const text = `Drive · ${item.name}\n${link}`;
    void navigator.clipboard?.writeText(mode === "chat" ? text : link).catch(() => {});
    setShareItemId(null);
    setNote(
      mode === "chat"
        ? `Copiado para pegar en el chat: ${item.name}`
        : `Enlace copiado: ${item.name}`,
    );
  }

  return (
    <>
    <FluidDrawer
      open={isOpen}
      onClose={dismiss}
      ariaLabel="Archivos"
      closeAriaLabel="Cerrar Drive"
      maxWidthClassName="sm:max-w-[42rem]"
      panelClassName="bg-[var(--bg-surface)] text-[var(--text-primary)]"
      zIndexClassName="z-[110]"
      modal={Boolean(selection) || !floating}
      dataAttributes={{ "data-drive-drawer": "" }}
    >
      <div
        onKeyDown={(event) => event.stopPropagation()}
        className="flex min-h-0 flex-1 flex-col gap-3"
      >
        <header className="flex shrink-0 items-center gap-2">
          {space && !sharing && !events ? (
            <button disabled={!!busy} onClick={home} aria-label="Volver a espacios" className={button}>
              <ArrowLeft className={icon} />
            </button>
          ) : (
            <Cloud className="size-5 text-[var(--ui-accent-ink)]" />
          )}
          <div className="min-w-0 flex-1">
            <div className={caption}>{activeFlavor.agencyName}</div>
            <h2 className="truncate font-editorial text-xl font-bold">
              {sharing ? "Permisos" : events ? "Historial" : space?.name || "Archivos"}
            </h2>
          </div>
          {selection && (
            <button type="button" className={button + " ui-action"} onClick={close}>
              Listo ({selection.refs.length})
            </button>
          )}
          {!selection && space && role === "admin" && !events && !sharing && (
            <>
              <button
                aria-label="Historial"
                className={button}
                disabled={!!busy}
                onClick={() => run(async () => setEvents(await call<EventRow[]>("activity")))}
              >
                <History className={icon} />
              </button>
              <button
                aria-label="Permisos"
                className={button}
                disabled={!!busy}
                onClick={() => setSharing(space)}
              >
                <Users className={icon} />
              </button>
            </>
          )}
          {!selection && (
            <button
              type="button"
              onClick={toggleFloating}
              aria-pressed={floating}
              title={
                floating
                  ? "Modo flotante activo (podés usar la app detrás)"
                  : "Fijar abierto para seguir trabajando en la app"
              }
              aria-label={floating ? "Desactivar modo flotante" : "Mantener abierto mientras trabajás"}
              className={button + (floating ? " ui-accent-soft" : "")}
            >
              {floating ? <PinOff className={icon} /> : <Pin className={icon} />}
            </button>
          )}
          <button className={button} aria-label="Cerrar" onClick={dismiss} disabled={!!busy}>
            <X className={icon} />
          </button>
        </header>
        {busy && (
          <p role="status" className="truncate text-xs">
            {busy}
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm">
            {error}
          </p>
        )}
        {note && (
          <p role="status" className="ui-accent-soft rounded-xl p-3 text-sm">
            {note}
          </p>
        )}
        <fieldset disabled={!!busy} className="min-h-0 min-w-0 space-y-3 overflow-auto text-sm">
          {events ? (
            <>
              {!events.length && <p>Sin movimientos.</p>}
              {events.map((e, i) => (
                <div key={i} className="border-b border-[var(--border-subtle)] py-2">
                  <p>
                    {e.action} · {e.detail}
                  </p>
                  <p className={caption}>
                    {config?.members.find((m) => m.id === e.actor)?.name || "Usuario"} ·{" "}
                    {new Date(e.created_at).toLocaleString("es-AR")}
                  </p>
                </div>
              ))}
            </>
          ) : sharing ? (
            <>
              <p>
                Visibilidad de {sharing.name} en {activeFlavor.agencyName}
              </p>
              <select
                aria-label="Visibilidad"
                className={field + " w-full"}
                value={sharing.audience}
                onChange={(e) => setSharing({ ...sharing, audience: e.target.value as Audience })}
              >
                {Object.entries(audiences).map(([id, name]) => (
                  <option key={id} value={id}>
                    {id === "private" ? "Solo titular" : name}
                  </option>
                ))}
              </select>
              {sharing.audience === "selected" &&
                config?.members.map((m) => (
                  <label key={m.id} className="flex gap-2">
                    <input
                      type="checkbox"
                      checked={sharing.recipients.includes(m.id)}
                      onChange={(e) =>
                        setSharing({
                          ...sharing,
                          recipients: e.target.checked
                            ? [...sharing.recipients, m.id]
                            : sharing.recipients.filter((v) => v !== m.id),
                        })
                      }
                    />
                    {m.name}
                  </label>
                ))}
              {sharing.audience !== "private" && (
                <select
                  className={field + " w-full"}
                  aria-label="Permiso"
                  value={sharing.permission}
                  onChange={(e) => setSharing({ ...sharing, permission: e.target.value as Permission })}
                >
                  {Object.entries(permissions).map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              )}
              <p className={caption}>
                El titular siempre conserva acceso. Los administradores pueden cambiar quién entra. Los
                cambios se aplican dentro de Companion.
              </p>
              <button
                className={button + " ui-action"}
                onClick={() =>
                  run(async () => {
                    await call("share", {
                      audience: sharing.audience,
                      recipients: sharing.recipients,
                      permission: sharing.permission,
                    });
                    setSharing(undefined);
                    await refresh();
                  })
                }
              >
                Guardar permisos
              </button>
            </>
          ) : !space ? (
            <>
              <nav className="flex flex-wrap gap-1">
                {(
                  [
                    "Espacios",
                    "Favoritos",
                    "Recientes",
                    "Mis archivos",
                    "Compartidos",
                    "Conexiones",
                  ] as Tab[]
                )
                  .filter((t) => !selection || t !== "Conexiones")
                  .map((t) => (
                    <button
                      key={t}
                      aria-pressed={tab === t}
                      className={button + (tab === t ? " ui-accent-soft" : "")}
                      onClick={() => setTab(t)}
                    >
                      {t === "Conexiones" && <Settings2 className={icon} />}
                      {t}
                    </button>
                  ))}
              </nav>
              {tab === "Conexiones" ? (
                <>
                  <p className={caption}>
                    Solo vos ves tus cuentas. Los archivos se guardan en la cuenta del titular del
                    espacio y consumen su almacenamiento.
                  </p>
                  {config?.accounts.map(connections)}
                  <button
                    className={button + " ui-action"}
                    disabled={!config}
                    onClick={() =>
                      run(async () => {
                        const { url } = await call<{ url: string }>("connect");
                        location.assign(url);
                      })
                    }
                  >
                    ＋ Conectar Google Drive
                  </button>
                </>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {spaces.map((s) => (
                    <div key={s.id} className="ui-panel flex items-center gap-1 rounded-2xl p-3">
                      <button
                        className="flex min-w-0 flex-1 items-center gap-3 p-2 text-left"
                        onClick={() => run(() => open(s))}
                      >
                        <Folder className="size-6 shrink-0 text-[var(--ui-accent-ink)]" />
                        <span className="min-w-0">
                          <b className="block truncate">{s.name}</b>
                          <span className={caption}>
                            {audiences[s.audience]} · {s.mine ? "Titular" : permissions[s.permission]}
                          </span>
                        </span>
                      </button>
                      <button
                        className={button}
                        aria-label="Favorito"
                        aria-pressed={stars.includes(s.id)}
                        onClick={() => favorite(s.id)}
                      >
                        <Star className={icon + (stars.includes(s.id) ? " fill-current" : "")} />
                      </button>
                    </div>
                  ))}
                  {!spaces.length && !busy && !error && (
                    <p className="col-span-full py-6 text-center">
                      No hay espacios en esta vista. Podés agregar una cuenta en Conexiones.
                    </p>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              {selection && (
                <div className="flex flex-wrap items-center gap-2">
                  {pickButton(parent, "Vincular esta carpeta")}
                  <span className={caption}>Elegí uno o varios elementos.</span>
                </div>
              )}
              <nav className="flex flex-wrap">
                {[{ id: "", name: space.name }, ...path].map((d, i) => (
                  <button
                    key={d.id}
                    className={button + " max-w-full"}
                    onClick={() => run(() => open(space, path.slice(0, i)))}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const item = entries.find(
                        (v) => v.id === e.dataTransfer.getData("application/x-companion"),
                      );
                      if (item && parent !== d.id) move(item, d.id);
                    }}
                  >
                    {i > 0 && "/ "}
                    <span className="truncate">{d.name}</span>
                  </button>
                ))}
              </nav>
              <div className="flex flex-wrap gap-1">
                <input
                  className={field + " w-36 flex-1"}
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder="Buscar en carpeta"
                />
                <select
                  aria-label="Ordenar"
                  className={field}
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                >
                  <option value="name">Nombre</option>
                  <option value="date">Recientes</option>
                </select>
                <button className={button} aria-label="Actualizar" onClick={() => run(reload)}>
                  <RefreshCw className={icon} />
                </button>
                {editable && (
                  <>
                    <button
                      className={button}
                      onClick={() =>
                        run(async () => {
                          const name = prompt("Nombre de carpeta");
                          if (name) {
                            await call("folder", { name });
                            await reload();
                          }
                        })
                      }
                    >
                      <FolderPlus className={icon} />
                      Nueva
                    </button>
                    <input
                      ref={picker}
                      type="file"
                      multiple
                      hidden
                      onChange={(e) => {
                        upload(Array.from(e.target.files ?? []));
                        e.target.value = "";
                      }}
                    />
                    {["Archivos", "Carpeta"].map((label, i) => (
                      <button
                        key={label}
                        className={button + " ui-accent-soft"}
                        onClick={() => {
                          picker.current?.toggleAttribute("webkitdirectory", i === 1);
                          picker.current?.click();
                        }}
                      >
                        <Upload className={icon} />
                        {label}
                      </button>
                    ))}
                    {space.mine && (
                      <button
                        className={button}
                        onClick={() => run(() => select(space.account_id, false))}
                      >
                        Importar copia
                      </button>
                    )}
                  </>
                )}
              </div>
              {pending && (
                <div className="ui-accent-soft flex items-center rounded-xl px-3 text-xs">
                  <span className="flex-1 truncate">{pending.item.name}</span>
                  <button
                    className={button}
                    disabled={pending.parent === parent}
                    onClick={() => move(pending.item, parent)}
                  >
                    Mover acá
                  </button>
                  <button className={button} onClick={() => setPending(undefined)}>
                    Cancelar
                  </button>
                </div>
              )}
              <div
                className="min-h-36 rounded-2xl border border-[var(--border-subtle)]"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (
                    Array.from(e.dataTransfer.items).some(
                      (item) => item.webkitGetAsEntry?.()?.isDirectory,
                    )
                  ) {
                    setError("Para subir carpetas usá el botón ↑ Carpeta.");
                    return;
                  }
                  upload(Array.from(e.dataTransfer.files));
                }}
              >
                {!visible.length && (
                  <p className="p-6 text-center">{filter ? "Sin coincidencias" : "Carpeta vacía"}</p>
                )}
                {visible.map((item) => {
                  const folder = item.mime === folderType;
                  const Icon = folder ? Folder : FileText;
                  return (
                    <div
                      key={item.id}
                      className="flex items-center gap-1 border-b border-[var(--border-subtle)] px-2 last:border-0 hover:bg-[var(--ui-hover)]"
                      draggable={editable}
                      onDragStart={(e) => e.dataTransfer.setData("application/x-companion", item.id)}
                      onDrop={(e) => {
                        const source = entries.find(
                          (v) => v.id === e.dataTransfer.getData("application/x-companion"),
                        );
                        if (folder && source) {
                          e.preventDefault();
                          e.stopPropagation();
                          move(source, item.id);
                        }
                      }}
                    >
                      <button
                        disabled={
                          item.id === pending?.item.id || (!folder && !canDownload && !selection)
                        }
                        className="flex min-w-0 flex-1 items-center gap-3 px-2 py-3 text-left"
                        onClick={() =>
                          folder
                            ? run(() => open(space, [...path, item]))
                            : selection
                              ? selection.toggle(space.id + "/" + item.id)
                              : download(item, true)
                        }
                      >
                        {folder ? (
                          <Folder className="size-5 shrink-0 text-[var(--ui-accent-ink)]" />
                        ) : canDownload &&
                          (item.mime.startsWith("image/") ||
                            /\.(png|jpe?g|webp|gif|avif)$/i.test(item.name)) ? (
                          <DriveThumb flavor={flavor} spaceId={space.id} itemId={item.id} />
                        ) : (
                          <Icon className="size-5 shrink-0 text-[var(--ui-accent-ink)]" />
                        )}
                        <span className="truncate">{item.name}</span>
                      </button>
                      {!folder && <span className={caption}>{formatBytes(item.bytes)}</span>}
                      {pickButton(item.id, "Vincular")}
                      {!selection && !folder && canDownload && (
                        <button
                          className={button}
                          aria-label={"Descargar " + item.name}
                          onClick={() => download(item)}
                        >
                          <Download className={icon} />
                        </button>
                      )}
                      {!selection && (
                        <button
                          type="button"
                          className={button + (shareItemId === item.id ? " ui-accent-soft" : "")}
                          aria-label={"Compartir " + item.name}
                          title="Compartir en chat, tarea o planificador"
                          onClick={() =>
                            setShareItemId((cur) => (cur === item.id ? null : item.id))
                          }
                        >
                          <Share2 className={icon} />
                        </button>
                      )}
                      {editable && (
                        <button
                          className={button}
                          aria-label={"Mover " + item.name}
                          onClick={() => setPending({ item, parent })}
                        >
                          <FolderInput className={icon} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              {shareItemId && (() => {
                const targetShare = entries.find((e) => e.id === shareItemId);
                if (!targetShare) return null;
                return (
                  <div className="ui-panel flex flex-wrap items-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] p-2.5 text-xs">
                    <span className="mr-1 min-w-0 truncate font-bold">
                      Compartir “{targetShare.name}”
                    </span>
                    <button
                      type="button"
                      className={button + " ui-field min-h-8 px-2.5"}
                      onClick={() => shareDriveItem(targetShare, "task")}
                    >
                      <CheckSquare className="size-3.5" /> Tarea
                    </button>
                    <button
                      type="button"
                      className={button + " ui-field min-h-8 px-2.5"}
                      onClick={() => shareDriveItem(targetShare, "planner")}
                    >
                      <CalendarDays className="size-3.5" /> Planificador
                    </button>
                    <button
                      type="button"
                      className={button + " ui-field min-h-8 px-2.5"}
                      onClick={() => shareDriveItem(targetShare, "chat")}
                    >
                      <MessageSquare className="size-3.5" /> Copiar para chat
                    </button>
                    <button
                      type="button"
                      className={button + " ui-field min-h-8 px-2.5"}
                      onClick={() => shareDriveItem(targetShare, "copy")}
                    >
                      <Link2 className="size-3.5" /> Enlace
                    </button>
                  </div>
                );
              })()}
              <p className={caption}>
                {editable
                  ? "Arrastrá archivos para subirlos o mové elementos entre carpetas del espacio. "
                  : ""}
                Se muestran los archivos gestionados por Companion.
              </p>
            </>
          )}
        </fieldset>
      </div>
    </FluidDrawer>
    <DrivePreviewWindows
      previews={previews}
      onFocus={focusPreview}
      onClose={closePreview}
      onCloseAll={closeAllPreviews}
    />
    </>
  );
}

function DriveThumb({
  flavor,
  spaceId,
  itemId,
}: {
  flavor: string;
  spaceId: string;
  itemId: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return <FileText className="size-5 shrink-0 text-[var(--ui-accent-ink)]" />;
  }
  const src =
    "/api/drive?" +
    new URLSearchParams({ thumb: "1", flavor, space: spaceId, item: itemId }).toString();
  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className="size-10 shrink-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] object-cover"
    />
  );
}

function Meter({ value }: { value: number }) {
  return (
    <div>
      <div className="h-1.5 overflow-hidden rounded-full bg-[var(--border-subtle)]">
        <div
          className={value >= 85 ? "h-full bg-amber-500" : "h-full bg-[var(--ui-accent-ink)]"}
          style={{ width: value + "%" }}
        />
      </div>
      {value >= 85 && (
        <p className="mt-1 text-xs font-bold">Atención · {Math.round(value)} % del espacio utilizado</p>
      )}
    </div>
  );
}
