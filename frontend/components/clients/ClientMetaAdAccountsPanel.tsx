"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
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

function displayMetaSyncError(raw: string | null | undefined): string | null {
  if (!raw) return null;
  if (raw.includes("OAuth") && raw.toLowerCase().includes("expired")) return META_TOKEN_EXPIRED_MESSAGE;
  if (raw === META_TOKEN_EXPIRED_MESSAGE) return META_TOKEN_EXPIRED_MESSAGE;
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
}

export function ClientMetaAdAccountsPanel({ clientId }: ClientMetaAdAccountsPanelProps) {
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
    void loadLinks();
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
      const json = (await res.json()) as {
        error?: string;
        retryAfterSec?: number;
        configured?: boolean;
        tokenExpired?: boolean;
        accounts?: { error?: string; structureError?: string; tokenExpired?: boolean }[];
      };
      if (res.status === 429) {
        setCooldownSec(json.retryAfterSec ?? 90);
        throw new Error(json.error || "Esperá un momento antes de volver a sincronizar.");
      }
      if (!res.ok) {
        throw new Error(displayMetaSyncError(json.error) || "Sync falló");
      }
      setCooldownSec(90);
      if (json.configured === false) {
        setMetaConfigured(false);
        setMetaMessage("Faltan tokens de Meta en el servidor (sistema y/o usuario).");
      }
      const expired =
        json.tokenExpired ||
        json.accounts?.some((a) => a.tokenExpired || a.error?.includes("190"));
      const accountErr = json.accounts?.find((a) => a.error || a.structureError);
      const errText =
        displayMetaSyncError(accountErr?.structureError) ||
        displayMetaSyncError(accountErr?.error);
      if (expired) {
        setError(META_TOKEN_EXPIRED_MESSAGE);
      } else if (errText) {
        setError(errText);
      }
      await loadLinks(true);
      invalidateMetaCache(clientId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error en backfill");
    } finally {
      setSyncing(false);
    }
  };

  const linkedIds = new Set(links.map((l) => normalizeActId(l.external_account_id)));

  return (
    <div className="rounded-[24px] ui-panel p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#5C5A55] flex items-center gap-1.5">
            <Link2 className="w-3.5 h-3.5 text-[#3B82F6]" />
            Vínculo Meta Ads (admin)
          </h2>
          <p className="text-[11px] text-[#9A968E] mt-0.5">
            Conectá una o más cuentas publicitarias del Business Portfolio a este cliente.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadRemote()}
          disabled={loadingRemote}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#E6E2D8] hover:border-[#141413] px-3 py-1.5 text-[11px] font-bold cursor-pointer disabled:opacity-50"
        >
          {loadingRemote ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" />
          )}
          Listar cuentas Meta
        </button>
      </div>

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
          <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
            ID manual (act_)
          </label>
          <input
            value={manualId}
            onChange={(e) => setManualId(e.target.value)}
            placeholder="act_1234567890"
            className="w-full rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] px-3 py-2 text-xs font-mono"
          />
        </div>
        <button
          type="submit"
          disabled={!manualId.trim() || !!busy}
          className="inline-flex items-center gap-1 rounded-xl bg-[#141413] text-white px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
        >
          <Plus className="w-3.5 h-3.5" /> Vincular
        </button>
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
            <div
              key={link.id}
              className="rounded-2xl border border-[#E6E2D8] bg-white px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#141413]">{link.name}</p>
                <p className="text-[10px] font-mono text-[#5C5A55]">{link.external_account_id}</p>
                <p className="text-[10px] text-[#9A968E] mt-0.5">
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
            </div>
          ))
        )}
      </div>

      {links.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#E6E2D8]">
          <button
            type="button"
            disabled={syncing || cooldownSec > 0}
            onClick={() => void runBackfill(7)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#141413] text-white px-3 py-1.5 text-[11px] font-bold cursor-pointer disabled:opacity-50"
          >
            {syncing ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <RefreshCw className="w-3 h-3" />
            )}
            {cooldownSec > 0 ? `Sincronizar ahora (${cooldownSec}s)` : "Sincronizar ahora"}
          </button>
          <span className="text-[11px] font-bold text-[#5C5A55] self-center">Backfill:</span>
          <button
            type="button"
            disabled={syncing || cooldownSec > 0}
            onClick={() => void runBackfill(30)}
            className="inline-flex items-center gap-1 rounded-xl border border-[#E6E2D8] bg-white px-3 py-1.5 text-[11px] font-bold cursor-pointer disabled:opacity-50"
          >
            {syncing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Unplug className="w-3 h-3" />}
            Últimos 30 días
          </button>
          <button
            type="button"
            disabled={syncing || cooldownSec > 0}
            onClick={() => void runBackfill(90)}
            className="inline-flex items-center gap-1 rounded-xl border border-[#E6E2D8] bg-white px-3 py-1.5 text-[11px] font-bold cursor-pointer disabled:opacity-50"
          >
            Últimos 90 días
          </button>
        </div>
      )}
    </div>
  );
}