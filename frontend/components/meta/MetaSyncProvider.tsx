"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { allowsMetaBatchSync, allowsMetaManualBatch10 } from "@/lib/meta/flavorSyncPolicy";
import { invalidateMetaCache } from "@/lib/meta/metaCache";
import type {
  FlavorMetaSyncRow,
  FlavorSyncSwitches,
  MetaSyncMode,
} from "@/lib/meta/flavorSyncStatusTypes";
import { formatMetaTeamLastSyncLabel } from "@/lib/meta/lastSyncLabel";
import {
  classifyMetaSyncResponse,
  initialMetaSyncProgress,
  META_TOKEN_EXPIRED_UI_MESSAGE,
  reduceMetaSyncProgress,
  type MetaSyncApiPayload,
  type MetaSyncProgress,
} from "@/lib/meta/metaSyncState";
import { isSyncedTodayAr } from "@/lib/meta/metaSyncCooldown";
import { sortLinkedAccountsBySyncPriority } from "@/lib/meta/sortLinkedAccounts";
import {
  isTeamMetaSyncRunning,
  mapTeamSyncRowToProgress,
  teamMetaSyncBlocksUser,
} from "@/lib/meta/teamSyncDisplay";
import { useAppStore } from "@/lib/store";
import { getSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type LinkedAccount = {
  clientId: string;
  clientName: string;
  linkId: string;
  lastSyncedAt?: string | null;
};

export type AvailableMetaCredential = {
  id: string;
  label: string | null;
  tokenLast4: string | null;
  allowedAccountIds: string[] | null;
};

const META_BATCH_DEFAULT = 10;
const BATCH_CYCLE_STORAGE_PREFIX = "companion.meta.batchCycle.v1.";
const PREFERRED_CREDENTIAL_STORAGE_PREFIX = "companion.meta.preferredCredential.v1.";

function readPreferredCredentialId(flavorId: string | null | undefined): string | null {
  if (!flavorId || typeof window === "undefined") return null;
  try {
    const val = window.localStorage.getItem(PREFERRED_CREDENTIAL_STORAGE_PREFIX + flavorId);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

function writePreferredCredentialId(
  flavorId: string | null | undefined,
  credentialId: string | null,
): void {
  if (!flavorId || typeof window === "undefined") return;
  try {
    const key = PREFERRED_CREDENTIAL_STORAGE_PREFIX + flavorId;
    if (credentialId) {
      window.localStorage.setItem(key, credentialId);
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    /* ignore storage quota errors */
  }
}

type BatchCycleState = {
  completedClientIds: string[];
  lastBatchClientIds: string[];
};

function readBatchCycle(flavorId: string | null | undefined): BatchCycleState {
  if (!flavorId || typeof window === "undefined") {
    return { completedClientIds: [], lastBatchClientIds: [] };
  }
  try {
    const raw = window.localStorage.getItem(BATCH_CYCLE_STORAGE_PREFIX + flavorId);
    if (!raw) return { completedClientIds: [], lastBatchClientIds: [] };
    const parsed = JSON.parse(raw) as Partial<BatchCycleState>;
    return {
      completedClientIds: Array.isArray(parsed.completedClientIds)
        ? parsed.completedClientIds.map(String)
        : [],
      lastBatchClientIds: Array.isArray(parsed.lastBatchClientIds)
        ? parsed.lastBatchClientIds.map(String)
        : [],
    };
  } catch {
    return { completedClientIds: [], lastBatchClientIds: [] };
  }
}

function writeBatchCycle(flavorId: string | null | undefined, state: BatchCycleState): void {
  if (!flavorId || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(BATCH_CYCLE_STORAGE_PREFIX + flavorId, JSON.stringify(state));
  } catch {
    /* ignore storage quota errors */
  }
}

const DEFAULT_SYNC_SWITCHES: FlavorSyncSwitches = {
  autoSyncEnabled: true,
  manualSyncEnabled: true,
  disabledByEnv: false,
  pausedReason: null,
};

function manualSyncDisabledMessage(switches: FlavorSyncSwitches): string {
  if (switches.disabledByEnv) {
    return "Refresh manual deshabilitado por configuración del servidor (META_SYNC_DISABLED_FLAVORS).";
  }
  return "Refresh manual pausado para este workspace.";
}

type MetaSyncContextValue = {
  progress: MetaSyncProgress;
  /** Local or team-wide progress for UI (island, topbar). */
  displayProgress: MetaSyncProgress;
  teamSync: FlavorMetaSyncRow | null;
  teamSyncBlocked: boolean;
  teamSyncBlockedMessage: string | null;
  lastSyncLabel: string;
  /** `false` cuando el flavor activo no tiene token de Meta configurado (`configured === false`). */
  metaConfigured: boolean | null;
  /** `true` cuando el último intento falló por token de Meta vencido o revocado (código 190). */
  tokenExpired: boolean;
  linkedCount: number | null;
  loadingLinks: boolean;
  syncClient: (clientId: string, clientName?: string, days?: 7 | 30 | 90) => Promise<void>;
  /** Manual batch sync (default 10), oldest / never-synced links first — does not touch cron. */
  syncBatch: (limit?: number) => Promise<void>;
  /** Sync manual de clientes elegidos a mano (estrictamente máximo 10). */
  syncSelectedClients: (clientIds: string[]) => Promise<void>;
  /** Repite la última tanda ejecutada (guardada en localStorage). */
  repeatLastBatch: () => Promise<void>;
  /** Lista de cuentas Meta vinculadas del flavor actual para el selector manual. */
  linkedAccounts: LinkedAccount[];
  /** Tokens activos disponibles para elegir en el sync (sin datos sensibles). */
  availableCredentials: AvailableMetaCredential[];
  /** Último token elegido (persistido en localStorage). */
  selectedCredentialId: string | null;
  setSelectedCredentialId: (credentialId: string) => void;
  /** IDs ya completados en el ciclo persistido actual. */
  completedClientIds: string[];
  /** IDs de la última tanda ejecutada en el ciclo persistido actual. */
  lastBatchClientIds: string[];
  /** Cantidad de cuentas pendientes en la tanda actual (nunca corre sola la siguiente). */
  batchRemainingCount: number;
  resetBatchCycle: () => void;
  syncAllLinked: () => Promise<void>;
  /** Effective switches (DB flags + env kill switch) for the active flavor. */
  syncSwitches: FlavorSyncSwitches;
  autoSyncEnabled: boolean;
  manualSyncEnabled: boolean;
  disabledByEnv: boolean;
  pausedReason: string | null;
  /** Flavor admin — required for syncing all linked accounts and toggling switches. */
  isFlavorAdmin: boolean;
  canSyncAllLinked: boolean;
  updateSyncSwitches: (patch: {
    autoSyncEnabled?: boolean;
    manualSyncEnabled?: boolean;
  }) => Promise<void>;
  dismissDone: () => void;
  refreshLinkedCount: () => Promise<void>;
};

const MetaSyncContext = createContext<MetaSyncContextValue | null>(null);

const DONE_VISIBLE_MS = 3000;
const ERROR_VISIBLE_MS = 6000;

type ManualSyncMode = Exclude<MetaSyncMode, "cron">;

async function postSync(body: {
  clientId: string;
  days: number;
  mode: ManualSyncMode;
  preferredCredentialId?: string;
}) {
  const res = await fetch("/api/meta/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as MetaSyncApiPayload;
  return { res, json };
}

async function postSyncLock(body: Record<string, unknown>) {
  const res = await fetch("/api/meta/sync-lock", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as {
    error?: string;
    teamSync?: FlavorMetaSyncRow;
    teamSyncOptional?: boolean;
  };
  return { res, json };
}

export function MetaSyncProvider({ children }: { children: React.ReactNode }) {
  const { currentUserId, selectedFlavorId } = useAppStore();
  const [progress, dispatch] = useReducer(
    reduceMetaSyncProgress,
    undefined,
    initialMetaSyncProgress,
  );
  const [linkedCount, setLinkedCount] = React.useState<number | null>(null);
  const [metaConfigured, setMetaConfigured] = React.useState<boolean | null>(null);
  const [localTokenExpired, setLocalTokenExpired] = React.useState(false);
  const [loadingLinks, setLoadingLinks] = React.useState(false);
  const [teamSync, setTeamSync] = React.useState<FlavorMetaSyncRow | null>(null);
  const [canSyncAllLinked, setCanSyncAllLinked] = React.useState(false);
  const [syncSwitches, setSyncSwitches] = React.useState<FlavorSyncSwitches>(DEFAULT_SYNC_SWITCHES);
  const runningRef = useRef(false);
  const accountsRef = useRef<LinkedAccount[]>([]);
  const lockHeldRef = useRef(false);
  const [linkedAccounts, setLinkedAccounts] = useState<LinkedAccount[]>([]);
  const [availableCredentials, setAvailableCredentials] = useState<AvailableMetaCredential[]>([]);
  const [selectedCredentialId, setSelectedCredentialIdState] = useState<string | null>(null);
  const selectedCredentialIdRef = useRef<string | null>(null);
  const [completedClientIds, setCompletedClientIds] = useState<string[]>([]);
  const [lastBatchClientIds, setLastBatchClientIds] = useState<string[]>([]);
  const [batchRemainingCount, setBatchRemainingCount] = useState(0);

  const setSelectedCredentialId = useCallback(
    (credentialId: string) => {
      const next = credentialId.trim() || null;
      selectedCredentialIdRef.current = next;
      setSelectedCredentialIdState(next);
      writePreferredCredentialId(selectedFlavorId, next);
    },
    [selectedFlavorId],
  );

  const persistCycle = useCallback(
    (completed: string[], lastBatch: string[]) => {
      setCompletedClientIds(completed);
      setLastBatchClientIds(lastBatch);
      writeBatchCycle(selectedFlavorId, {
        completedClientIds: completed,
        lastBatchClientIds: lastBatch,
      });
      const doneSet = new Set(completed);
      setBatchRemainingCount(
        accountsRef.current.filter((acc) => !doneSet.has(acc.clientId)).length,
      );
    },
    [selectedFlavorId],
  );

  useEffect(() => {
    const saved = readBatchCycle(selectedFlavorId);
    const doneSet = new Set(saved.completedClientIds);
    const t = window.setTimeout(() => {
      setCompletedClientIds(saved.completedClientIds);
      setLastBatchClientIds(saved.lastBatchClientIds);
      setBatchRemainingCount(
        accountsRef.current.filter((acc) => !doneSet.has(acc.clientId)).length,
      );
    }, 0);
    return () => window.clearTimeout(t);
  }, [selectedFlavorId]);

  const resetBatchCycle = useCallback(() => {
    if (!canSyncAllLinked) return;
    persistCycle([], []);
  }, [canSyncAllLinked, persistCycle]);

  const refreshLinkedCount = useCallback(async () => {
    if (!currentUserId || !selectedFlavorId) {
      setLinkedCount(0);
      accountsRef.current = [];
      setTeamSync(null);
      setCanSyncAllLinked(false);
      setSyncSwitches(DEFAULT_SYNC_SWITCHES);
      return;
    }

    setLoadingLinks(true);
    try {
      const res = await fetch("/api/meta/linked-clients");
      if (res.status === 403 || res.status === 401) {
        setLinkedCount(0);
        accountsRef.current = [];
        setTeamSync(null);
        setCanSyncAllLinked(false);
        setSyncSwitches(DEFAULT_SYNC_SWITCHES);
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
        availableCredentials?: AvailableMetaCredential[];
        teamSync?: FlavorMetaSyncRow | null;
        isFlavorAdmin?: boolean;
        autoSyncEnabled?: boolean;
        manualSyncEnabled?: boolean;
        disabledByEnv?: boolean;
        pausedReason?: string | null;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "No se pudo listar Meta");
      const creds = Array.isArray(json.availableCredentials) ? json.availableCredentials : [];
      setAvailableCredentials(creds);
      const storedPref = readPreferredCredentialId(selectedFlavorId);
      const validPref =
        storedPref && creds.some((c) => c.id === storedPref)
          ? storedPref
          : (creds[0]?.id ?? null);
      selectedCredentialIdRef.current = validPref;
      setSelectedCredentialIdState(validPref);
      const rows = sortLinkedAccountsBySyncPriority(
        json.accounts?.map((a) => ({
          clientId: a.clientId,
          clientName: a.clientName,
          linkId: a.linkId,
          lastSyncedAt: a.lastSyncedAt ?? null,
        })) ?? [],
      );
      accountsRef.current = rows;
      setLinkedAccounts(rows);
      const savedCycle = readBatchCycle(selectedFlavorId);
      const doneSet = new Set(savedCycle.completedClientIds);
      setBatchRemainingCount(rows.filter((acc) => !doneSet.has(acc.clientId)).length);
      if (typeof json.configured === "boolean") {
        setMetaConfigured(json.configured);
      }
      setLinkedCount(json.configured === false ? 0 : rows.length);
      setTeamSync(json.teamSync ?? null);
      setCanSyncAllLinked(Boolean(json.isFlavorAdmin));
      setSyncSwitches({
        autoSyncEnabled: json.autoSyncEnabled !== false,
        manualSyncEnabled: json.manualSyncEnabled !== false,
        disabledByEnv: Boolean(json.disabledByEnv),
        pausedReason: json.pausedReason ?? null,
      });
    } catch {
      accountsRef.current = [];
      setLinkedCount(null);
      setCanSyncAllLinked(false);
    } finally {
      setLoadingLinks(false);
    }
  }, [currentUserId, selectedFlavorId]);

  const updateSyncSwitches = useCallback(
    async (patch: { autoSyncEnabled?: boolean; manualSyncEnabled?: boolean }) => {
      const res = await fetch("/api/meta/sync-status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        teamSync?: FlavorMetaSyncRow | null;
        autoSyncEnabled?: boolean;
        manualSyncEnabled?: boolean;
        disabledByEnv?: boolean;
        pausedReason?: string | null;
      };
      if (!res.ok) throw new Error(json.error || "No se pudo actualizar el switch de sync");
      if (json.teamSync) setTeamSync(json.teamSync);
      setSyncSwitches({
        autoSyncEnabled: json.autoSyncEnabled !== false,
        manualSyncEnabled: json.manualSyncEnabled !== false,
        disabledByEnv: Boolean(json.disabledByEnv),
        pausedReason: json.pausedReason ?? null,
      });
    },
    [],
  );

  useEffect(() => {
    dispatch({ type: "reset" });
    const t = window.setTimeout(() => {
      setLocalTokenExpired(false);
      void refreshLinkedCount();
    }, 0);
    return () => window.clearTimeout(t);
  }, [currentUserId, selectedFlavorId, refreshLinkedCount]);

  useEffect(() => {
    if (!currentUserId || !selectedFlavorId || !isSupabaseConfigured()) return;
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const topic = `meta-sync:${selectedFlavorId}`;
    const channel = supabase
      .channel(topic)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "meta_sync_status",
          filter: `flavor_id=eq.${selectedFlavorId}`,
        },
        (payload) => {
          const row = (payload.new ?? payload.old) as FlavorMetaSyncRow | undefined;
          if (row?.flavor_id === selectedFlavorId) {
            setTeamSync(row);
            if (
              typeof row.auto_sync_enabled === "boolean" ||
              typeof row.manual_sync_enabled === "boolean"
            ) {
              setSyncSwitches((prev) => ({
                ...prev,
                autoSyncEnabled: row.auto_sync_enabled !== false && !prev.disabledByEnv,
                manualSyncEnabled: row.manual_sync_enabled !== false && !prev.disabledByEnv,
                pausedReason: row.paused_reason ?? prev.pausedReason,
              }));
            }
          }
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [currentUserId, selectedFlavorId]);

  useEffect(() => {
    if ((progress.status !== "done" && progress.status !== "error") || !progress.doneShownAt) {
      return;
    }
    const delay = progress.status === "error" ? ERROR_VISIBLE_MS : DONE_VISIBLE_MS;
    const t = window.setTimeout(() => dispatch({ type: "dismiss_done" }), delay);
    return () => window.clearTimeout(t);
  }, [progress.status, progress.doneShownAt]);

  const releaseLock = useCallback(async (summary: string) => {
    if (!lockHeldRef.current) return;
    lockHeldRef.current = false;
    const { res, json } = await postSyncLock({ action: "release", lastSummary: summary });
    if (res.ok && json.teamSync) setTeamSync(json.teamSync);
  }, []);

  const publishProgress = useCallback(
    async (completedCount: number, totalCount: number, currentClientName: string) => {
      if (!lockHeldRef.current) return;
      await postSyncLock({
        action: "progress",
        completedCount,
        totalCount,
        currentClientName,
      });
    },
    [],
  );

  const acquireLock = useCallback(
    async (mode: MetaSyncMode, totalCount: number) => {
      const { res, json } = await postSyncLock({
        action: "acquire",
        mode,
        totalCount,
      });
      if (res.status === 409) {
        throw new Error(json.error || "Ya hay un sync en curso");
      }
      if (!res.ok) {
        throw new Error(json.error || "No se pudo iniciar el sync en equipo");
      }
      if (json.teamSyncOptional) {
        lockHeldRef.current = false;
        return;
      }
      lockHeldRef.current = true;
      if (json.teamSync) setTeamSync(json.teamSync);
    },
    [],
  );

  const runSingle = useCallback(
    async (
      clientId: string,
      clientName: string,
      days: 7 | 30 | 90,
      index: number,
      total: number,
      mode: ManualSyncMode,
    ) => {
      dispatch({
        type: "client_start",
        clientName,
        index,
        total,
      });
      await publishProgress(index, total, clientName);
      const { res, json } = await postSync({
        clientId,
        days,
        mode,
        preferredCredentialId: selectedCredentialIdRef.current ?? undefined,
      });
      const classification = classifyMetaSyncResponse(res.ok, res.status, json);
      const { ok, cooldown, unconfigured, rateLimited, tokenExpired, partial, message } =
        classification;
      if (unconfigured) {
        setMetaConfigured(false);
        setLocalTokenExpired(false);
      } else if (tokenExpired) {
        setMetaConfigured(true);
        setLocalTokenExpired(true);
      } else if (ok) {
        setMetaConfigured(true);
        setLocalTokenExpired(false);
      }
      dispatch({
        type: "client_result",
        ok,
        cooldown,
        unconfigured,
        tokenExpired,
        partial,
        errorMessage: message,
      });
      if (ok) {
        invalidateMetaCache(clientId);
      }
      await publishProgress(index + 1, total, clientName);
      return classification;
    },
    [publishProgress],
  );

  const syncClient = useCallback(
    async (clientId: string, clientName = "Cliente", days: 7 | 30 | 90 = 7) => {
      if (!syncSwitches.manualSyncEnabled) {
        throw new Error(manualSyncDisabledMessage(syncSwitches));
      }
      if (runningRef.current || teamMetaSyncBlocksUser(teamSync, currentUserId)) return;
      runningRef.current = true;
      dispatch({ type: "start_batch", total: 1 });
      let outcome: Awaited<ReturnType<typeof runSingle>> | undefined;
      try {
        await acquireLock("client", 1);
        outcome = await runSingle(clientId, clientName, days, 0, 1, "client");
      } finally {
        const summary = outcome?.ok
          ? outcome.partial
            ? `Manual: ${clientName} parcial (${outcome.succeededCount} ok · ${outcome.failedCount} error)`
            : `Manual: ${clientName} ok`
          : outcome?.tokenExpired
            ? "Token de Meta vencido"
            : outcome?.unconfigured
              ? "Sin token de Meta conectado para este flavor"
              : `Manual: ${clientName} ${outcome?.cooldown ? "cooldown" : "con errores"}`;
        dispatch({ type: "finish" });
        if (outcome?.ok) invalidateMetaCache(clientId);
        runningRef.current = false;
        void refreshLinkedCount();
        await releaseLock(summary);
      }
      if (outcome?.tokenExpired) {
        throw new Error(outcome.message || META_TOKEN_EXPIRED_UI_MESSAGE);
      }
      if (outcome?.unconfigured) {
        throw new Error(outcome.message || "Sin token de Meta conectado para este flavor.");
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
    [acquireLock, currentUserId, refreshLinkedCount, releaseLock, runSingle, syncSwitches, teamSync],
  );

  const runAccountBatch = useCallback(
    async (accounts: LinkedAccount[], mode: ManualSyncMode) => {
      if (accounts.length === 0) return;
      runningRef.current = true;
      dispatch({ type: "start_batch", total: accounts.length });
      let okCount = 0;
      let completed = 0;
      let stoppedForRateLimit = false;
      let stoppedForUnconfigured = false;
      let stoppedForTokenExpired = false;
      try {
        await acquireLock(mode, accounts.length);
        for (let i = 0; i < accounts.length; i++) {
          const acc = accounts[i]!;
          const outcome = await runSingle(acc.clientId, acc.clientName, 7, i, accounts.length, mode);
          completed += 1;
          if (outcome.ok) okCount += 1;
          if (outcome.tokenExpired) {
            stoppedForTokenExpired = true;
            break;
          }
          if (outcome.unconfigured) {
            stoppedForUnconfigured = true;
            break;
          }
          if (outcome.rateLimited) {
            stoppedForRateLimit = true;
            break;
          }
        }
      } finally {
        const summary = stoppedForTokenExpired
          ? `Token de Meta vencido — sync detenido tras ${completed}/${accounts.length} cuentas`
          : stoppedForUnconfigured
            ? "Sin token de Meta conectado para este flavor"
            : stoppedForRateLimit
              ? `Frenado por límite de Meta tras ${completed}/${accounts.length} cuentas`
              : okCount < accounts.length
                ? `Manual: ${okCount} actualizados · ${accounts.length - okCount} con error`
                : `Manual: ${okCount}/${accounts.length} ok`;
        dispatch({ type: "finish" });
        invalidateMetaCache();
        runningRef.current = false;
        void refreshLinkedCount();
        await releaseLock(summary);
      }
    },
    [acquireLock, refreshLinkedCount, releaseLock, runSingle],
  );

  const syncBatch = useCallback(
    async (limit = META_BATCH_DEFAULT) => {
      if (!canSyncAllLinked) {
        throw new Error("Solo administradores pueden ejecutar tandas de 10 en 10.");
      }
      if (!allowsMetaManualBatch10(selectedFlavorId) || !syncSwitches.manualSyncEnabled) return;
      if (runningRef.current || teamMetaSyncBlocksUser(teamSync, currentUserId)) return;
      await refreshLinkedCount();
      const cap = Math.min(META_BATCH_DEFAULT, Math.max(1, Math.floor(limit)));
      const saved = readBatchCycle(selectedFlavorId);
      const doneSet = new Set(saved.completedClientIds);
      const pending = accountsRef.current.filter((acc) => !doneSet.has(acc.clientId));
      const pool = pending.length > 0 ? pending : accountsRef.current;
      const baseCompleted = pending.length > 0 ? saved.completedClientIds : [];
      const batch = pool.slice(0, cap);
      await runAccountBatch(batch, "batch10");
      const batchIds = batch.map((a) => a.clientId);
      const nextCompleted = Array.from(new Set([...baseCompleted, ...batchIds]));
      persistCycle(nextCompleted, batchIds);
    },
    [canSyncAllLinked, currentUserId, persistCycle, refreshLinkedCount, runAccountBatch, selectedFlavorId, syncSwitches, teamSync],
  );

  const syncSelectedClients = useCallback(
    async (clientIds: string[]) => {
      if (!syncSwitches.manualSyncEnabled) return;
      if (runningRef.current || teamMetaSyncBlocksUser(teamSync, currentUserId)) return;
      await refreshLinkedCount();
      const isUserTokenMode = allowsMetaManualBatch10(selectedFlavorId);
      const wanted = new Set(clientIds.slice(0, META_BATCH_DEFAULT));
      const batch = accountsRef.current
        .filter((acc) => wanted.has(acc.clientId))
        .filter((acc) => !isUserTokenMode || canSyncAllLinked || !isSyncedTodayAr(acc.lastSyncedAt))
        .slice(0, META_BATCH_DEFAULT);
      if (batch.length === 0) return;
      const mode: ManualSyncMode =
        isUserTokenMode && canSyncAllLinked ? "batch10" : "client";
      await runAccountBatch(batch, mode);
      if (isUserTokenMode) {
        const saved = readBatchCycle(selectedFlavorId);
        const batchIds = batch.map((a) => a.clientId);
        const nextCompleted = Array.from(new Set([...saved.completedClientIds, ...batchIds]));
        persistCycle(nextCompleted, batchIds);
      }
    },
    [canSyncAllLinked, currentUserId, persistCycle, refreshLinkedCount, runAccountBatch, selectedFlavorId, syncSwitches, teamSync],
  );

  const repeatLastBatch = useCallback(async () => {
    if (!canSyncAllLinked) {
      throw new Error("Solo administradores pueden repetir pasadas en el mismo día.");
    }
    if (!allowsMetaManualBatch10(selectedFlavorId) || !syncSwitches.manualSyncEnabled) return;
    if (runningRef.current || teamMetaSyncBlocksUser(teamSync, currentUserId)) return;
    await refreshLinkedCount();
    const saved = readBatchCycle(selectedFlavorId);
    const wanted = new Set(saved.lastBatchClientIds.slice(0, META_BATCH_DEFAULT));
    const batch = accountsRef.current
      .filter((acc) => wanted.has(acc.clientId))
      .slice(0, META_BATCH_DEFAULT);
    if (batch.length === 0) return;
    await runAccountBatch(batch, "batch10");
  }, [canSyncAllLinked, currentUserId, refreshLinkedCount, runAccountBatch, selectedFlavorId, syncSwitches, teamSync]);

  const syncAllLinked = useCallback(async () => {
    if (!allowsMetaBatchSync(selectedFlavorId)) return;
    if (!syncSwitches.manualSyncEnabled) {
      throw new Error(manualSyncDisabledMessage(syncSwitches));
    }
    if (!canSyncAllLinked) {
      throw new Error("Solo administradores pueden sincronizar todas las cuentas.");
    }
    if (runningRef.current || teamMetaSyncBlocksUser(teamSync, currentUserId)) return;
    await refreshLinkedCount();
    await runAccountBatch(accountsRef.current, "all");
  }, [canSyncAllLinked, currentUserId, refreshLinkedCount, runAccountBatch, selectedFlavorId, syncSwitches, teamSync]);

  const dismissDone = useCallback(() => dispatch({ type: "dismiss_done" }), []);

  const teamSyncBlocked = teamMetaSyncBlocksUser(teamSync, currentUserId);
  const teamSyncBlockedMessage = teamSyncBlocked
    ? teamSync?.started_by_name
      ? `Ya hay un sync en curso (por ${teamSync.started_by_name})`
      : "Ya hay un sync en curso"
    : null;

  const displayProgress = useMemo(() => {
    if (progress.status === "running" || progress.status === "done" || progress.status === "error") {
      return progress;
    }
    if (isTeamMetaSyncRunning(teamSync)) {
      return mapTeamSyncRowToProgress(teamSync!);
    }
    return progress;
  }, [progress, teamSync]);

  const lastSyncLabel = useMemo(
    () => formatMetaTeamLastSyncLabel(teamSync?.last_synced_at),
    [teamSync?.last_synced_at],
  );

  const tokenExpired = localTokenExpired || Number(teamSync?.last_error_code) === 190;

  const value = useMemo(
    () => ({
      progress,
      displayProgress,
      teamSync,
      teamSyncBlocked,
      teamSyncBlockedMessage,
      lastSyncLabel,
      metaConfigured,
      tokenExpired,
      linkedCount,
      loadingLinks,
      syncClient,
      syncBatch,
      syncSelectedClients,
      repeatLastBatch,
      linkedAccounts,
      availableCredentials,
      selectedCredentialId,
      setSelectedCredentialId,
      completedClientIds,
      lastBatchClientIds,
      batchRemainingCount,
      resetBatchCycle,
      syncAllLinked,
      syncSwitches,
      autoSyncEnabled: syncSwitches.autoSyncEnabled,
      manualSyncEnabled: syncSwitches.manualSyncEnabled,
      disabledByEnv: syncSwitches.disabledByEnv,
      pausedReason: syncSwitches.pausedReason,
      isFlavorAdmin: canSyncAllLinked,
      canSyncAllLinked,
      updateSyncSwitches,
      dismissDone,
      refreshLinkedCount,
    }),
    [
      progress,
      displayProgress,
      teamSync,
      teamSyncBlocked,
      teamSyncBlockedMessage,
      lastSyncLabel,
      metaConfigured,
      tokenExpired,
      linkedCount,
      loadingLinks,
      syncClient,
      syncBatch,
      syncSelectedClients,
      repeatLastBatch,
      linkedAccounts,
      availableCredentials,
      selectedCredentialId,
      setSelectedCredentialId,
      completedClientIds,
      lastBatchClientIds,
      batchRemainingCount,
      resetBatchCycle,
      syncAllLinked,
      syncSwitches,
      canSyncAllLinked,
      updateSyncSwitches,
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