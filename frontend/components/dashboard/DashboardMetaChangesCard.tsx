"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, History, Loader2 } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { META_SYNCED_EVENT, readMetaCache, writeMetaCache } from "@/lib/meta/metaCache";
import type { Client } from "@/lib/types";
import {
  CHANGE_KIND_META,
  ENTITY_LEVEL_LABEL,
  formatChangeDetails,
  formatSyncDateLabel,
  getArtDateString,
  type MetaStructureChangeRow,
} from "@/lib/meta/changeFormat";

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

  const load = useCallback(async (forceRefresh = false) => {
    const cacheKey = `dashboard-changes:${selectedFlavorId ?? "default"}:${clientFilter}`;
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
      const yesterdayStr = getArtDateString(-1);
      let query = supabase
        .from("client_ad_structure_changes")
        .select(
          "id,client_id,flavor_id,sync_date,synced_at,change_kind,entity_level,external_id,entity_name,changed_fields,field_diffs,actor_name",
        )
        .eq("source", "meta")
        .gte("sync_date", yesterdayStr)
        .order("sync_date", { ascending: false })
        .order("synced_at", { ascending: false })
        .limit(40);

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
  }, [clientFilter, selectedFlavorId]);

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

  return (
    <section className="rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
            <History className="w-4 h-4 text-[var(--accent-primary)]" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[var(--text-primary)] truncate">
              Cambios en Meta Ads (vs. ayer)
            </h3>
            <p className="text-[11px] text-[var(--text-muted)]">
              Campañas, conjuntos y anuncios creados, modificados o desactivados desde ayer.
            </p>
          </div>
        </div>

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

      {loading ? (
        <div className="flex items-center gap-2 py-3 text-xs text-[var(--text-muted)]">
          <Loader2 className="w-4 h-4 animate-spin" />
          Consultando cambios recientes de Meta Ads...
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-muted)]/35 px-4 py-4 text-xs text-[var(--text-muted)]">
          Sin cambios registrados en Meta Ads entre ayer y hoy.
        </div>
      ) : (
        <ul className="max-h-[260px] space-y-2 overflow-y-auto overscroll-y-contain pr-1">
          {rows.map((item) => {
            const client = clientMap.get(item.client_id);
            const kindMeta = CHANGE_KIND_META[item.change_kind];
            const details = formatChangeDetails(item);
            return (
              <li
                key={item.id}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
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
                  <p className="text-[11px] text-[var(--text-secondary)] truncate">
                    {client?.name ?? "Cliente"} · {formatSyncDateLabel(item.sync_date)}
                    {item.actor_name ? ` · por ${item.actor_name}` : ""}
                    {details.length > 0 ? ` · ${details.join(" · ")}` : ""}
                  </p>
                </div>

                {client && (
                  <Link
                    href={`/clients/${client.id}?tab=marketing`}
                    className="link-accent-alt inline-flex items-center gap-0.5 text-[11px] font-bold shrink-0"
                  >
                    Ver dossier <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
