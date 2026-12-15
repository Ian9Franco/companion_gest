"use client";

import React, { useCallback, useEffect, useState } from "react";
import { UserCheck, UserX } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase/client";
import { FLAVORS } from "@/lib/flavors";

type PendingRow = {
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
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !isAdmin) return;
    setLoading(true);
    setError("");
    const { data, error: rpcError } = await supabase.rpc("admin_list_pending_signups");
    setLoading(false);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    setRows((data as PendingRow[]) ?? []);
  }, [isAdmin]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const decide = async (userId: string, decision: "approved" | "rejected") => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setBusyId(userId);
    const { data, error: rpcError } = await supabase.rpc("admin_apply_signup_approval", {
      p_user_id: userId,
      p_decision: decision,
    });
    setBusyId(null);
    if (rpcError || !data?.ok) {
      setError(rpcError?.message ?? "No se pudo actualizar la solicitud.");
      return;
    }
    const row = rows.find((r) => r.user_id === userId);
    if (row?.email) {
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
    setRows((prev) => prev.filter((row) => row.user_id !== userId));
  };

  if (!isAdmin) return null;

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 space-y-3">
      <div>
        <h3 className="text-sm font-bold text-[var(--text-primary)]">Solicitudes de acceso</h3>
        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
          Cuentas pendientes de aprobación en tu agencia.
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
              key={row.user_id}
              className="flex flex-col sm:flex-row sm:items-center gap-2 justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                  {row.display_name || "Sin nombre"}
                </p>
                <p className="text-xs text-[var(--text-secondary)] truncate">{row.email}</p>
                <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] mt-0.5">
                  {FLAVORS[row.flavor_id]?.agencyName ?? row.flavor_id}
                </p>
              </div>
              <div className="flex gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busyId === row.user_id}
                  onClick={() => void decide(row.user_id, "approved")}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 text-white text-xs font-bold px-3 py-2 cursor-pointer disabled:opacity-50"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  Aceptar
                </button>
                <button
                  type="button"
                  disabled={busyId === row.user_id}
                  onClick={() => void decide(row.user_id, "rejected")}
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