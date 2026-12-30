"use client";

import React, { useState } from "react";
import { CheckCircle2, Loader2, ShieldX } from "lucide-react";

interface ConfirmDecisionFormProps {
  token: string;
  action: "approve" | "reject";
  flavorId?: string | null;
  confirmLabel: string;
}

export function ConfirmDecisionForm({
  token,
  action,
  flavorId,
  confirmLabel,
}: ConfirmDecisionFormProps) {
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const handleConfirm = async () => {
    if (submitting || result?.ok) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/signup-approval/decision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          action,
          flavor: flavorId ?? undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setResult({
          ok: false,
          message: json.error ?? "No se pudo procesar la decisión.",
        });
        return;
      }
      setResult({
        ok: true,
        message: json.message ?? "Decisión aplicada correctamente.",
      });
    } catch {
      setResult({
        ok: false,
        message: "Error de red al confirmar la decisión.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (result) {
    return (
      <div
        role="status"
        className={`rounded-2xl border p-4 text-sm font-semibold flex items-start gap-2.5 ${
          result.ok
            ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-900"
            : "border-rose-500/35 bg-rose-500/10 text-rose-900"
        }`}
      >
        {result.ok ? (
          <CheckCircle2 className="size-5 shrink-0 mt-0.5 text-emerald-700" />
        ) : (
          <ShieldX className="size-5 shrink-0 mt-0.5 text-rose-700" />
        )}
        <span>{result.message}</span>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => void handleConfirm()}
      disabled={submitting}
      className={`inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-55 ${
        action === "approve" ? "bg-[#141413]" : "bg-[#9b2226]"
      }`}
    >
      {submitting && <Loader2 className="size-4 animate-spin" />}
      {submitting ? "Confirmando…" : confirmLabel}
    </button>
  );
}
