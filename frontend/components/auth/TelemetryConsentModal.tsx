"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BarChart3, ShieldCheck } from "lucide-react";
import {
  TELEMETRY_CONSENT_VERSION,
  clearPendingSignupConsent,
  readCachedConsent,
  readPendingSignupConsent,
  writeCachedConsent,
} from "@/lib/activity/consent";

interface TelemetryConsentGateProps {
  userId: string | null;
  onConsentChange: (optIn: boolean) => void;
}

/**
 * Resuelve el consentimiento único de telemetría (DB fuente de verdad + caché en localStorage):
 * - Si el usuario ya respondió en DB o en su solicitud de registro, no vuelve a preguntar nunca.
 * - Si aún no respondió, muestra un aviso limpio de 1 sola vez.
 */
export function TelemetryConsentGate({
  userId,
  onConsentChange,
}: TelemetryConsentGateProps) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!userId) {
      onConsentChange(false);
      return;
    }

    let cancelled = false;
    const cached = readCachedConsent(userId);
    if (cached) {
      onConsentChange(cached.optIn);
      return;
    }

    const persistDecision = async (optIn: boolean) => {
      const res = await fetch("/api/activity/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ optIn }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        decidedAt?: string;
        version?: string;
      };
      writeCachedConsent(userId, {
        version: data.version ?? TELEMETRY_CONSENT_VERSION,
        optIn,
        decidedAt: data.decidedAt ?? new Date().toISOString(),
      });
      if (!cancelled) onConsentChange(optIn);
    };

    void (async () => {
      try {
        const res = await fetch("/api/activity/consent", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          answered?: boolean;
          optIn?: boolean;
          version?: string;
          decidedAt?: string | null;
        };
        if (cancelled) return;

        if (data.answered) {
          const optIn = Boolean(data.optIn);
          writeCachedConsent(userId, {
            version: data.version ?? TELEMETRY_CONSENT_VERSION,
            optIn,
            decidedAt: data.decidedAt ?? new Date().toISOString(),
          });
          onConsentChange(optIn);
          return;
        }

        const pending = readPendingSignupConsent();
        if (pending !== null) {
          clearPendingSignupConsent();
          await persistDecision(pending);
          return;
        }

        setOpen(true);
      } catch {
        /* nunca bloquear la app por el aviso de telemetría */
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userId, onConsentChange]);

  const handleChoose = async (optIn: boolean) => {
    if (!userId || saving) return;
    setSaving(true);
    try {
      const res = await fetch("/api/activity/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ optIn }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        decidedAt?: string;
        version?: string;
      };
      writeCachedConsent(userId, {
        version: data.version ?? TELEMETRY_CONSENT_VERSION,
        optIn,
        decidedAt: data.decidedAt ?? new Date().toISOString(),
      });
      onConsentChange(optIn);
      setOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          data-telemetry-ignore
          className="fixed inset-0 z-[180] flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            className="centro-ia-shell w-full max-w-md space-y-4 rounded-3xl border border-[var(--border-subtle)] p-5 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <div className="ui-modal-icon-badge flex size-10 shrink-0 items-center justify-center rounded-2xl">
                <BarChart3 className="size-5" />
              </div>
              <div className="space-y-1">
                <h2 className="font-editorial text-lg font-bold text-[var(--text-primary)]">
                  ¡Hola! Soy Ian 👋
                </h2>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  Estoy recolectando métricas básicas de uso (qué pantallas se abren, qué botones se usan más, desde qué dispositivo entrás y cuántas veces se copia algo) para seguir puliendo Companion y hacerte el día a día más fácil. ¿Me das una mano con eso?
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-[11px] text-emerald-800 dark:text-emerald-200">
              <ShieldCheck className="mt-0.5 size-4 shrink-0" />
              <p className="leading-relaxed">
                Quedate tranquilo/a: <strong>nunca</strong> guardo contraseñas, API keys, el texto de tus chats ni lo que copiás. Es 100% opcional y te lo pregunto esta sola vez.
              </p>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleChoose(false)}
                className="centro-ia-card h-9 cursor-pointer rounded-xl px-3.5 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
              >
                Prefiero que no
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleChoose(true)}
                className="ui-action h-9 cursor-pointer rounded-xl px-4 text-xs font-bold disabled:opacity-50"
              >
                Sí, dale nomás
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
