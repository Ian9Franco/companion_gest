"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
} from "react";
import { invalidateMetaCache } from "@/lib/meta/metaCache";
import {
  initialMetaSyncProgress,
  reduceMetaSyncProgress,
  type MetaSyncProgress,
} from "@/lib/meta/metaSyncState";
import { sortLinkedAccountsBySyncPriority } from "@/lib/meta/sortLinkedAccounts";

type LinkedAccount = {
  clientId: string;
  clientName: string;
  linkId: string;
  lastSyncedAt?: string | null;
};

const META_BATCH_DEFAULT = 10;

type MetaSyncContextValue = {
  progress: MetaSyncProgress;
  linkedCount: number | null;
  loadingLinks: boolean;
  syncClient: (clientId: string, clientName?: string, days?: 7 | 30 | 90) => Promise<void>;
  /** Manual batch sync (default 10), oldest / never-synced links first — does not touch cron. */
  syncBatch: (limit?: number) => Promise<void>;
  syncAllLinked: () => Promise<void>;
  dismissDone: () => void;
  refreshLinkedCount: () => Promise<void>;
};

const MetaSyncContext = createContext<MetaSyncContextValue | null>(null);

const DONE_VISIBLE_MS = 3000;

async function postSync(body: { clientId?: string; days?: number }) {
  const res = await fetch("/api/meta/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as {
    error?: string;
    retryAfterSec?: number;
    succeeded?: number;
    failed?: number;
  };
  return { res, json };
}

export function MetaSyncProvider({ children }: { children: React.ReactNode }) {
  const [progress, dispatch] = useReducer(
    reduceMetaSyncProgress,
    undefined,
    initialMetaSyncProgress,
  );
  const [linkedCount, setLinkedCount] = React.useState<number | null>(null);
  const [loadingLinks, setLoadingLinks] = React.useState(false);
  const runningRef = useRef(false);
  const accountsRef = useRef<LinkedAccount[]>([]);

  const refreshLinkedCount = useCallback(async () => {
    setLoadingLinks(true);
    try {
      const res = await fetch("/api/meta/linked-clients");
      if (res.status === 403 || res.status === 401) {
        setLinkedCount(0);
        accountsRef.current = [];
        return;
      }
      const json = (await res.json()) as {
        configured?: boolean;
        accounts?: Array<{
          clientId: string;
          clientName: string;
          linkId: string;
          lastSyncedAt?: string | null;
        }>;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "No se pudo listar Meta");
      const rows = sortLinkedAccountsBySyncPriority(
        json.accounts?.map((a) => ({
          clientId: a.clientId,
          clientName: a.clientName,
          linkId: a.linkId,
          lastSyncedAt: a.lastSyncedAt ?? null,
        })) ?? [],
      );
      accountsRef.current = rows;
      setLinkedCount(json.configured === false ? 0 : rows.length);
    } catch {
      accountsRef.current = [];
      setLinkedCount(null);
    } finally {
      setLoadingLinks(false);
    }
  }, []);

  useEffect(() => {
    void refreshLinkedCount();
  }, [refreshLinkedCount]);

  useEffect(() => {
    if (progress.status !== "done" || !progress.doneShownAt) return;
    const t = window.setTimeout(() => dispatch({ type: "dismiss_done" }), DONE_VISIBLE_MS);
    return () => window.clearTimeout(t);
  }, [progress.status, progress.doneShownAt]);

  const runSingle = useCallback(
    async (
      clientId: string,
      clientName: string,
      days: 7 | 30 | 90,
      index: number,
      total: number,
    ) => {
      dispatch({
        type: "client_start",
        clientName,
        index,
        total,
      });
      const { res, json } = await postSync({ clientId, days });
      const cooldown = res.status === 429;
      const ok = res.ok && !cooldown;
      dispatch({
        type: "client_result",
        ok,
        cooldown,
      });
      if (ok) {
        invalidateMetaCache(clientId);
      }
      return {
        ok,
        cooldown,
        message: json.error,
        retryAfterSec: json.retryAfterSec,
      };
    },
    [],
  );

  const syncClient = useCallback(
    async (clientId: string, clientName = "Cliente", days: 7 | 30 | 90 = 7) => {
      if (runningRef.current) return;
      runningRef.current = true;
      dispatch({ type: "start_batch", total: 1 });
      let outcome: Awaited<ReturnType<typeof runSingle>> | undefined;
      try {
        outcome = await runSingle(clientId, clientName, days, 0, 1);
      } finally {
        dispatch({ type: "finish" });
        runningRef.current = false;
      }
      if (outcome?.cooldown) {
        throw new Error(
          outcome.message ||
            `Esperá ${outcome.retryAfterSec ?? 90}s antes de volver a sincronizar este cliente.`,
        );
      }
      if (outcome && !outcome.ok) {
        throw new Error(outcome.message || "Sync falló");
      }
    },
    [runSingle],
  );

  const runAccountBatch = useCallback(
    async (accounts: LinkedAccount[]) => {
      if (accounts.length === 0) return;
      runningRef.current = true;
      dispatch({ type: "start_batch", total: accounts.length });
      try {
        for (let i = 0; i < accounts.length; i++) {
          const acc = accounts[i]!;
          await runSingle(acc.clientId, acc.clientName, 7, i, accounts.length);
        }
      } finally {
        dispatch({ type: "finish" });
        invalidateMetaCache();
        runningRef.current = false;
      }
    },
    [runSingle],
  );

  const syncBatch = useCallback(
    async (limit = META_BATCH_DEFAULT) => {
      if (runningRef.current) return;
      await refreshLinkedCount();
      const cap = Math.min(META_BATCH_DEFAULT, Math.max(1, Math.floor(limit)));
      const batch = accountsRef.current.slice(0, cap);
      await runAccountBatch(batch);
    },
    [refreshLinkedCount, runAccountBatch],
  );

  const syncAllLinked = useCallback(async () => {
    if (runningRef.current) return;
    await refreshLinkedCount();
    await runAccountBatch(accountsRef.current);
  }, [refreshLinkedCount, runAccountBatch]);

  const dismissDone = useCallback(() => dispatch({ type: "dismiss_done" }), []);

  const value = useMemo(
    () => ({
      progress,
      linkedCount,
      loadingLinks,
      syncClient,
      syncBatch,
      syncAllLinked,
      dismissDone,
      refreshLinkedCount,
    }),
    [
      progress,
      linkedCount,
      loadingLinks,
      syncClient,
      syncBatch,
      syncAllLinked,
      dismissDone,
      refreshLinkedCount,
    ],
  );

  return <MetaSyncContext.Provider value={value}>{children}</MetaSyncContext.Provider>;
}

export function useMetaSync(): MetaSyncContextValue {
  const ctx = useContext(MetaSyncContext);
  if (!ctx) throw new Error("useMetaSync debe usarse dentro de MetaSyncProvider");
  return ctx;
}

export function useMetaSyncOptional(): MetaSyncContextValue | null {
  return useContext(MetaSyncContext);
}