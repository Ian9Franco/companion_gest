"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Check, Loader2, ShieldAlert, X } from "lucide-react";

interface PendingActionRow {
  id: string;
  agent_label: string;
  author_badge: string;
  tool_name: string;
  summary: string;
  status: "pending" | "approved" | "rejected" | "expired";
  created_at: string;
  expires_at: string;
}

export function McpApprovalsPanel() {
  const [actions, setActions] = useState<PendingActionRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/mcp/approvals", { cache: "no-store" });
      const data = (await res.json()) as {
        ok?: boolean;
        actions?: PendingActionRow[];
        error?: string;
      };
      if (res.ok && data.ok) {
        setActions(data.actions ?? []);
      }
    } catch {
      /* ignore silent fetch failure if migration not yet applied */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const decide = async (id: string, decision: "approve" | "reject") => {
    setBusyId(id);
    setError(null);
    try {
      const res = await fetch("/api/mcp/approvals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, decision }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "No se pudo procesar la aprobación.");
        return;
      }
      await load();
    } catch {
      setError("Error de red al procesar la aprobación.");
    } finally {
      setBusyId(null);
    }
  };

  const pending = actions.filter((a) => a.status === "pending");
  if (!loading && pending.length === 0) return null;

  return (
    <div className="space-y-2">
      <h3 className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300">
        <span className="inline-flex items-center gap-1.5">
          <ShieldAlert className="size-3.5" />
          Aprobaciones humanas pendientes
        </span>
        <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-mono text-[10px]">
          {pending.length}
        </span>
      </h3>

      {error && (
        <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
          {error}
        </p>
      )}

      <div className="space-y-2">
        {loading ? (
          <div className="centro-ia-card flex items-center gap-2 rounded-2xl p-3 text-xs text-[var(--text-muted)]">
            <Loader2 className="size-3.5 animate-spin" /> Revisando aprobaciones…
          </div>
        ) : (
          pending.map((row) => (
            <div
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3"
            >
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-[var(--text-primary)]">{row.summary}</p>
                <p className="mt-0.5 text-[10.5px] text-[var(--text-secondary)]">
                  Solicitado por <strong>{row.author_badge || row.agent_label}</strong> ·{" "}
                  <code className="font-mono text-[10px]">{row.tool_name}</code>
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={busyId === row.id}
                  onClick={() => void decide(row.id, "reject")}
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-bold text-[var(--text-primary)] hover:bg-rose-500/15 disabled:opacity-50"
                >
                  <X className="size-3" /> Rechazar
                </button>
                <button
                  type="button"
                  disabled={busyId === row.id}
                  onClick={() => void decide(row.id, "approve")}
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[11px] font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {busyId === row.id ? (
                    <Loader2 className="size-3 animate-spin" />
                  ) : (
                    <Check className="size-3" />
                  )}
                  Aprobar
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
