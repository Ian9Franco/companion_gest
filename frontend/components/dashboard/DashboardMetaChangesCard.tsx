"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, ChevronDown, History, Loader2, User } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { CLIENT_PALETTES, type Client } from "@/lib/types";
import {
  CHANGE_KIND_META,
  ENTITY_LEVEL_LABEL,
  formatChangeDetails,
  getArtDateString,
  type MetaStructureChangeRow,
} from "@/lib/meta/changeFormat";
import { META_SYNCED_EVENT, readMetaCache, writeMetaCache } from "@/lib/meta/metaCache";
import { ShareMetaToChatButton } from "@/components/clients/ShareMetaToChatButton";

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
      const supabase = getSupabaseClient();
      if (!supabase) {
        setRows([]);
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        let query = supabase
          .from("client_ad_structure_changes")
          .select(
            "id,client_id,flavor_id,sync_date,synced_at,change_kind,entity_level,external_id,entity_name,changed_fields,field_diffs,actor_name",
          )
          .eq("source", "meta")
          .eq("sync_date", todayStr)
          .order("synced_at", { ascending: false })
          .limit(200);

        if (clientFilter !== "all") {
          query = query.eq("client_id", clientFilter);
        }

        const { data, error } = await query;
        if (error) {
          console.error("[DashboardMetaChangesCard]", error);
          setRows([]);
          return;
        }

        const nextRows = (data ?? []) as MetaStructureChangeRow[];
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

  const groupedByClient = useMemo(() => {
    const map = new Map<string, MetaStructureChangeRow[]>();
    for (const row of rows) {
      const list = map.get(row.client_id) ?? [];
      list.push(row);
      map.set(row.client_id, list);
    }
    return [...map.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [rows]);

  return (
    <section className="rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
          className="flex items-center gap-2 min-w-0 text-left cursor-pointer hover:opacity-85"
        >
          <div className="w-8 h-8 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
            <History className="w-4 h-4 text-[var(--accent-primary)]" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[var(--text-primary)] truncate inline-flex items-center gap-1.5">
              <span>Cambios en Meta Ads (hoy)</span>
              <motion.span
                animate={{ rotate: open ? 0 : -90 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="inline-flex text-[var(--text-muted)]"
              >
                <ChevronDown className="w-4 h-4" />
              </motion.span>
            </h3>
            <p className="text-[11px] text-[var(--text-muted)]">
              Movimientos detectados en las pasadas de hoy, agrupados por cliente.
            </p>
          </div>
        </button>

        {rows.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold">
            {summary.added > 0 && (
              <span className="keep-light rounded-full border border-[#BBF7D0] bg-[#DCFCE7] text-[#15803D] px-2.5 py-0.5">
                +{summary.added} {summary.added === 1 ? "nuevo" : "nuevos"}
              </span>
            )}
            {summary.changed > 0 && (
              <span className="keep-light rounded-full border border-[#BFDBFE] bg-[#DBEAFE] text-[#1D4ED8] px-2.5 py-0.5">
                {summary.changed} {summary.changed === 1 ? "modificado" : "modificados"}
              </span>
            )}
            {summary.deactivated > 0 && (
              <span className="keep-light rounded-full border border-[#FECACA] bg-[#FEE2E2] text-[#B91C1C] px-2.5 py-0.5">
                {summary.deactivated} {summary.deactivated === 1 ? "desactivado" : "desactivados"}
              </span>
            )}
          </div>
        )}
      </div>

      <AnimatePresence initial={false}>
      {open && (
        <motion.div
          key="meta-changes-body"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="overflow-hidden"
        >
      {loading ? (
        <div className="flex items-center gap-2 py-3 text-xs text-[var(--text-muted)]">
          <Loader2 className="w-4 h-4 animate-spin" />
          Consultando cambios de hoy en Meta Ads...
        </div>
      ) : groupedByClient.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-muted)]/35 px-4 py-4 text-xs text-[var(--text-muted)]">
          Sin cambios registrados hoy en Meta Ads.
        </div>
      ) : (
        <div className="max-h-[360px] space-y-2.5 overflow-y-auto overscroll-y-contain pr-1">
          {groupedByClient.map(([cId, items]) => {
            const client = clientMap.get(cId);
            const palette = client
              ? CLIENT_PALETTES[client.palette] ?? CLIENT_PALETTES.amber
              : CLIENT_PALETTES.amber;
            const visibleItems = items.slice(0, MAX_ITEMS_PER_CLIENT);
            const hiddenCount = items.length - visibleItems.length;

            return (
              <div
                key={cId}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/30 p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: palette.accent }}
                    />
                    <span className="text-xs font-extrabold text-[var(--text-primary)] truncate">
                      {client?.name ?? "Cliente"}
                    </span>
                    <span className="rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
                      {items.length} {items.length === 1 ? "cambio" : "cambios"}
                    </span>
                  </div>

                  {client && (
                    <Link
                      href={`/clients/${client.id}?tab=marketing`}
                      className="link-accent-alt inline-flex items-center gap-0.5 text-[11px] font-bold shrink-0"
                    >
                      Ver dossier <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                  )}
                </div>

                <ul className="space-y-1.5">
                  {visibleItems.map((item) => {
                    const kindMeta = CHANGE_KIND_META[item.change_kind];
                    const details = formatChangeDetails(item);
                    return (
                      <li
                        key={item.id}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 flex flex-col gap-0.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span
                              className={`keep-light inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold shrink-0 ${kindMeta.badgeClass}`}
                            >
                              {kindMeta.label}
                            </span>
                            <span className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-secondary)] shrink-0">
                              {ENTITY_LEVEL_LABEL[item.entity_level]}
                            </span>
                            <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                              {item.entity_name}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-[10.5px] text-[var(--text-muted)] shrink-0">
                            {item.actor_name && (
                              <span className="inline-flex items-center gap-1 font-semibold">
                                <User className="w-3 h-3" />
                                {item.actor_name}
                              </span>
                            )}
                            <ShareMetaToChatButton
                              compact
                              clientId={cId}
                              clientName={client?.name}
                              title={`${kindMeta.label} · ${ENTITY_LEVEL_LABEL[item.entity_level]}: ${item.entity_name}`}
                              summary={[
                                "Hoy",
                                item.actor_name ? `por ${item.actor_name}` : "",
                                details.length > 0 ? details.join(" · ") : "",
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            />
                          </div>
                        </div>
                        {details.length > 0 && (
                          <p className="text-[11px] text-[var(--text-secondary)]">
                            {details.join(" · ")}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>

                {hiddenCount > 0 && client && (
                  <Link
                    href={`/clients/${client.id}?tab=marketing`}
                    className="inline-block text-[11px] font-bold text-[var(--accent-primary)] hover:underline pl-1"
                  >
                    + {hiddenCount} {hiddenCount === 1 ? "cambio más" : "cambios más"} en el dossier →
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      )}
        </motion.div>
      )}
      </AnimatePresence>
    </section>
  );
}
