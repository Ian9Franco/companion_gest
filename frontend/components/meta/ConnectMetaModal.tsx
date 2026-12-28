"use client";

import React, { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Plug,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { MOTION_SPRINGS } from "@/lib/motion/presets";

export type MetaCredentialItem = {
  id: string;
  label: string | null;
  status: "active" | "invalid";
  tokenLast4: string | null;
  lastTestedAt: string | null;
  lastErrorCode?: string | null;
  accountsCount: number;
  createdAt?: string | null;
};

export type MetaCredentialsStatus = {
  source: "db" | "env" | "legacy" | "none";
  status: "active" | "invalid" | "none";
  tokenLast4: string | null;
  lastTestedAt: string | null;
  lastErrorCode?: string | null;
  accountsCount: number;
  rateLimitedUntil: string | null;
  encryptionReady: boolean;
  envTokensCount?: number;
  credentials?: MetaCredentialItem[];
};

type DetectedAccount = {
  id: string;
  name?: string;
  currency?: string;
  account_status?: number;
};

interface ConnectMetaModalProps {
  open: boolean;
  onClose: () => void;
  onChanged?: () => void;
}

export function MetaCredentialBadge({
  className = "",
  surface = "auto",
}: {
  className?: string;
  surface?: "auto" | "light" | "dark";
}) {
  const [info, setInfo] = useState<MetaCredentialsStatus | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/meta/credentials", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: MetaCredentialsStatus | null) => {
        if (!cancelled && data) setInfo(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!info) return null;

  const toneClass = (kind: "invalid" | "db" | "env") => {
    if (surface === "light") {
      if (kind === "invalid") return "border-rose-700/40 bg-rose-600/15 text-rose-900";
      if (kind === "db") return "border-emerald-700/40 bg-emerald-600/15 text-emerald-900";
      return "border-sky-700/40 bg-sky-600/15 text-sky-900";
    }
    if (surface === "dark") {
      if (kind === "invalid") return "border-rose-400/40 bg-rose-500/20 text-rose-100";
      if (kind === "db") return "border-emerald-400/40 bg-emerald-500/20 text-emerald-100";
      return "border-sky-400/40 bg-sky-500/20 text-sky-100";
    }
    if (kind === "invalid") return "border-rose-500/35 bg-rose-500/15 text-rose-700 dark:text-rose-300";
    if (kind === "db") return "border-emerald-500/35 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
    return "border-sky-500/35 bg-sky-500/15 text-sky-700 dark:text-sky-300";
  };

  if (info.status === "invalid") {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${toneClass("invalid")} ${className}`}
      >
        <AlertTriangle className="size-2.5" />
        Reconectar
      </span>
    );
  }

  if (info.source === "db") {
    const count = info.credentials?.length ?? 1;
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${toneClass("db")} ${className}`}
      >
        <CheckCircle2 className="size-2.5" />
        Workspace
        {count > 1
          ? ` · ${count} tokens`
          : info.tokenLast4
            ? ` · ••••${info.tokenLast4}`
            : ""}
      </span>
    );
  }

  if (info.source === "env" || info.source === "legacy") {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${toneClass("env")} ${className}`}
      >
        <ShieldCheck className="size-2.5" />
        Env
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-muted)] ${className}`}
    >
      Sin token
    </span>
  );
}

export function ConnectMetaModal({ open, onClose, onChanged }: ConnectMetaModalProps) {
  const [status, setStatus] = useState<MetaCredentialsStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [token, setToken] = useState("");
  const [label, setLabel] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [runBackfill30, setRunBackfill30] = useState(false);
  const [disconnectingId, setDisconnectingId] = useState<string | null>(null);
  const [formMode, setFormMode] = useState<"closed" | "add" | "replace">("closed");
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [testedToken, setTestedToken] = useState<string | null>(null);
  const [testedAccounts, setTestedAccounts] = useState<DetectedAccount[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const closeTimerRef = React.useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current != null) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  const loadStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const res = await fetch("/api/meta/credentials", { cache: "no-store" });
      const data = (await res.json()) as MetaCredentialsStatus & { error?: string };
      if (!res.ok) throw new Error(data.error || "No se pudo leer el estado de conexión.");
      setStatus(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error cargando estado.");
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setNotice(null);
    setTestedToken(null);
    setTestedAccounts(null);
    setToken("");
    setLabel("");
    setShowToken(false);
    setFormMode("closed");
    setReplacingId(null);
    void loadStatus();
  }, [open, loadStatus]);

  const handleTest = async () => {
    setError(null);
    setNotice(null);
    setTesting(true);
    try {
      const res = await fetch("/api/meta/credentials/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        accounts?: DetectedAccount[];
        error?: string;
      };
      if (!res.ok) {
        setTestedToken(null);
        setTestedAccounts(null);
        throw new Error(data.error || "No se pudo validar el token.");
      }
      setTestedToken(token);
      setTestedAccounts(data.accounts ?? []);
      setNotice(
        `Conexión válida (${(data.accounts ?? []).length} cuenta(s) detectadas). Verificá la lista antes de guardar.`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error probando el token.");
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      const res = await fetch("/api/meta/credentials", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          label: label.trim() || null,
          credentialId: formMode === "replace" ? replacingId : undefined,
        }),
      });
      const data = (await res.json()) as { error?: string; accountsCount?: number };
      if (!res.ok) throw new Error(data.error || "No se pudo guardar el token.");
      setToken("");
      setLabel("");
      setTestedToken(null);
      setTestedAccounts(null);
      setFormMode("closed");
      setReplacingId(null);
      const count = data.accountsCount ?? 0;
      setNotice(
        runBackfill30
          ? `¡Conexión confirmada! Token encriptado y guardado (${count} cuenta(s)). Carga inicial de 30 días recomendada.`
          : `¡Conexión confirmada! Token encriptado y guardado (${count} cuenta(s)).`,
      );
      setRunBackfill30(false);
      await loadStatus();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error guardando el token.");
    } finally {
      setSaving(false);
    }
  };

  const handleDisconnect = async (credentialId?: string) => {
    setError(null);
    setNotice(null);
    setDisconnectingId(credentialId ?? "all");
    try {
      const res = await fetch("/api/meta/credentials", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pauseSync: false, credentialId }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "No se pudo desconectar.");
      if (replacingId && replacingId === credentialId) {
        setFormMode("closed");
        setReplacingId(null);
      }
      setToken("");
      setLabel("");
      setTestedToken(null);
      setTestedAccounts(null);
      setNotice("Credencial eliminada de este workspace.");
      await loadStatus();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al desconectar.");
    } finally {
      setDisconnectingId(null);
    }
  };

  const credentials = status?.credentials ?? [];
  const hasDbCredentials = credentials.length > 0;
  const hasActiveDbToken = credentials.some((c) => c.status !== "invalid");
  const showTokenForm = !hasDbCredentials || formMode !== "closed";
  const isReplacing = formMode === "replace" && Boolean(replacingId);

  const canSave =
    Boolean(testedAccounts) &&
    testedToken === token &&
    token.trim().length >= 20 &&
    Boolean(status?.encryptionReady ?? true) &&
    !saving &&
    !testing;

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={MOTION_SPRINGS.snappy}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 md:p-6 text-[var(--text-primary)] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex size-9 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]">
                  <Plug className="size-4 text-[var(--text-primary)]" />
                </div>
                <div>
                  <h2 className="font-editorial text-lg font-bold text-[var(--text-primary)]">
                    Conectar Meta Ads
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Tokens solo lectura (ads_read) encriptados para esta agencia
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar modal"
                className="rounded-full p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Current connection status */}
            <div
              className={`mt-4 rounded-2xl border p-3.5 text-xs space-y-3 ${
                status?.status === "invalid"
                  ? "border-rose-500/45 bg-rose-500/10"
                  : status?.source === "db" && hasActiveDbToken
                    ? "border-emerald-500/45 bg-emerald-500/10"
                    : status?.source === "env" || status?.source === "legacy"
                      ? "border-sky-500/45 bg-sky-500/10"
                      : status?.source === "none"
                        ? "border-dashed border-stone-400/70 bg-[var(--bg-canvas)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              }`}
            >
              {loadingStatus ? (
                <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                  <Loader2 className="size-3.5 animate-spin" />
                  <span>Consultando estado de conexión...</span>
                </div>
              ) : status ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${
                            status.status === "invalid"
                              ? "bg-rose-500/20 text-rose-800 dark:text-rose-200"
                              : status.source === "db" && hasActiveDbToken
                                ? "bg-emerald-500/20 text-emerald-800 dark:text-emerald-200"
                                : status.source === "env" || status.source === "legacy"
                                  ? "bg-sky-500/20 text-sky-800 dark:text-sky-200"
                                  : "bg-stone-500/15 text-stone-700 dark:text-stone-300"
                          }`}
                        >
                          <span
                            className={`size-1.5 rounded-full ${
                              status.status === "invalid"
                                ? "bg-rose-500"
                                : status.source === "db" && hasActiveDbToken
                                  ? "bg-emerald-500"
                                  : status.source === "env" || status.source === "legacy"
                                    ? "bg-sky-500"
                                    : "bg-stone-400"
                            }`}
                            aria-hidden
                          />
                          {status.status === "invalid"
                            ? "Vencido"
                            : status.source === "db" && hasActiveDbToken
                              ? "Conectado"
                              : status.source === "env" || status.source === "legacy"
                                ? "Conectado (env)"
                                : "Desconectado"}
                        </span>
                        <p className="font-bold text-[var(--text-primary)]">
                          {status.status === "invalid"
                            ? "Token inválido o revocado — Reconectar"
                            : status.source === "db"
                              ? `${credentials.length} token(s) guardado(s) en el workspace`
                              : status.source === "env" || status.source === "legacy"
                                ? "Conectado por variable de entorno"
                                : "Sin token configurado para esta agencia"}
                        </p>
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {status.accountsCount > 0
                          ? `${status.accountsCount} cuenta(s) publicitaria(s) detectadas`
                          : "Probá un token para ver las cuentas autorizadas"}
                      </p>
                    </div>
                    {hasDbCredentials && (
                      <button
                        type="button"
                        onClick={() => {
                          if (formMode === "add") {
                            setFormMode("closed");
                          } else {
                            setFormMode("add");
                            setReplacingId(null);
                            setLabel("");
                          }
                          setError(null);
                          setNotice(null);
                          setToken("");
                          setTestedToken(null);
                          setTestedAccounts(null);
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-[11px] font-bold text-[var(--text-primary)] hover:bg-[var(--bg-muted)] cursor-pointer"
                      >
                        {formMode === "add" ? (
                          <X className="size-3" />
                        ) : (
                          <Plus className="size-3" />
                        )}
                        <span>{formMode === "add" ? "Cancelar" : "Agregar token"}</span>
                      </button>
                    )}
                  </div>

                  {credentials.length > 0 ? (
                    <ul className="space-y-2 border-t border-[var(--border-subtle)] pt-2.5">
                      {credentials.map((cred, idx) => {
                        const isInvalid = cred.status === "invalid";
                        const title = cred.label?.trim() || `Token #${idx + 1}`;
                        return (
                          <li
                            key={cred.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate font-bold text-[var(--text-primary)]">
                                  {title}
                                </span>
                                {cred.tokenLast4 && (
                                  <span className="font-mono text-[10.5px] text-[var(--text-secondary)]">
                                    ••••{cred.tokenLast4}
                                  </span>
                                )}
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-px text-[9.5px] font-bold ${
                                    isInvalid
                                      ? "border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300"
                                      : "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                                  }`}
                                >
                                  {isInvalid ? "Inválido" : "Activo"}
                                </span>
                              </div>
                              <p className="text-[10.5px] text-[var(--text-muted)]">
                                {cred.accountsCount} cuenta(s)
                                {cred.lastTestedAt
                                  ? ` · Probado ${new Date(cred.lastTestedAt).toLocaleDateString("es-AR")}`
                                  : ""}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setFormMode("replace");
                                  setReplacingId(cred.id);
                                  setLabel(cred.label ?? "");
                                  setToken("");
                                  setTestedToken(null);
                                  setTestedAccounts(null);
                                  setError(null);
                                  setNotice(null);
                                }}
                                className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[10.5px] font-bold text-[var(--text-primary)] hover:bg-[var(--bg-muted)] cursor-pointer"
                              >
                                <RefreshCw className="size-3" />
                                <span>Reemplazar</span>
                              </button>
                              <button
                                type="button"
                                disabled={disconnectingId === cred.id}
                                onClick={() => void handleDisconnect(cred.id)}
                                className="inline-flex items-center gap-1 rounded-full border border-rose-500/35 bg-rose-500/10 px-2.5 py-1 text-[10.5px] font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 disabled:opacity-50 cursor-pointer"
                              >
                                {disconnectingId === cred.id ? (
                                  <Loader2 className="size-3 animate-spin" />
                                ) : (
                                  <Trash2 className="size-3" />
                                )}
                                <span>Quitar</span>
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (status.source === "env" || status.source === "legacy") && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-[var(--text-primary)]">
                          Variable de entorno
                        </span>
                        {status.tokenLast4 && (
                          <span className="font-mono text-[10.5px] text-[var(--text-secondary)]">
                            ••••{status.tokenLast4}
                          </span>
                        )}
                        <span className="inline-flex items-center rounded-full border border-sky-500/35 bg-sky-500/12 px-1.5 py-px text-[9.5px] font-bold text-sky-700 dark:text-sky-300">
                          {(status.envTokensCount ?? 1) > 1
                            ? `${status.envTokensCount} activos`
                            : "Activo"}
                        </span>
                      </div>
                      <span className="text-[10.5px] text-[var(--text-muted)]">
                        Al guardar un token acá, reemplaza al de entorno.
                      </span>
                    </div>
                  )}
                </>
              ) : null}
              {status && !status.encryptionReady && (
                <p className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                  Falta configurar META_TOKEN_ENCRYPTION_KEY en el servidor para poder guardar tokens.
                </p>
              )}
              {status?.rateLimitedUntil && (
                <p className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                  Límite de Meta activo hasta {new Date(status.rateLimitedUntil).toLocaleTimeString("es-AR")}.
                </p>
              )}
            </div>

            {/* 3-step isolation guide + Token input */}
            {showTokenForm && (
              <>
                <div className="mt-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-3.5">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                    Guía rápida (aislamiento obligatorio)
                  </p>
                  <ol className="mt-2 space-y-1.5 text-xs text-[var(--text-secondary)] list-decimal list-inside">
                    <li>
                      Creá tu <strong className="text-[var(--text-primary)]">propio Business Portfolio</strong> y
                      tu <strong className="text-[var(--text-primary)]">propia Meta App</strong> en Meta Developers
                      (nunca uses tokens ni apps de otra agencia).
                    </li>
                    <li>
                      Podés cargar varios tokens (recomendado: <strong className="text-[var(--text-primary)]">System User</strong> sin
                      vencimiento; también admite User Token bajo gestión del admin del flavor).
                    </li>
                    <li>
                      Generá el token con permiso exclusivo <code className="rounded bg-[var(--bg-muted)] px-1 py-0.5 text-[11px] font-bold text-[var(--text-primary)]">ads_read</code> y
                      probalo abajo antes de guardar.
                    </li>
                  </ol>
                  {isReplacing && (
                    <p className="mt-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                      Al guardar, se reemplazará solo el token seleccionado sin tocar los demás.
                    </p>
                  )}
                </div>

                {/* Label input */}
                <div className="mt-4 space-y-1.5">
                  <label
                    htmlFor="meta-token-label-input"
                    className="block text-xs font-bold text-[var(--text-primary)]"
                  >
                    Etiqueta (opcional)
                  </label>
                  <input
                    id="meta-token-label-input"
                    type="text"
                    maxLength={60}
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="Ej: Portfolio principal, Cliente X, User Token…"
                    className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-3.5 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--ui-accent)] focus:outline-none"
                  />
                </div>

                {/* Token input */}
                <div className="mt-3 space-y-2">
                  <label
                    htmlFor="meta-system-token-input"
                    className="block text-xs font-bold text-[var(--text-primary)]"
                  >
                    {isReplacing
                      ? "Nuevo token (solo lectura)"
                      : "Token de Meta Ads (solo lectura)"}
                  </label>
                  <div className="relative flex items-center">
                    <input
                      id="meta-system-token-input"
                      type={showToken ? "text" : "password"}
                      autoComplete="off"
                      spellCheck={false}
                      value={token}
                      onChange={(e) => {
                        setToken(e.target.value);
                        if (testedToken && e.target.value !== testedToken) {
                          setTestedAccounts(null);
                        }
                      }}
                      placeholder="EAAG..."
                      className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-3.5 py-2.5 pr-10 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--ui-accent)] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowToken((v) => !v)}
                      aria-label={showToken ? "Ocultar token" : "Mostrar token"}
                      className="absolute right-2.5 rounded-lg p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      {showToken ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>
              </>
            )}

            {error && (
              <div className="mt-3 rounded-2xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
                {error}
              </div>
            )}
            {notice && (
              <div className="mt-3 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                {notice}
              </div>
            )}

            {/* Detected accounts preview */}
            {testedAccounts && (
              <div className="mt-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 p-3">
                <p className="text-[11px] font-bold text-[var(--text-primary)]">
                  Cuentas detectadas ({testedAccounts.length})
                </p>
                {testedAccounts.length === 0 ? (
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    El token es válido pero no tiene cuentas publicitarias asignadas todavía.
                  </p>
                ) : (
                  <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto pr-1 text-xs">
                    {testedAccounts.map((acc) => (
                      <li
                        key={acc.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
                      >
                        <span className="truncate font-semibold text-[var(--text-primary)]">
                          {acc.name || acc.id}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] text-[var(--text-secondary)]">
                          {acc.id}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Optional 30-day initial backfill preference */}
            {showTokenForm && (
              <label className="mt-4 flex items-start gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={runBackfill30}
                  onChange={(e) => setRunBackfill30(e.target.checked)}
                  className="mt-0.5"
                />
                <span className="text-[var(--text-secondary)]">
                  <strong className="text-[var(--text-primary)]">Carga inicial opcional de 30 días</strong>{" "}
                  al sincronizar cuentas nuevas (misma cantidad de requests para comparativas semanales y mensuales; luego vuelve a 7 días).
                </span>
              </label>
            )}

            {/* Actions */}
            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              {showTokenForm && hasDbCredentials && (
                <button
                  type="button"
                  onClick={() => {
                    setFormMode("closed");
                    setReplacingId(null);
                    setToken("");
                    setLabel("");
                    setTestedToken(null);
                    setTestedAccounts(null);
                  }}
                  className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-4 py-2 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Cancelar
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-4 py-2 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Cerrar
              </button>
              {showTokenForm && (
                <>
                  <button
                    type="button"
                    disabled={testing || token.trim().length < 20}
                    onClick={() => void handleTest()}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-muted)] disabled:opacity-45 cursor-pointer"
                  >
                    {testing && <Loader2 className="size-3.5 animate-spin" />}
                    <span>Probar conexión</span>
                  </button>
                  <button
                    type="button"
                    disabled={!canSave}
                    title={!canSave ? "Primero tocá «Probar conexión» para validar el token" : undefined}
                    onClick={() => void handleSave()}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--ui-accent)] px-4 py-2 text-xs font-bold text-[var(--ui-on-accent)] hover:opacity-90 disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {saving && <Loader2 className="size-3.5 animate-spin" />}
                    <span>{isReplacing ? "Reemplazar y encriptar" : "Encriptar y guardar"}</span>
                  </button>
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
