"use client";

import React, { useCallback, useEffect, useState } from "react";
import { UserCheck, UserX } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase/client";
import { FLAVORS } from "@/lib/flavors";

type PendingRow = {
  key: string;
  kind: "signup" | "flavor_access";
  user_id: string;
  email: string;
  display_name: string;
  flavor_id: string;
  created_at: string;
};

interface SignupApprovalsPanelProps {
  isAdmin: boolean;
}

export function SignupApprovalsPanel({ isAdmin }: SignupApprovalsPanelProps) {
  const [rows, setRows] = useState<PendingRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !isAdmin) return;
    setLoading(true);
    setError("");
    const [signupsRes, flavorReqsRes] = await Promise.all([
      supabase.rpc("admin_list_pending_signups"),
      supabase.rpc("admin_list_pending_flavor_requests"),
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

    const combined = [...signupRows, ...flavorRows].sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    setRows(combined);
  }, [isAdmin]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const decide = async (row: PendingRow, decision: "approved" | "rejected") => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setBusyKey(row.key);
    const { data, error: rpcError } =
      row.kind === "flavor_access"
        ? await supabase.rpc("admin_apply_flavor_access", {
            p_user_id: row.user_id,
            p_target_flavor: row.flavor_id,
            p_decision: decision,
          })
        : await supabase.rpc("admin_apply_signup_approval", {
            p_user_id: row.user_id,
            p_decision: decision,
          });
    setBusyKey(null);
    if (rpcError || !data?.ok) {
      setError(rpcError?.message ?? "No se pudo actualizar la solicitud.");
      return;
    }
    if (row.email) {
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

  if (!isAdmin) return null;

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 space-y-3">
      <div>
        <h3 className="text-sm font-bold text-[var(--text-primary)]">Solicitudes de acceso</h3>
        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
          Cuentas nuevas y solicitudes de acceso desde otras agencias.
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
                    {row.kind === "flavor_access" ? "Otra agencia" : "Nueva cuenta"}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] truncate">{row.email}</p>
                <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] mt-0.5">
                  {FLAVORS[row.flavor_id]?.agencyName ?? row.flavor_id}
                </p>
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