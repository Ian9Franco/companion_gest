"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ChevronDown,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  Unplug,
} from "lucide-react";
import { META_TOKEN_EXPIRED_MESSAGE } from "@/lib/meta/tokens";
import { normalizeActId } from "@/lib/meta/graph";
import { invalidateMetaCache, readMetaCache, writeMetaCache } from "@/lib/meta/metaCache";
import {
  classifyMetaSyncResponse,
  isTokenExpiredErrorText,
  META_TOKEN_EXPIRED_UI_MESSAGE,
  type MetaSyncApiPayload,
} from "@/lib/meta/metaSyncState";
import { useMetaSyncOptional } from "@/components/meta/MetaSyncProvider";
import { EdgeLightButton, EdgeLightCard } from "@/components/ui/EdgeLight";

function displayMetaSyncError(raw: string | null | undefined): string | null {
  if (!raw) return null;
  if (isTokenExpiredErrorText(raw)) return META_TOKEN_EXPIRED_UI_MESSAGE;
  if (raw === META_TOKEN_EXPIRED_MESSAGE) return META_TOKEN_EXPIRED_UI_MESSAGE;
  return raw;
}

export type ClientAdAccountLinkRow = {
  id: string;
  external_account_id: string;
  name: string;
  active: boolean;
  last_synced_at: string | null;
  last_error: string | null;
};

type MetaRemoteAccount = {
  id: string;
  name: string;
  currency?: string;
  account_status?: number;
};

interface ClientMetaAdAccountsPanelProps {
  clientId: string;
  /** Slim collapsible admin bar (Marketing & Ads). */
  compact?: boolean;
}

export function ClientMetaAdAccountsPanel({
  clientId,
  compact = false,
}: ClientMetaAdAccountsPanelProps) {
  const [links, setLinks] = useState<ClientAdAccountLinkRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [remoteAccounts, setRemoteAccounts] = useState<MetaRemoteAccount[]>([]);
  const [metaConfigured, setMetaConfigured] = useState(true);
  const [metaMessage, setMetaMessage] = useState<string | null>(null);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [manualId, setManualId] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(!compact);
  const metaSync = useMetaSyncOptional();

  const loadLinks = useCallback(async (forceRefresh = false) => {
    const cacheKey = `links:${clientId}`;
    if (!forceRefresh) {
      const cached = readMetaCache<ClientAdAccountLinkRow[]>(cacheKey);
      if (cached) {
        setLinks(cached);
        setLoading(false);
        return;
      }
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/clients/${clientId}/ad-accounts`);
      const json = (await res.json()) as { links?: ClientAdAccountLinkRow[]; error?: string };
      if (!res.ok) throw new Error(json.error || "No se pudieron cargar vínculos");
      const nextLinks = json.links ?? [];
      setLinks(nextLinks);
      writeMetaCache(cacheKey, nextLinks);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al cargar");
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadLinks(), 0);
    return () => window.clearTimeout(t);
  }, [loadLinks]);

  const loadRemote = async () => {
    setLoadingRemote(true);
    setMetaMessage(null);
    try {
      const res = await fetch("/api/meta/ad-accounts");
      const json = (await res.json()) as {
        configured?: boolean;
        accounts?: MetaRemoteAccount[];
        message?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "No se pudo consultar Meta");
      setMetaConfigured(json.configured !== false);
      setMetaMessage(json.message ?? null);
      setRemoteAccounts(json.accounts ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error Meta API");
    } finally {
      setLoadingRemote(false);
    }
  };

  const linkAccount = async (externalAccountId: string, name: string) => {
    setBusy(externalAccountId);
    setError(null);
    try {
      const res = await fetch(`/api/clients/${clientId}/ad-accounts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ externalAccountId, name, source: "meta" }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "No se pudo vincular");
      await loadLinks(true);
      invalidateMetaCache(clientId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al vincular");
    } finally {
      setBusy(null);
    }
  };

  const unlink = async (linkId: string) => {
    setBusy(linkId);
    try {
      const res = await fetch(
        `/api/clients/${clientId}/ad-accounts?linkId=${encodeURIComponent(linkId)}`,
        { method: "DELETE" },
      );
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "No se pudo eliminar");
      await loadLinks(true);
      invalidateMetaCache(clientId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al eliminar");
    } finally {
      setBusy(null);
    }
  };

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = window.setTimeout(() => setCooldownSec((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [cooldownSec]);

  const runBackfill = async (days: 7 | 30 | 90) => {
    if (cooldownSec > 0) return;
    setSyncing(true);
    setError(null);
    try {
      const res = await fetch("/api/meta/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId, days }),
      });
      const json = (await res.json()) as MetaSyncApiPayload;
      if (res.status === 429) {
        setCooldownSec(json.retryAfterSec ?? 90);
        throw new Error(json.error || "Esperá un momento antes de volver a sincronizar.");
      }
      const classification = classifyMetaSyncResponse(res.ok, res.status, json);
      if (classification.unconfigured) {
        setMetaConfigured(false);
        setMetaMessage("Faltan tokens de Meta en el servidor (sistema y/o usuario).");
        setError(classification.message ?? "Sin token de Meta conectado para este flavor.");
      } else if (classification.tokenExpired) {
        setCooldownSec(90);
        setError(META_TOKEN_EXPIRED_UI_MESSAGE);
      } else if (!classification.ok) {
        setCooldownSec(90);
        setError(displayMetaSyncError(classification.message) || "Sync falló");
      } else if (classification.partial) {
        setCooldownSec(90);
        setError(
          displayMetaSyncError(classification.message) ||
            `${classification.succeededCount} actualizados · ${classification.failedCount} con error`,
        );
      } else {
        setCooldownSec(90);
      }
      await loadLinks(true);
      invalidateMetaCache(clientId);
      void metaSync?.refreshLinkedCount();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error en backfill");
    } finally {
      setSyncing(false);
    }
  };

  const linkedIds = new Set(links.map((l) => normalizeActId(l.external_account_id)));
  const primaryLink = links[0];
  const tokenExpiredBanner =
    Boolean(metaSync?.tokenExpired) ||
    links.some((l) => isTokenExpiredErrorText(l.last_error));
  const lastSyncLabel = primaryLink?.last_synced_at
    ? new Date(primaryLink.last_synced_at).toLocaleString("es-AR")
    : "Sin sincronizar";

  return (
    <div
      className={
        compact
          ? "rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/30 overflow-hidden"
          : "rounded-[24px] ui-panel p-5 space-y-4"
      }
    >
      <div
        className={
          compact
            ? "flex flex-wrap items-center gap-2 px-3 py-2.5"
            : "flex flex-wrap items-start justify-between gap-2"
        }
      >
        <button
          type="button"
          onClick={() => compact && setExpanded((e) => !e)}
          className={`flex flex-wrap items-center gap-2 min-w-0 text-left ${compact ? "cursor-pointer flex-1" : ""}`}
        >
          <h2 className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)] inline-flex items-center gap-1.5">
            <Link2 className="w-3.5 h-3.5 text-[#3B82F6]" />
            Vínculo Meta Ads (admin)
            {compact && (
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${expanded ? "rotate-180" : ""}`}
              />
            )}
          </h2>
          {tokenExpiredBanner && (
            <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/45 bg-rose-500/15 px-2 py-0.5 text-[10px] font-extrabold text-rose-700 dark:text-rose-200">
              <AlertCircle className="w-3 h-3 shrink-0" />
              Token vencido
            </span>
          )}
          {compact && primaryLink && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-primary)] truncate max-w-[200px]">
              {primaryLink.name}
            </span>
          )}
          {compact && (
            <span className="text-[10px] text-[var(--text-muted)] hidden sm:inline">
              Última sync: {lastSyncLabel}
            </span>
          )}
        </button>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {compact && links.length > 0 && (
            <EdgeLightButton
              type="button"
              variant="action"
              size="sm"
              disabled={syncing || cooldownSec > 0}
              onClick={() => void runBackfill(7)}
            >
              {syncing ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <RefreshCw className="w-3 h-3" />
              )}
              <span className="text-[10px]">
                {cooldownSec > 0 ? `${cooldownSec}s` : "Sincronizar"}
              </span>
            </EdgeLightButton>
          )}
          {(!compact || expanded) && (
            <EdgeLightButton
              type="button"
              variant="surface"
              size="sm"
              onClick={() => void loadRemote()}
              disabled={loadingRemote}
            >
              {loadingRemote ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span className={compact ? "text-[10px]" : ""}>Listar cuentas Meta</span>
            </EdgeLightButton>
          )}
        </div>
      </div>

      {!compact && (
        <p className="text-[11px] text-[var(--text-muted)] -mt-2">
          Conectá una o más cuentas publicitarias del Business Portfolio a este cliente.
        </p>
      )}

      {(!compact || expanded) && (
        <div
          className={
            compact
              ? "px-3 pb-3 space-y-3 border-t border-[var(--border-subtle)] pt-3"
              : "space-y-4"
          }
        >
      {tokenExpiredBanner && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-200 px-3.5 py-2.5 text-xs flex gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>
            {META_TOKEN_EXPIRED_UI_MESSAGE} Los datos mostrados son caché histórica hasta que se
            renueve el token del flavor.
          </p>
        </div>
      )}

      {!metaConfigured && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 text-amber-900 px-3.5 py-2.5 text-xs flex gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>
            {metaMessage ||
              "El token de sistema Meta no está configurado en Vercel. Podés vincular manualmente con el ID act_ mientras tanto."}
          </p>
        </div>
      )}

      {error && (
        <p className="text-xs text-rose-600 font-semibold">{error}</p>
      )}

      <form
        className="flex flex-wrap gap-2 items-end"
        onSubmit={(e) => {
          e.preventDefault();
          if (!manualId.trim()) return;
          void linkAccount(manualId.trim(), manualId.trim());
          setManualId("");
        }}
      >
        <div className="flex-1 min-w-[200px]">
          <label className="block text-[10px] font-bold uppercase text-[var(--text-muted)] mb-1">
            ID manual (act_)
          </label>
          <input
            value={manualId}
            onChange={(e) => setManualId(e.target.value)}
            placeholder="act_1234567890"
            className="w-full rounded-xl bg-[var(--bg-muted)]/55 border border-[var(--border-subtle)] px-3 py-2 text-xs font-mono text-[var(--text-primary)]"
          />
        </div>
        <EdgeLightButton
          type="submit"
          variant="action"
          disabled={!manualId.trim() || !!busy}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Vincular</span>
        </EdgeLightButton>
      </form>

      {remoteAccounts.length > 0 && (
        <div className="space-y-2 max-h-48 overflow-y-auto rounded-2xl border border-[#E6E2D8] p-2">
          {remoteAccounts.map((acc) => {
            const already = linkedIds.has(normalizeActId(acc.id));
            return (
              <div
                key={acc.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FAF8F3] px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#141413] truncate">{acc.name}</p>
                  <p className="text-[10px] font-mono text-[#5C5A55]">
                    {acc.id}
                    {acc.currency ? ` · ${acc.currency}` : ""}
                    {acc.account_status != null ? ` · estado ${acc.account_status}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={already || busy === acc.id}
                  onClick={() => void linkAccount(acc.id, acc.name)}
                  className="text-[11px] font-bold rounded-lg border border-[#E6E2D8] bg-white px-2.5 py-1 cursor-pointer disabled:opacity-40"
                >
                  {already ? "Vinculada" : busy === acc.id ? "…" : "Vincular"}
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className="space-y-2">
        <p className="text-[10px] font-bold uppercase text-[#5C5A55]">Cuentas vinculadas</p>
        {loading ? (
          <p className="text-xs text-[#9A968E] flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Cargando…
          </p>
        ) : links.length === 0 ? (
          <p className="text-xs text-[#9A968E]">Ninguna cuenta vinculada todavía.</p>
        ) : (
          links.map((link) => (
            <EdgeLightCard
              key={link.id}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas-alt)]/55 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="text-xs font-bold text-[var(--text-primary)]">{link.name}</p>
                <p className="text-[10px] font-mono text-[var(--text-secondary)]">{link.external_account_id}</p>
                <p className="text-[10px] text-[var(--text-muted)] mt-0.5">
                  {link.last_synced_at
                    ? `Última sync: ${new Date(link.last_synced_at).toLocaleString("es-AR")}`
                    : "Sin sincronizar"}
                  {link.last_error && (
                    <span className="text-rose-600">
                      {" "}
                      · {(displayMetaSyncError(link.last_error) ?? link.last_error).slice(0, 120)}
                    </span>
                  )}
                </p>
              </div>
              <button
                type="button"
                disabled={busy === link.id}
                onClick={() => void unlink(link.id)}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 hover:bg-rose-50 rounded-lg px-2 py-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Quitar
              </button>
            </EdgeLightCard>
          ))
        )}
      </div>

      {links.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
          {!compact && (
            <EdgeLightButton
              type="button"
              variant="action"
              size="sm"
              disabled={syncing || cooldownSec > 0}
              onClick={() => void runBackfill(7)}
            >
              {syncing ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <RefreshCw className="w-3 h-3" />
              )}
              <span>
                {cooldownSec > 0 ? `Sincronizar ahora (${cooldownSec}s)` : "Sincronizar ahora"}
              </span>
            </EdgeLightButton>
          )}
          <span className="text-[11px] font-bold text-[var(--text-muted)] self-center pl-1">
            Backfill:
          </span>
          <EdgeLightButton
            type="button"
            variant="surface"
            size="sm"
            disabled={syncing || cooldownSec > 0}
            onClick={() => void runBackfill(30)}
          >
            {syncing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Unplug className="w-3 h-3" />}
            <span>Últimos 30 días</span>
          </EdgeLightButton>
          <EdgeLightButton
            type="button"
            variant="surface"
            size="sm"
            disabled={syncing || cooldownSec > 0}
            onClick={() => void runBackfill(90)}
          >
            <span>Últimos 90 días</span>
          </EdgeLightButton>
        </div>
      )}
        </div>
      )}

      {compact && error && !expanded && (
        <p className="text-[10px] text-rose-600 font-semibold px-3 pb-2">{error}</p>
      )}
    </div>
  );
}