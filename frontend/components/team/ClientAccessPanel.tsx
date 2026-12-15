"use client";

import { useRef, useState } from "react";
import { KeyRound, RefreshCw, X } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { getSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { FLAVORS } from "@/lib/flavors";

const labels: Record<string, string> = {
  all: "Cliente completo",
  IG: "Instagram", FB: "Facebook", TT: "TikTok", LI: "LinkedIn",
  YT: "YouTube", EM: "Mail", X: "X / Threads", web: "Web",
  dis: "Diseño", pub: "Publicación", vid: "Video", ads: "Publicidad",
  seo: "SEO y analítica", marketing: "Marketing digital", other: "Otro servicio",
};

type Assignment = { client_id: string; user_id: string; scopes: string[] };
type Request = Assignment & {
  id: string;
  status: "pending" | "rejected";
  created_at: string;
  flavor_id?: string;
};
type Directory = {
  flavor: string;
  admin: boolean;
  clients: { id: string; name: string; detected: string[]; full_ids: string[] }[];
  assignments: Assignment[];
  members: { id: string; name: string }[];
  requests: Request[];
};

const describe = (scopes: string[]) => scopes.map((code) => labels[code]).join(" · ");
const field = "w-full min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm text-[var(--text-primary)]";
const action = "ui-action inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-50 disabled:cursor-default";

export function ClientAccessPanel({ compact = false }: { compact?: boolean }) {
  const { currentUser, selectedFlavorId, syncNow } = useAppStore();
  const dialog = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<Directory>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [clientId, setClientId] = useState("");
  const [memberId, setMemberId] = useState("");
  const [selection, setSelection] = useState<string[]>();

  if (!currentUser || !isSupabaseConfigured()) return null;
  const admin = currentUser.appRole === "admin";
  const target = admin ? memberId : currentUser.id;
  const clients = data?.clients.filter((c) => c.name.toLowerCase().includes(query.trim().toLowerCase())) ?? [];
  const client = clients.find((c) => c.id === clientId);
  const matches = (a: Assignment) => a.user_id === target && a.client_id === client?.id;
  const request = data?.requests.find(matches);
  const pending = request?.status === "pending" ? request : undefined;
  const assigned = client?.full_ids.includes(target) ? ["all"] : data?.assignments.find(matches)?.scopes ?? [];
  const selected = selection ?? (admin ? assigned : []);
  const unchanged = assigned.length === selected.length && assigned.every((code) => selected.includes(code));

  async function load(message = "") {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setBusy(true);
    setError("");
    setNotice("");
    const result = await supabase.rpc("list_client_access");
    setBusy(false);
    setSelection(undefined);
    if (result.error || result.data?.flavor !== selectedFlavorId || result.data.admin !== admin) {
      setData(undefined);
      setError("No pudimos cargar los accesos. Actualizá la página e intentá de nuevo.");
      return;
    }
    setData(result.data);
    setNotice(message);
    if (message) syncNow();
  }

  async function save(kind: "request" | "approve" | "reject" | "set", row?: Request) {
    const supabase = getSupabaseClient();
    if (!supabase || busy) return;
    if (kind === "set" && !selected.length && !window.confirm("¿Querés quitarle todo el acceso a este cliente?")) return;
    setBusy(true);
    setError("");
    setNotice("");
    const result = kind === "request"
      ? await supabase.rpc("request_client_access", { p_client_id: clientId, p_scopes: selected })
      : await supabase.rpc("admin_set_client_access", {
          p_client_id: row?.client_id ?? clientId,
          p_user_id: row?.user_id ?? target,
          p_action: kind,
          p_request_id: row?.id ?? pending?.id ?? null,
          p_scopes: kind === "set" ? selected : null,
          p_expected: kind === "set" ? assigned : null,
        });
    if (result.error) {
      setBusy(false);
      setError(result.error.code === "23505" || result.error.code === "P0002"
        ? "Ya cambió esta solicitud o asignación. Actualizá la lista para revisarla."
        : "No pudimos guardar el cambio. Actualizá la lista e intentá de nuevo.");
      return;
    }
    await load({
      request: "Solicitud enviada.", approve: "Solicitud aceptada.",
      reject: "Solicitud rechazada.", set: selected.length ? "Accesos guardados." : "Acceso eliminado.",
    }[kind]);
  }

  function options(codes: string[]) {
    return codes.map((code) => (
      <button
        key={code}
        type="button"
        className="ui-option cursor-pointer rounded-full border border-[var(--border-subtle)] px-3 py-2 text-xs font-semibold disabled:opacity-50"
        aria-pressed={selected.includes(code)}
        disabled={!admin && assigned.includes(code)}
        onClick={() => {
          setNotice("");
          setSelection(selected.includes(code) ? selected.filter((s) => s !== code)
            : code === "all" ? ["all"] : [...selected.filter((s) => s !== "all"), code]);
        }}
      >
        {labels[code]}
      </button>
    ));
  }

  const button = (
    <button type="button" className={action} onClick={() => {
      dialog.current?.showModal();
      void load();
    }}>
      <KeyRound className="size-4" />
      {admin ? "Gestionar accesos" : "Solicitar acceso"}
    </button>
  );

  return (
    <>
      {compact ? button : (
        <section className="ui-panel space-y-2 rounded-2xl p-4">
          <h3 className="text-sm font-bold">Acceso a clientes</h3>
          <p className="text-xs text-[var(--text-secondary)]">
            {admin ? "Revisá las solicitudes y asigná plataformas o servicios." : "Buscá un cliente del equipo y pedí acceso a lo que necesitás."}
          </p>
          {button}
        </section>
      )}
      <dialog ref={dialog} aria-label="Acceso a clientes"
        className="ui-panel m-auto max-h-[90dvh] w-[min(94vw,38rem)] overflow-y-auto rounded-3xl text-sm backdrop:bg-black/50">
        <header className="sticky top-0 z-10 flex items-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-4">
          <h2 className="font-editorial mr-auto text-xl font-bold">Acceso a clientes</h2>
          <button type="button" disabled={busy} aria-label="Actualizar lista" className="ui-row-control rounded-full p-2 cursor-pointer"
            onClick={() => void load("Lista actualizada.")}>
            <RefreshCw className={busy ? "size-4 animate-spin" : "size-4"} />
          </button>
          <button type="button" aria-label="Cerrar" className="ui-row-control rounded-full p-2 cursor-pointer" onClick={() => dialog.current?.close()}>
            <X className="size-4" />
          </button>
        </header>
        <fieldset disabled={busy} className="min-w-0 space-y-4 p-5 disabled:opacity-70">
          {error && <p role="alert" className="font-semibold">{error}</p>}
          <p role="status" className="empty:hidden text-xs font-semibold">{busy ? "Actualizando…" : notice}</p>
          {data && admin && (
            <section className="space-y-2 border-b border-[var(--border-subtle)] pb-4">
              <h3 className="font-bold">Solicitudes pendientes ({data.requests.length})</h3>
              {data.requests.map((row) => (
                <div key={row.id} className="space-y-2 rounded-xl bg-[var(--bg-canvas)] p-3">
                  <p className="font-semibold">
                    {data.members.find((m) => m.id === row.user_id)?.name ?? "Cuenta inactiva"} · {data.clients.find((c) => c.id === row.client_id)?.name}
                  </p>
                  <p className="text-xs">
                    {describe(row.scopes)} · {new Date(row.created_at).toLocaleDateString("es-AR")}
                    {row.flavor_id && row.flavor_id !== data.flavor ? (
                      <> · {FLAVORS[row.flavor_id]?.agencyName ?? row.flavor_id}</>
                    ) : null}
                  </p>
                  <div className="flex gap-2">
                    <button type="button" className={action} onClick={() => void save("approve", row)}>Aceptar</button>
                    <button type="button" className="ui-row-control cursor-pointer rounded-full px-3 text-xs font-bold" onClick={() => void save("reject", row)}>Rechazar</button>
                  </div>
                </div>
              ))}
            </section>
          )}
          {data && (
            <>
              <h3 className="font-bold">{admin ? "Asignación directa" : "Clientes del equipo"}</h3>
              <input type="search" className={field} aria-label="Buscar cliente" placeholder="Buscar por nombre…"
                value={query} onChange={(e) => {
                  setQuery(e.target.value);
                  setClientId("");
                  setSelection(undefined);
                  setNotice("");
                }} />
              <div className="max-h-44 overflow-y-auto rounded-xl border border-[var(--border-subtle)] p-1">
                {clients.length === 0 && <p className="p-3 text-xs">No hay clientes para mostrar.</p>}
                {clients.map((c) => {
                  const state = data.requests.find((r) => r.client_id === c.id);
                  const mine = data.assignments.find((a) => a.client_id === c.id);
                  return (
                    <button type="button" key={c.id} aria-pressed={c.id === clientId}
                      className="ui-row-control block w-full cursor-pointer rounded-lg px-3 py-2 text-left"
                      onClick={() => { setClientId(c.id); setSelection(undefined); setNotice(""); }}>
                      <span className="font-bold">{c.name}</span>
                      {!admin && <span className="ml-2 text-xs">
                        {state?.status === "pending" ? "Pendiente" : state?.status === "rejected" ? "Rechazada"
                          : c.full_ids.includes(target) ? "Acceso completo" : mine ? "Acceso parcial" : ""}
                      </span>}
                      {c.detected.length > 0 && <span className="block text-xs font-normal">{describe(c.detected)}</span>}
                    </button>
                  );
                })}
              </div>
              {client && (
                <section className="space-y-3">
                  <h4 className="font-bold">{client.name}</h4>
                  {admin && (
                    <select className={field} aria-label="Integrante" value={memberId}
                      onChange={(e) => { setMemberId(e.target.value); setSelection(undefined); setNotice(""); }}>
                      <option value="">Elegí un integrante</option>
                      {data.members.map((m) => {
                        const scopes = data.assignments.find((a) => a.client_id === client.id && a.user_id === m.id)?.scopes;
                        const current = client.full_ids.includes(m.id) ? "Acceso completo" : scopes && describe(scopes);
                        return <option key={m.id} value={m.id}>{m.name}{current ? " · " + current : ""}</option>;
                      })}
                    </select>
                  )}
                  {target && (
                    <>
                      <p className="text-xs">Acceso actual · {describe(assigned) || "Sin acceso"}</p>
                      {pending && <p className="text-xs font-bold">Solicitud pendiente · {describe(pending.scopes)}</p>}
                      {request?.status === "rejected" && <p className="text-xs">Se rechazó tu pedido de {describe(request.scopes)}. Podés volver a solicitarlo.</p>}
                      {(admin || (!pending && !assigned.includes("all"))) && (
                        <>
                          <p className="text-xs text-[var(--text-secondary)]">
                            Elegí una o más opciones. El acceso parcial incluye la ficha, los recursos y las tareas que coincidan con alguna de las opciones.
                          </p>
                          <div className="flex flex-wrap gap-2">{options(["all", ...client.detected])}</div>
                          <details>
                            <summary className="cursor-pointer text-xs font-semibold">Otras plataformas y servicios</summary>
                            <div className="mt-2 flex flex-wrap gap-2">
                              {options(Object.keys(labels).filter((s) => s !== "all" && !client.detected.includes(s)))}
                            </div>
                          </details>
                          {selected.length > 0 && <p className="text-xs font-bold">Selección · {describe(selected)}</p>}
                          {admin && pending && <p className="text-xs">Al guardar, se cierra la solicitud pendiente.</p>}
                          <button type="button" className={action} disabled={admin ? unchanged : !selected.length}
                            onClick={() => void save(admin ? "set" : "request")}>
                            {admin ? !selected.length && assigned.length ? "Quitar acceso" : "Guardar accesos" : "Enviar solicitud"}
                          </button>
                        </>
                      )}
                    </>
                  )}
                </section>
              )}
            </>
          )}
        </fieldset>
      </dialog>
    </>
  );
}
