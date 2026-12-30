"use client";

import React, { useEffect, useState } from "react";
import { ExternalLink, Eye, EyeOff, KeyRound, Loader2, Power, ShieldCheck, Trash2 } from "lucide-react";
import { ThemedModal } from "@/components/ui/ThemedModal";
import { AI_PROVIDER_DEFAULTS, type AiProviderId } from "@/lib/ai/providers/types";

export interface AiCredentialStatusItem {
  id: string;
  provider: AiProviderId;
  modelId: string;
  keyLast4: string;
  enabled: boolean;
  dailyRequestLimit: number;
  lastTestedAt: string | null;
  lastError: string | null;
}

export interface AiCredentialsStatus {
  ok: boolean;
  migrationPending?: boolean;
  encryptionReady?: boolean;
  configured: boolean;
  enabled: boolean;
  provider?: AiProviderId | null;
  modelId?: string | null;
  keyLast4?: string | null;
  dailyRequestLimit?: number;
  todayCount?: number;
  credentials: AiCredentialStatusItem[];
}

interface AiCredentialsModalProps {
  open: boolean;
  onClose: () => void;
  onUpdated: () => void;
  flavorName: string;
}

export function AiCredentialsModal({
  open,
  onClose,
  onUpdated,
  flavorName,
}: AiCredentialsModalProps) {
  const [status, setStatus] = useState<AiCredentialsStatus | null>(null);
  const [provider, setProvider] = useState<AiProviderId>("gemini");
  const [modelId, setModelId] = useState(AI_PROVIDER_DEFAULTS.gemini.defaultModel);
  const [apiKey, setApiKey] = useState("");
  const [dailyLimit, setDailyLimit] = useState(100);
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadStatus = async () => {
    try {
      const res = await fetch("/api/ai/credentials", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as AiCredentialsStatus;
      setStatus(data);
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch("/api/ai/credentials", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: AiCredentialsStatus | null) => {
        if (cancelled) return;
        setError(null);
        setNotice(null);
        if (data) setStatus(data);
      })
      .catch(() => {
        /* ignore */
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const handleSelectProvider = (next: AiProviderId) => {
    setProvider(next);
    setModelId(AI_PROVIDER_DEFAULTS[next].defaultModel);
    setError(null);
    setNotice(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await fetch("/api/ai/credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          apiKey: apiKey.trim(),
          modelId: modelId.trim(),
          dailyRequestLimit: dailyLimit,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "No se pudo validar o guardar la API key.");
        return;
      }
      setApiKey("");
      setNotice("Credencial validada, cifrada con AES-256-GCM y guardada.");
      await loadStatus();
      onUpdated();
    } catch {
      setError("Error de red al guardar la credencial.");
    } finally {
      setBusy(false);
    }
  };

  const handleToggleEnabled = async (item: AiCredentialStatusItem) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/ai/credentials", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: item.provider, enabled: !item.enabled }),
      });
      if (!res.ok) {
        setError("No se pudo actualizar el estado.");
        return;
      }
      await loadStatus();
      onUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (prov: AiProviderId) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/ai/credentials?provider=${encodeURIComponent(prov)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        setError("No se pudo eliminar la credencial.");
        return;
      }
      setNotice("Credencial eliminada.");
      await loadStatus();
      onUpdated();
    } finally {
      setBusy(false);
    }
  };

  const meta = AI_PROVIDER_DEFAULTS[provider];
  const keyPortal =
    provider === "gemini"
      ? { url: "https://aistudio.google.com/apikey", label: "Conseguir key en AI Studio" }
      : { url: "https://openrouter.ai/settings/keys", label: "Conseguir key en OpenRouter" };

  return (
    <ThemedModal
      open={open}
      onClose={onClose}
      ariaLabel="Credenciales de IA del flavor"
      title="API Key de IA (BYOK)"
      subtitle={`Aislada para ${flavorName} · cifrada con AES-256-GCM`}
      icon={<KeyRound className="h-4 w-4 text-[var(--ui-accent-ink)]" />}
      maxWidthClassName="max-w-lg"
      zIndexClassName="z-[160]"
    >
      <div className="space-y-4">
        {status?.migrationPending ? (
          <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-[var(--text-primary)]">
            Falta aplicar la migración <code>20261230003000_ai_credentials_and_runs.sql</code> en Supabase.
          </p>
        ) : null}

        {status?.encryptionReady === false ? (
          <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-[var(--text-primary)]">
            Falta configurar <code>AI_CREDENTIAL_ENCRYPTION_KEY</code> (o{" "}
            <code>META_TOKEN_ENCRYPTION_KEY</code>) en el servidor.
          </p>
        ) : null}

        {status?.credentials && status.credentials.length > 0 ? (
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Credenciales cargadas ({status.todayCount ?? 0} usos hoy)
            </p>
            {status.credentials.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                    <span className="capitalize">{item.provider}</span>
                    <span className="font-mono text-[10.5px] opacity-70">••••{item.keyLast4}</span>
                    {!item.enabled ? (
                      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9.5px] text-amber-600 dark:text-amber-300">
                        Pausada
                      </span>
                    ) : null}
                  </p>
                  <p className="truncate text-[10.5px] text-[var(--text-muted)]">
                    {item.modelId} · máx. {item.dailyRequestLimit}/día
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggleEnabled(item)}
                    title={item.enabled ? "Pausar IA (kill switch)" : "Reactivar IA"}
                    className="grid h-7 w-7 cursor-pointer place-items-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] disabled:opacity-50"
                  >
                    <Power className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDelete(item.provider)}
                    title="Eliminar credencial"
                    className="grid h-7 w-7 cursor-pointer place-items-center rounded-lg border border-[var(--border-subtle)] text-rose-500 hover:bg-rose-500/10 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : null}

        <form onSubmit={handleSave} className="space-y-3 border-t border-[var(--border-subtle)] pt-3">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1">
            {(["gemini", "openrouter"] as AiProviderId[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectProvider(id)}
                className={`cursor-pointer rounded-lg py-1.5 text-xs font-bold transition-colors ${
                  provider === id
                    ? "ui-action shadow-2xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {id === "gemini" ? "Gemini" : "OpenRouter"}
              </button>
            ))}
          </div>

          <div>
            <div className="mb-1 flex flex-wrap items-center justify-between gap-1.5">
              <label className="text-[11px] font-bold text-[var(--text-secondary)]">
                API key de {meta.label}
              </label>
              <a
                href={keyPortal.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--ui-accent-ink)] hover:border-[var(--ui-accent)] transition-colors"
              >
                {keyPortal.label}
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <div className="relative">
              <input
                type={showKey ? "text" : "password"}
                required
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={meta.placeholder}
                className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 pr-10 text-xs text-[var(--text-primary)] focus:border-[var(--ui-accent)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? "Ocultar key" : "Ver key"}
                className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[var(--text-secondary)]">
                Modelo
              </label>
              <input
                type="text"
                list={`ai-models-${provider}`}
                value={modelId}
                placeholder={meta.defaultModel}
                onChange={(e) => setModelId(e.target.value)}
                className="h-9 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--ui-accent)] focus:outline-none"
              />
              <datalist id={`ai-models-${provider}`}>
                {meta.models.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-[var(--text-secondary)]">
                Límite diario (requests)
              </label>
              <input
                type="number"
                min={1}
                max={5000}
                value={dailyLimit}
                onChange={(e) => setDailyLimit(Number(e.target.value) || 100)}
                className="h-9 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--ui-accent)] focus:outline-none"
              />
            </div>
          </div>

          {error ? (
            <p role="alert" className="text-xs font-semibold text-rose-500">
              {error}
            </p>
          ) : null}
          {notice ? (
            <p role="status" className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              {notice}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={busy || apiKey.trim().length < 12}
            className="ui-action inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl text-xs font-bold disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
            Probar, cifrar y guardar
          </button>
        </form>
      </div>
    </ThemedModal>
  );
}
