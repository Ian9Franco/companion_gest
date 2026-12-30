"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { UserCheck, UserX } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase/client";
import { FLAVORS, isValidFlavorId } from "@/lib/flavors";
import {
  filterPendingRowsByManagedFlavors,
  getManagedFlavorOptions,
} from "@/lib/signupApproval/authorization";

const CLIENT_SCOPE_LABELS: Record<string, string> = {
  all: "Cliente completo",
  IG: "Instagram",
  FB: "Facebook",
  TT: "TikTok",
  LI: "LinkedIn",
  YT: "YouTube",
  EM: "Mail",
  X: "X / Threads",
  web: "Web",
  dis: "Diseño",
  pub: "Publicación",
  vid: "Video",
  ads: "Publicidad",
  seo: "SEO",
  marketing: "Marketing",
  other: "Otro",
};

type PendingRow = {
  key: string;
  kind: "signup" | "flavor_access" | "client_access";
  user_id: string;
  email: string;
  display_name: string;
  flavor_id: string | null;
  created_at: string;
  request_id?: string;
  client_id?: string;
  client_name?: string;
  scopes?: string[];
};

interface SignupApprovalsPanelProps {
  userId?: string;
}

export function SignupApprovalsPanel({ userId }: SignupApprovalsPanelProps) {
  const [rows, setRows] = useState<PendingRow[]>([]);
  const [managedFlavorIds, setManagedFlavorIds] = useState<string[]>([]);
  const [checkedAccess, setCheckedAccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [selectedFlavorByKey, setSelectedFlavorByKey] = useState<Record<string, string>>({});

  const managedFlavors = useMemo(
    () => getManagedFlavorOptions(managedFlavorIds, FLAVORS),
    [managedFlavorIds],
  );

  const load = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !userId) {
      setManagedFlavorIds([]);
      setRows([]);
      setCheckedAccess(true);
      return;
    }

    setLoading(true);
    setError("");

    const { data: adminRows, error: adminErr } = await supabase
      .from("user_flavors")
      .select("flavor_id")
      .eq("user_id", userId)
      .eq("role", "admin");

    if (adminErr) {
      setLoading(false);
      setManagedFlavorIds([]);
      setRows([]);
      setCheckedAccess(true);
      setError(adminErr.message);
      return;
    }

    const adminFlavorIds = Array.from(
      new Set(
        ((adminRows as { flavor_id: string }[]) ?? [])
          .map((r) => String(r.flavor_id ?? "").trim())
          .filter((id) => isValidFlavorId(id)),
      ),
    );

    setManagedFlavorIds(adminFlavorIds);
    setCheckedAccess(true);

    if (adminFlavorIds.length === 0) {
      setRows([]);
      setLoading(false);
      return;
    }

    const [signupsRes, flavorReqsRes, clientReqsRes] = await Promise.all([
      supabase.rpc("admin_list_pending_signups"),
      supabase.rpc("admin_list_pending_flavor_requests"),
      supabase.rpc("admin_list_pending_client_access_requests"),
    ]);
    setLoading(false);
    if (signupsRes.error) {
      setError(signupsRes.error.message);
      return;
    }

    const signupRows: PendingRow[] = (
      (signupsRes.data as Omit<PendingRow, "key" | "kind">[]) ?? []
    ).map((r) => ({
      ...r,
      kind: "signup",
      key: `signup:${r.user_id}`,
    }));

    const flavorRows: PendingRow[] = (
      (flavorReqsRes.data as Omit<PendingRow, "key" | "kind">[]) ?? []
    ).map((r) => ({
      ...r,
      kind: "flavor_access",
      key: `flavor:${r.user_id}:${r.flavor_id}`,
    }));

    if (clientReqsRes.error) {
      setError(clientReqsRes.error.message);
      return;
    }

    type ClientAccessRow = {
      request_id: string;
      client_id: string;
      client_name: string;
      user_id: string;
      email: string;
      display_name: string;
      flavor_id: string;
      scopes: string[];
      created_at: string;
    };
    const clientRows: PendingRow[] = (
      (clientReqsRes.data as ClientAccessRow[]) ?? []
    ).map((r) => ({
      kind: "client_access" as const,
      key: `client:${r.request_id}`,
      user_id: r.user_id,
      email: r.email,
      display_name: r.display_name,
      flavor_id: r.flavor_id,
      created_at: r.created_at,
      request_id: r.request_id,
      client_id: r.client_id,
      client_name: r.client_name,
      scopes: r.scopes,
    }));

    const combined = filterPendingRowsByManagedFlavors(
      [...signupRows, ...flavorRows, ...clientRows],
      adminFlavorIds,
    ).sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    setRows(combined);
  }, [userId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const decide = async (row: PendingRow, decision: "approved" | "rejected") => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setError("");

    if (row.kind === "signup") {
      const chosenFlavor = row.flavor_id || selectedFlavorByKey[row.key] || "";
      if (decision === "approved" && !chosenFlavor) {
        setError("Elegí un espacio (flavor) antes de aprobar esta solicitud.");
        return;
      }
      const targetFlavorId =
        decision === "approved"
          ? chosenFlavor
          : chosenFlavor || managedFlavorIds[0] || null;

      setBusyKey(row.key);
      const { data: sessionData } = await supabase.auth.getSession();
      const jwt = sessionData.session?.access_token;
      if (!jwt) {
        setBusyKey(null);
        setError("Sesión inválida. Volvé a iniciar sesión.");
        return;
      }
      const res = await fetch("/api/signup-approval/admin-decide", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${jwt}`,
        },
        body: JSON.stringify({
          userId: row.user_id,
          decision,
          targetFlavorId,
        }),
      });
      const payload = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;
      setBusyKey(null);
      if (!res.ok || !payload?.ok) {
        setError(payload?.error ?? "No se pudo actualizar la solicitud.");
        return;
      }
      setRows((prev) => prev.filter((item) => item.key !== row.key));
      return;
    }

    setBusyKey(row.key);
    const { data, error: rpcError } =
      row.kind === "client_access"
        ? await supabase.rpc("admin_set_client_access", {
            p_client_id: row.client_id,
            p_user_id: row.user_id,
            p_action: decision === "approved" ? "approve" : "reject",
            p_request_id: row.request_id,
          })
        : await supabase.rpc("admin_apply_flavor_access", {
            p_user_id: row.user_id,
            p_target_flavor: row.flavor_id,
            p_decision: decision,
          });
    setBusyKey(null);
    if (row.kind === "client_access") {
      if (rpcError) {
        setError(rpcError.message);
        return;
      }
    } else if (rpcError || !data?.ok) {
      setError(rpcError?.message ?? "No se pudo actualizar la solicitud.");
      return;
    }
    if (row.kind !== "client_access" && row.email) {
      void fetch("/api/signup-approval/notify-applicant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: row.email,
          name: row.display_name,
          flavor_id: row.flavor_id,
          decision,
        }),
      }).catch(() => {});
    }
    setRows((prev) => prev.filter((item) => item.key !== row.key));
  };

  if (!checkedAccess || managedFlavorIds.length === 0) return null;

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 space-y-3">
      <div>
        <h3 className="text-sm font-bold text-[var(--text-primary)]">Solicitudes de acceso</h3>
        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
          Cuentas nuevas, acceso a otras agencias y pedidos de acceso a clientes.
        </p>
      </div>
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
      {loading ? (
        <p className="text-xs text-[var(--text-muted)]">Cargando...</p>
      ) : rows.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">No hay solicitudes pendientes.</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((row) => (
            <li
              key={row.key}
              className="flex flex-col sm:flex-row sm:items-center gap-2 justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                    {row.display_name || "Sin nombre"}
                  </p>
                  <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                    {row.kind === "client_access"
                      ? "Cliente"
                      : row.kind === "flavor_access"
                        ? "Otra agencia"
                        : "Nueva cuenta"}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] truncate">{row.email}</p>
                <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] mt-0.5">
                  {row.flavor_id
                    ? (FLAVORS[row.flavor_id]?.agencyName ?? row.flavor_id)
                    : "Sin espacio asignado"}
                  {row.kind === "client_access" && row.client_name
                    ? ` · ${row.client_name}`
                    : ""}
                </p>
                {row.kind === "signup" && !row.flavor_id ? (
                  <div className="mt-2">
                    <select
                      aria-label={`Elegir espacio para ${row.display_name || row.email}`}
                      value={selectedFlavorByKey[row.key] ?? ""}
                      onChange={(e) =>
                        setSelectedFlavorByKey((prev) => ({
                          ...prev,
                          [row.key]: e.target.value,
                        }))
                      }
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                    >
                      <option value="">Elegir espacio…</option>
                      {managedFlavors.map((fl) => (
                        <option key={fl.id} value={fl.id}>
                          {fl.agencyName}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
                {row.kind === "client_access" && row.scopes?.length ? (
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    {row.scopes.map((code) => CLIENT_SCOPE_LABELS[code] ?? code).join(" · ")}
                  </p>
                ) : null}
              </div>
              <div className="flex gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busyKey === row.key}
                  onClick={() => void decide(row, "approved")}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 text-white text-xs font-bold px-3 py-2 cursor-pointer disabled:opacity-50"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  Aceptar
                </button>
                <button
                  type="button"
                  disabled={busyKey === row.key}
                  onClick={() => void decide(row, "rejected")}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-800 text-white text-xs font-bold px-3 py-2 cursor-pointer disabled:opacity-50"
                >
                  <UserX className="w-3.5 h-3.5" />
                  Rechazar
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}