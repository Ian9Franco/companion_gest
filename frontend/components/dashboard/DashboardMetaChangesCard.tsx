"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight, ChevronDown, Loader2, User } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { CLIENT_PALETTES, type Client } from "@/lib/types";
import {
  CHANGE_KIND_META,
  ENTITY_LEVEL_LABEL,
  formatArtTime,
  formatChangeDetails,
  getArtDateString,
  type MetaStructureChangeRow,
} from "@/lib/meta/changeFormat";
import { META_SYNCED_EVENT, readMetaCache, writeMetaCache } from "@/lib/meta/metaCache";
import { ShareMetaToChatButton } from "@/components/clients/ShareMetaToChatButton";
import { getMetaChangeEventIso, groupMetaChangesByClientSorted } from "@/lib/meta/structureChangeSort";
import { fetchMetaStructureChangesForToday } from "@/lib/meta/metaStructureChangesQuery";
import { MetaChangeAdsManagerButton } from "@/components/meta/MetaChangeAdsContext";
import { CollapsibleGrid } from "@/components/ui/CollapsibleGrid";
import { trackButtonEdge } from "@/lib/trackButtonEdge";

const MAX_ITEMS_PER_CLIENT = 5;

interface DashboardMetaChangesCardProps {
  clients: Client[];
  clientFilter: string;
  selectedFlavorId: string | null;
}

export function DashboardMetaChangesCard({
  clients,
  clientFilter,
  selectedFlavorId,
}: DashboardMetaChangesCardProps) {
  const [rows, setRows] = useState<MetaStructureChangeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);

  const load = useCallback(
    async (forceRefresh = false) => {
      const todayStr = getArtDateString(0);
      const cacheKey = `dashboard-changes:${selectedFlavorId ?? "default"}:${clientFilter}:${todayStr}`;
      if (!forceRefresh) {
        const cached = readMetaCache<MetaStructureChangeRow[]>(cacheKey);
        if (cached) {
          setRows(cached);
          setLoading(false);
          return;
        }
      }
      if (!isSupabaseConfigured()) {
        setRows([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const nextRows = await fetchMetaStructureChangesForToday({
          clientFilter,
          limit: 200,
        });
        setRows(nextRows);
        writeMetaCache(cacheKey, nextRows);
      } finally {
        setLoading(false);
      }
    },
    [clientFilter, selectedFlavorId],
  );

  useEffect(() => {
    void load();
    const onSynced = () => {
      void load(true);
    };
    window.addEventListener(META_SYNCED_EVENT, onSynced);
    return () => window.removeEventListener(META_SYNCED_EVENT, onSynced);
  }, [load]);

  const clientMap = useMemo(
    () => new Map(clients.map((c) => [c.id, c])),
    [clients],
  );

  const summary = useMemo(() => {
    let added = 0;
    let changed = 0;
    let deactivated = 0;
    for (const r of rows) {
      if (r.change_kind === "added") added++;
      else if (r.change_kind === "changed") changed++;
      else if (r.change_kind === "deactivated") deactivated++;
    }
    return { added, changed, deactivated };
  }, [rows]);

  const groupedByClient = useMemo(() => groupMetaChangesByClientSorted(rows), [rows]);

  const hasSummary = rows.length > 0;

  return (
    <section className="rounded-[22px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
          className="inline-flex items-center gap-2 min-w-0 text-left text-sm font-bold text-[var(--text-primary)] cursor-pointer hover:opacity-80"
        >
          <motion.span
            animate={{ rotate: open ? 0 : -90 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="inline-flex shrink-0 text-[var(--text-muted)]"
          >
            <ChevronDown className="w-4 h-4" />
          </motion.span>
          <span className="truncate">Cambios en Meta Ads (hoy)</span>
        </button>

        {hasSummary && (
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
            {summary.added > 0 && (
              <span className="keep-light rounded-full border border-[#BBF7D0] bg-[#DCFCE7] text-[#15803D] px-2 py-0.5">
                +{summary.added} {summary.added === 1 ? "nuevo" : "nuevos"}
              </span>
            )}
            {summary.changed > 0 && (
              <span className="keep-light rounded-full border border-[#BFDBFE] bg-[#DBEAFE] text-[#1D4ED8] px-2 py-0.5">
                {summary.changed} {summary.changed === 1 ? "modificado" : "modificados"}
              </span>
            )}
            {summary.deactivated > 0 && (
              <span className="keep-light rounded-full border border-[#FECACA] bg-[#FEE2E2] text-[#B91C1C] px-2 py-0.5">
                {summary.deactivated} {summary.deactivated === 1 ? "desactivado" : "desactivados"}
              </span>
            )}
          </div>
        )}
      </div>

      <p className="text-[11px] text-[var(--text-muted)] -mt-1">
        Movimientos detectados en las pasadas de hoy, agrupados por cliente.
      </p>

      <CollapsibleGrid open={open} innerClassName="transition-opacity duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)]">
        <div className="space-y-3 pt-0.5">
          {loading ? (
            <div className="flex items-center gap-2 py-2 text-xs text-[var(--text-muted)]">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              Consultando cambios de hoy en Meta Ads...
            </div>
          ) : groupedByClient.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-muted)]/30 px-3 py-3 text-xs text-[var(--text-muted)]">
              Sin cambios registrados hoy en Meta Ads.
            </div>
          ) : (
            <motion.div layout className="space-y-2.5">
              {groupedByClient.map(([cId, items]) => {
                const client = clientMap.get(cId);
                const palette = client
                  ? CLIENT_PALETTES[client.palette] ?? CLIENT_PALETTES.amber
                  : CLIENT_PALETTES.amber;
                const visibleItems = items.slice(0, MAX_ITEMS_PER_CLIENT);
                const hiddenCount = items.length - visibleItems.length;

                return (
                  <div key={cId} className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: palette.accent }}
                        />
                        <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                          {client?.name ?? "Cliente"}
                        </span>
                        <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-1.5 py-px text-[9px] font-bold text-[var(--text-secondary)] shrink-0">
                          {items.length} {items.length === 1 ? "cambio" : "cambios"}
                        </span>
                      </div>

                      {client && (
                        <Link
                          href={`/clients/${client.id}?tab=marketing`}
                          className="link-accent-alt inline-flex items-center gap-0.5 text-[10px] font-bold shrink-0"
                        >
                          Ver dossier <ArrowUpRight className="w-3 h-3" />
                        </Link>
                      )}
                    </div>

                    <ul className="space-y-1.5">
                      {visibleItems.map((item) => {
                        const kindMeta = CHANGE_KIND_META[item.change_kind];
                        const details = formatChangeDetails(item);
                        const timeStr = formatArtTime(getMetaChangeEventIso(item));
                        return (
                          <li key={item.id}>
                            <div
                              onPointerMove={trackButtonEdge}
                              className="ui-edge-light ui-row-control ui-selectable-surface group relative overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 transition-colors hover:border-[var(--border-strong)]"
                            >
                              <div className="relative z-10 flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1 min-w-0">
                                    <span
                                      className={`keep-light inline-flex items-center rounded-full border px-1.5 py-px text-[9px] font-bold shrink-0 ${kindMeta.badgeClass}`}
                                    >
                                      {kindMeta.label}
                                    </span>
                                    <span className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-1.5 py-px text-[9px] font-bold text-[var(--text-secondary)] shrink-0">
                                      {ENTITY_LEVEL_LABEL[item.entity_level]}
                                    </span>
                                    {timeStr && (
                                      <span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)] shrink-0">
                                        {timeStr}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[13px] font-bold text-[var(--text-primary)] truncate leading-tight mt-0.5">
                                    {item.entity_name}
                                  </p>
                                  {details.length > 0 && (
                                    <p className="text-[10px] text-[var(--text-secondary)] truncate leading-tight">
                                      {details.join(" · ")}
                                    </p>
                                  )}
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0 text-[10px] text-[var(--text-muted)]">
                                  {item.actor_name && (
                                    <span className="inline-flex items-center gap-0.5 font-semibold max-w-[8rem] truncate">
                                      <User className="w-3 h-3 shrink-0" />
                                      {item.actor_name}
                                    </span>
                                  )}
                                  <MetaChangeAdsManagerButton clients={clients} clientId={cId} row={item} />
                                  <ShareMetaToChatButton
                                    compact
                                    clientId={cId}
                                    clientName={client?.name}
                                    title={`${kindMeta.label} · ${ENTITY_LEVEL_LABEL[item.entity_level]}: ${item.entity_name}`}
                                    summary={[
                                      "Hoy",
                                      timeStr ? `${timeStr} hs` : "",
                                      item.actor_name ? `por ${item.actor_name}` : "",
                                      details.length > 0 ? details.join(" · ") : "",
                                    ]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  />
                                </div>
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>

                    {hiddenCount > 0 && client && (
                      <Link
                        href={`/clients/${client.id}?tab=marketing`}
                        className="inline-block pl-0.5 text-[10px] font-bold text-[var(--accent-primary)] hover:underline"
                      >
                        + {hiddenCount} {hiddenCount === 1 ? "cambio más" : "cambios más"} en el dossier →
                      </Link>
                    )}
                  </div>
                );
              })}
            </motion.div>
          )}
        </div>
      </CollapsibleGrid>
    </section>
  );
}