"use client";

import { useState, type CSSProperties } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Megaphone } from "lucide-react";
import { InstagramBatchSyncButton } from "@/components/clients/InstagramBatchSyncButton";
import { MetaSyncSwitches } from "@/components/meta/MetaSyncSwitches";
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

  if (!metaSync || (metaSync.linkedCount ?? 0) <= 0) return null;

  const status =
    metaSync.displayProgress.status === "running"
      ? teamMetaRunningLabel(metaSync.teamSync) ||
        `Sincronizando… ${metaSync.displayProgress.percent}%`
      : metaSync.displayProgress.status === "done"
        ? `Última pasada ${metaSync.displayProgress.succeededCount}/${metaSync.displayProgress.total}`
        : `${metaSync.linkedCount} cuenta(s) · ads_read`;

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
          <span className={`block truncate text-[10px] ${muted}`}>{status}</span>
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
                  <button
                    type="button"
                    disabled={metaSyncBusy || metaSync.loadingLinks}
                    onClick={() => void metaSync.syncBatch(10)}
                    className={`inline-flex min-h-9 w-full items-center justify-center rounded-xl px-2 text-[10.5px] font-bold disabled:cursor-not-allowed disabled:opacity-45 ${ghost} cursor-pointer ${focusRing}`}
                  >
                    {metaSync.batchRemainingCount > 0
                      ? `Continuar tanda (${Math.min(10, metaSync.batchRemainingCount)} de ${metaSync.batchRemainingCount})`
                      : "Pasada (máx. 10)"}
                  </button>
                  {metaSync.batchRemainingCount > 0 && !metaSyncBusy ? (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-[var(--border-subtle)] px-2.5 py-1.5 text-[10px]">
                      <span className={muted}>
                        Quedan <strong>{metaSync.batchRemainingCount}</strong> cliente(s). ¿Continuar?
                      </span>
                      <button
                        type="button"
                        onClick={() => metaSync.resetBatchCycle()}
                        className={`shrink-0 font-bold underline cursor-pointer ${textPrimary}`}
                      >
                        Listo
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
              {!metaSync.autoSyncEnabled ? (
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
