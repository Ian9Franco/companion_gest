"use client";

import { useState, type CSSProperties } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Lock, Megaphone } from "lucide-react";
import { InstagramBatchSyncButton } from "@/components/clients/InstagramBatchSyncButton";
import { MetaSyncSwitches } from "@/components/meta/MetaSyncSwitches";
import { isSyncedTodayAr } from "@/lib/meta/metaSyncCooldown";
import { teamMetaRunningLabel } from "@/lib/meta/teamSyncDisplay";
import type { UseIslandStateReturn } from "@/lib/dynamicIsland/useIslandState";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import type { IslandUi } from "./islandUiClasses";

type Props = {
  ui: IslandUi;
  state: UseIslandStateReturn;
};

/**
 * Controles de Meta Ads e Instagram, plegados dentro de Acceso rápido
 * para no ocupar la agenda.
 */
export function IslandMetaTools({ ui, state }: Props) {
  const { textPrimary, muted, faint, ghost, inset, focusRing, tone } = ui;
  const { metaSync, metaSyncBusy, manualMetaSyncEnabled, batchSyncAllowed, reducedMotion } = state;
  const [open, setOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  if (!metaSync || (metaSync.linkedCount ?? 0) <= 0) return null;

  const isTokenExpired = Boolean(metaSync.tokenExpired || metaSync.displayProgress.tokenExpired);
  const isError =
    isTokenExpired || metaSync.displayProgress.status === "error";
  const isPartial =
    !isError &&
    metaSync.displayProgress.status === "done" &&
    Boolean(metaSync.displayProgress.partial);

  const status =
    metaSync.displayProgress.status === "running"
      ? teamMetaRunningLabel(metaSync.teamSync) ||
        `Sincronizando… ${metaSync.displayProgress.percent}%`
      : isTokenExpired
        ? "Token de Meta vencido"
        : metaSync.displayProgress.status === "error"
          ? metaSync.displayProgress.errorSummary || "Error en sincronización de Meta"
          : metaSync.metaConfigured === false
            ? "Sin token de Meta conectado"
            : isPartial
              ? `${metaSync.displayProgress.succeededCount} actualizados · ${metaSync.displayProgress.failedCount} con error`
              : metaSync.displayProgress.status === "done"
                ? `Última pasada ${metaSync.displayProgress.succeededCount}/${metaSync.displayProgress.total}`
                : `${metaSync.linkedCount} cuenta(s) · ads_read`;

  const isAdmin = metaSync.isFlavorAdmin;
  const isUserTokenMode = !batchSyncAllowed;
  const hasMultipleTokens = metaSync.availableCredentials.length > 1;
  const syncedTodayCount = metaSync.linkedAccounts.filter((acc) =>
    isSyncedTodayAr(acc.lastSyncedAt),
  ).length;

  const statusToneClass = isError
    ? "text-rose-400 font-semibold"
    : isPartial || metaSync.metaConfigured === false
      ? "text-amber-400 font-semibold"
      : muted;

  return (
    <div className={`overflow-hidden rounded-2xl ${inset}`}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={`flex w-full cursor-pointer items-center gap-2 px-3 py-2.5 text-left touch-manipulation ${focusRing}`}
      >
        <Megaphone className="size-3.5 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-xs font-extrabold ${textPrimary}`}>
            Meta e Instagram
          </span>
          <span className={`block truncate text-[10px] ${statusToneClass}`}>{status}</span>
        </span>
        <ChevronDown
          className={`size-3.5 shrink-0 transition-transform ${open ? "rotate-180" : ""} ${muted}`}
          aria-hidden
        />
      </button>

      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            key="meta-tools"
            initial={reducedMotion ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={reducedMotion ? undefined : { height: 0, opacity: 0 }}
            transition={MOTION_SPRINGS.snappy}
            className="overflow-hidden"
          >
            <div className="space-y-2 px-3 pb-3">
              <p className={`text-[10px] ${faint}`}>{metaSync.lastSyncLabel}</p>
              {metaSync.teamSyncBlockedMessage ? (
                <p className={`text-[10px] font-semibold ${muted}`}>
                  {metaSync.teamSyncBlockedMessage}
                </p>
              ) : null}
              {manualMetaSyncEnabled ? (
                <div className="flex flex-col gap-1.5">
                  {hasMultipleTokens ? (
                    <div className="space-y-1 rounded-xl border border-[var(--border-subtle)] px-2.5 py-2">
                      <label
                        htmlFor="meta-token-selector"
                        className={`block text-[9.5px] font-bold uppercase tracking-wide ${muted}`}
                      >
                        Token a usar
                      </label>
                      <select
                        id="meta-token-selector"
                        value={metaSync.selectedCredentialId ?? ""}
                        onChange={(e) => metaSync.setSelectedCredentialId(e.target.value)}
                        className={`w-full rounded-lg border border-[var(--border-subtle)] bg-transparent px-2 py-1.5 text-[10.5px] font-semibold ${textPrimary} cursor-pointer ${focusRing}`}
                      >
                        {metaSync.availableCredentials.map((cred, idx) => {
                          const label = cred.label?.trim() || `Token #${idx + 1}`;
                          const suffix = cred.tokenLast4 ? ` ····${cred.tokenLast4}` : "";
                          return (
                            <option
                              key={cred.id}
                              value={cred.id}
                              className="bg-neutral-900 text-white"
                            >
                              {label}
                              {suffix}
                            </option>
                          );
                        })}
                      </select>
                      <p className={`text-[9.5px] leading-snug ${faint}`}>
                        Último elegido guardado. Si es un user token, puede compartir clientes del mismo portafolio comercial.
                      </p>
                    </div>
                  ) : null}

                  {isUserTokenMode ? (
                    isAdmin ? (
                      <>
                        <button
                          type="button"
                          disabled={metaSyncBusy || metaSync.loadingLinks}
                          onClick={() => void metaSync.syncBatch(10)}
                          className={`inline-flex min-h-9 w-full items-center justify-center rounded-xl px-2 text-[10.5px] font-bold disabled:cursor-not-allowed disabled:opacity-45 ${ghost} cursor-pointer ${focusRing}`}
                        >
                          {metaSync.batchRemainingCount > 0
                            ? `Siguientes (${Math.min(10, metaSync.batchRemainingCount)} de ${metaSync.batchRemainingCount})`
                            : "Pasada (máx. 10)"}
                        </button>

                        {metaSync.lastBatchClientIds.length > 0 && !metaSyncBusy ? (
                          <button
                            type="button"
                            onClick={() => void metaSync.repeatLastBatch()}
                            className={`inline-flex min-h-8 w-full items-center justify-center rounded-xl border border-[var(--border-subtle)] px-2 text-[10px] font-semibold ${textPrimary} cursor-pointer ${focusRing}`}
                          >
                            Repetir últimas ({metaSync.lastBatchClientIds.length})
                          </button>
                        ) : null}
                      </>
                    ) : (
                      <div className="flex items-start gap-1.5 rounded-xl border border-dashed border-[var(--border-subtle)] px-2.5 py-2 text-[9.5px] leading-snug">
                        <Lock className={`size-3 shrink-0 mt-0.5 ${muted}`} aria-hidden />
                        <span className={muted}>
                          Solo manual: elegí qué cliente refrescar (1 vez por día por cliente). Las tandas de 10 y repetir pasadas son solo para admins.
                        </span>
                      </div>
                    )
                  ) : (
                    <p className={`rounded-xl border border-dashed border-[var(--border-subtle)] px-2.5 py-2 text-[9.5px] leading-snug ${muted}`}>
                      Sync automático por horas (System User token). Sin tandas manuales de 10: podés refrescar cliente por cliente con cooldown.
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={() => setPickerOpen((v) => !v)}
                    className={`inline-flex min-h-8 w-full items-center justify-center rounded-xl border border-[var(--border-subtle)] px-2 text-[10px] font-semibold ${textPrimary} cursor-pointer ${focusRing}`}
                  >
                    {pickerOpen
                      ? "Cerrar selector manual"
                      : `Elegir clientes (${selectedIds.length}/10)`}
                  </button>

                  {pickerOpen && metaSync.linkedAccounts.length > 0 ? (
                    <div className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] p-2">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className={muted}>
                          Elegidos: <strong>{selectedIds.length}/10</strong>
                          {isUserTokenMode && !isAdmin && syncedTodayCount > 0 ? (
                            <span className={`ml-1.5 ${faint}`}>
                              · {syncedTodayCount} ya hoy
                            </span>
                          ) : null}
                        </span>
                        {selectedIds.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => setSelectedIds([])}
                            className={`font-semibold underline cursor-pointer ${muted}`}
                          >
                            Limpiar
                          </button>
                        ) : null}
                      </div>
                      <div className="max-h-40 overflow-y-auto overscroll-contain touch-pan-y space-y-1 pr-0.5">
                        {metaSync.linkedAccounts.map((acc) => {
                          const checked = selectedIds.includes(acc.clientId);
                          const isDoneToday = isSyncedTodayAr(acc.lastSyncedAt);
                          const isDone = metaSync.completedClientIds.includes(acc.clientId);
                          const isLast = metaSync.lastBatchClientIds.includes(acc.clientId);
                          const lockedForMember = isUserTokenMode && !isAdmin && isDoneToday;
                          const disableNew =
                            lockedForMember || (!checked && selectedIds.length >= 10);
                          return (
                            <label
                              key={acc.clientId}
                              title={
                                lockedForMember
                                  ? "Ya se refrescó hoy. Solo admins pueden repetir en el mismo día."
                                  : undefined
                              }
                              className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-[10.5px] ${
                                disableNew ? "opacity-45 cursor-not-allowed" : "cursor-pointer hover:bg-[var(--bg-muted)]"
                              }`}
                            >
                              <span className="flex min-w-0 items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={checked && !lockedForMember}
                                  disabled={disableNew}
                                  onChange={() =>
                                    setSelectedIds((prev) => {
                                      if (lockedForMember) return prev;
                                      return prev.includes(acc.clientId)
                                        ? prev.filter((id) => id !== acc.clientId)
                                        : prev.length < 10
                                          ? [...prev, acc.clientId]
                                          : prev;
                                    })
                                  }
                                />
                                <span className={`truncate font-semibold ${textPrimary}`}>
                                  {acc.clientName}
                                </span>
                              </span>
                              <span className={`shrink-0 text-[9px] font-bold uppercase ${faint}`}>
                                {isDoneToday
                                  ? "Hoy ✓"
                                  : isUserTokenMode && isLast && isAdmin
                                    ? "Última"
                                    : isUserTokenMode && isDone && isAdmin
                                      ? "Hecho"
                                      : ""}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        disabled={metaSyncBusy || selectedIds.length === 0}
                        onClick={() => {
                          const ids = selectedIds.slice(0, 10);
                          setSelectedIds([]);
                          setPickerOpen(false);
                          void metaSync.syncSelectedClients(ids);
                        }}
                        className={`inline-flex min-h-8 w-full items-center justify-center rounded-lg px-2 text-[10.5px] font-bold disabled:opacity-40 ${ghost} cursor-pointer`}
                      >
                        Sync elegidos ({selectedIds.length})
                      </button>
                    </div>
                  ) : null}

                  {isUserTokenMode && isAdmin && (metaSync.batchRemainingCount > 0 || metaSync.completedClientIds.length > 0) && !metaSyncBusy ? (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-[var(--border-subtle)] px-2.5 py-1.5 text-[10px]">
                      <span className={muted}>
                        {metaSync.batchRemainingCount > 0 ? (
                          <>
                            Quedan <strong>{metaSync.batchRemainingCount}</strong> pendiente(s). ¿Seguir o repetir?
                          </>
                        ) : (
                          "Ciclo completo."
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() => metaSync.resetBatchCycle()}
                        className={`shrink-0 font-bold underline cursor-pointer ${textPrimary}`}
                      >
                        Reiniciar
                      </button>
                    </div>
                  ) : null}
                  {batchSyncAllowed && metaSync.canSyncAllLinked && (metaSync.linkedCount ?? 0) > 10 ? (
                    <button
                      type="button"
                      disabled={metaSyncBusy || metaSync.loadingLinks}
                      onClick={() => void metaSync.syncAllLinked()}
                      className={`inline-flex min-h-9 w-full items-center justify-center rounded-xl px-2 text-[10.5px] font-bold disabled:cursor-not-allowed disabled:opacity-45 ${ghost} cursor-pointer ${focusRing}`}
                    >
                      Todas ({metaSync.linkedCount})
                    </button>
                  ) : null}
                  {batchSyncAllowed && metaSync.canSyncAllLinked ? (
                    <InstagramBatchSyncButton
                      label="Sync IG (todos)"
                      className={`min-h-9 w-full rounded-xl px-2 text-[10.5px] font-bold ${ghost} ${focusRing}`}
                    />
                  ) : null}
                </div>
              ) : (
                <p className={`text-[10px] font-semibold ${muted}`}>
                  Refresh manual pausado para este workspace
                  {metaSync.disabledByEnv ? " (kill switch de entorno activo)" : ""}.
                </p>
              )}
              {batchSyncAllowed && !metaSync.autoSyncEnabled ? (
                <p className={`text-[10px] ${faint}`}>
                  Sync automático pausado{metaSync.disabledByEnv ? " por entorno" : ""}.
                </p>
              ) : null}
              <div
                style={
                  {
                    "--text-primary": tone === "night" ? "#1c1917" : "#ffffff",
                    "--text-secondary":
                      tone === "night" ? "#44403c" : "rgba(255,255,255,0.85)",
                    "--text-muted":
                      tone === "night" ? "#57534e" : "rgba(255,255,255,0.72)",
                    "--bg-muted":
                      tone === "night" ? "rgba(0,0,0,0.07)" : "rgba(255,255,255,0.14)",
                    "--border-subtle":
                      tone === "night" ? "rgba(0,0,0,0.14)" : "rgba(255,255,255,0.22)",
                    "--ui-accent": "#292524",
                    "--island-warn": tone === "night" ? "#B45309" : "#fbbf24",
                  } as CSSProperties
                }
              >
                <MetaSyncSwitches badgeSurface={tone === "night" ? "light" : "dark"} />
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
