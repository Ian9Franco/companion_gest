"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { History, Loader2, User } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  CHANGE_KIND_META,
  ENTITY_LEVEL_LABEL,
  formatChangeDetails,
  formatSyncDateLabel,
  getArtDateString,
  type MetaStructureChangeRow,
} from "@/lib/meta/changeFormat";
import { META_SYNCED_EVENT, readMetaCache, writeMetaCache } from "@/lib/meta/metaCache";

type KindFilter = "all" | MetaStructureChangeRow["change_kind"];

interface ClientMetaStructureChangesPanelProps {
  clientId: string;
}

export function ClientMetaStructureChangesPanel({
  clientId,
}: ClientMetaStructureChangesPanelProps) {
  const [windowDays, setWindowDays] = useState<7 | 30>(7);
  const [rows, setRows] = useState<MetaStructureChangeRow[]>([]);
  const [hasLinks, setHasLinks] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<KindFilter>("all");

  const load = useCallback(
    async (forceRefresh = false) => {
      const cacheKey = `changes:${clientId}:${windowDays}`;
      if (!forceRefresh) {
        const cached = readMetaCache<{
          hasLinks: boolean;
          rows: MetaStructureChangeRow[];
        }>(cacheKey);
        if (cached) {
          setHasLinks(cached.hasLinks);
          setRows(cached.rows);
          setLoading(false);
          return;
        }
      }
      if (!isSupabaseConfigured()) {
        setHasLinks(false);
        setRows([]);
        setLoading(false);
        return;
      }
      const supabase = getSupabaseClient();
      if (!supabase) {
        setHasLinks(false);
        setRows([]);
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const sinceStr = getArtDateString(-(windowDays - 1));
        const { data: links, error: linksError } = await supabase
          .from("client_ad_account_links")
          .select("id")
          .eq("client_id", clientId)
          .eq("source", "meta")
          .eq("active", true);

        if (linksError || !links?.length) {
          setHasLinks(false);
          setRows([]);
          if (!linksError) writeMetaCache(cacheKey, { hasLinks: false, rows: [] });
          return;
        }

        setHasLinks(true);

        const { data, error } = await supabase
          .from("client_ad_structure_changes")
          .select(
            "id,client_id,flavor_id,sync_date,synced_at,change_kind,entity_level,external_id,entity_name,changed_fields,field_diffs,actor_name",
          )
          .eq("client_id", clientId)
          .eq("source", "meta")
          .gte("sync_date", sinceStr)
          .order("sync_date", { ascending: false })
          .order("synced_at", { ascending: false })
          .limit(120);

        if (error) {
          console.error("[ClientMetaStructureChangesPanel]", error);
          setRows([]);
          return;
        }

        const nextRows = (data ?? []) as MetaStructureChangeRow[];
        setRows(nextRows);
        writeMetaCache(cacheKey, { hasLinks: true, rows: nextRows });
      } finally {
        setLoading(false);
      }
    },
    [clientId, windowDays],
  );

  useEffect(() => {
    void load();
    const onSynced = (e: Event) => {
      const detail = (e as CustomEvent<{ clientId?: string }>).detail;
      if (!detail?.clientId || detail.clientId === clientId) {
        void load(true);
      }
    };
    window.addEventListener(META_SYNCED_EVENT, onSynced);
    return () => window.removeEventListener(META_SYNCED_EVENT, onSynced);
  }, [load, clientId]);

  const counts = useMemo(() => {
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

  const filteredRows = useMemo(() => {
    if (filter === "all") return rows;
    return rows.filter((r) => r.change_kind === filter);
  }, [rows, filter]);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, MetaStructureChangeRow[]>();
    for (const row of filteredRows) {
      const list = map.get(row.sync_date) ?? [];
      list.push(row);
      map.set(row.sync_date, list);
    }
    return [...map.entries()];
  }, [filteredRows]);

  const todayStr = getArtDateString(0);
  const yesterdayStr = getArtDateString(-1);

  if (hasLinks === false && !loading) {
    return null;
  }

  return (
    <section className="rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
            <History className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            Historial de cambios en Meta Ads
          </h3>
          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
            {windowDays === 7
              ? "Últimos 7 días (priorizando hoy y día anterior)."
              : "Histórico de los últimos 30 días."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full bg-[var(--bg-muted)] border border-[var(--border-subtle)] p-0.5">
            {(
              [
                { days: 7, label: "7 días" },
                { days: 30, label: "Histórico 30d" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.days}
                type="button"
                onClick={() => setWindowDays(opt.days)}
                className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold transition-colors cursor-pointer ${
                  windowDays === opt.days
                    ? "bg-[var(--text-primary)] text-[var(--bg-surface)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {rows.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { key: "all", label: `Todos (${rows.length})` },
                  { key: "added", label: `Nuevos (${counts.added})` },
                  { key: "changed", label: `Modificados (${counts.changed})` },
                  { key: "deactivated", label: `Desactivados (${counts.deactivated})` },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setFilter(opt.key)}
                  className={`rounded-full px-2.5 py-1 text-[10.5px] font-bold border transition-colors cursor-pointer ${
                    filter === opt.key
                      ? "bg-[var(--text-primary)] text-[var(--bg-surface)] border-[var(--text-primary)]"
                      : "bg-[var(--bg-muted)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-4 text-xs text-[var(--text-muted)]">
          <Loader2 className="w-4 h-4 animate-spin" />
          Cargando historial de cambios...
        </div>
      ) : groupedByDate.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 px-4 py-5 text-center text-xs text-[var(--text-muted)]">
          Sin cambios estructurales registrados en los últimos {windowDays} días.
        </div>
      ) : (
        <div className="space-y-4 max-h-[420px] overflow-y-auto pr-1">
          {groupedByDate.map(([syncDate, items]) => {
            const isRecent = syncDate === todayStr || syncDate === yesterdayStr;
            const dateBadge =
              syncDate === todayStr
                ? "Hoy"
                : syncDate === yesterdayStr
                  ? "Día anterior (Ayer)"
                  : formatSyncDateLabel(syncDate);

            return (
              <div
                key={syncDate}
                className={
                  isRecent
                    ? "rounded-2xl border border-[var(--accent-primary)]/35 bg-[var(--accent-primary)]/[0.04] p-3 space-y-2"
                    : "space-y-2"
                }
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[11px] font-extrabold uppercase tracking-wider ${
                      isRecent
                        ? "text-[var(--accent-primary)]"
                        : "text-[var(--text-secondary)]"
                    }`}
                  >
                    {dateBadge}
                  </span>
                  <span className="text-[10px] font-mono text-[var(--text-muted)]">
                    {syncDate} · {items.length} {items.length === 1 ? "cambio" : "cambios"}
                  </span>
                </div>

                <ul className="space-y-1.5">
                  {items.map((item) => {
                    const kindMeta = CHANGE_KIND_META[item.change_kind];
                    const details = formatChangeDetails(item);
                    return (
                      <li
                        key={item.id}
                        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 flex flex-col gap-1"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span
                              className={`keep-light inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${kindMeta.badgeClass}`}
                            >
                              {kindMeta.label}
                            </span>
                            <span className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
                              {ENTITY_LEVEL_LABEL[item.entity_level]}
                            </span>
                            <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                              {item.entity_name}
                            </span>
                          </div>

                          {item.actor_name && (
                            <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[var(--text-muted)]">
                              <User className="w-3 h-3" />
                              {item.actor_name}
                            </span>
                          )}
                        </div>

                        {Array.isArray(item.field_diffs) && item.field_diffs.length > 0 ? (
                          <div className="mt-1 space-y-1 font-mono text-[11px]">
                            {item.field_diffs.map((d, idx) => (
                              <div key={`${d.field}-${idx}`} className="space-y-0.5">
                                {d.before && (
                                  <div className="keep-light rounded px-2 py-0.5 bg-[#FEE2E2] text-[#991B1B]">
                                    - {d.field}: {d.before}
                                  </div>
                                )}
                                {d.after && (
                                  <div className="keep-light rounded px-2 py-0.5 bg-[#DCFCE7] text-[#166534]">
                                    + {d.field}: {d.after}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          details.length > 0 && (
                            <p className="text-[11px] text-[var(--text-secondary)] pl-0.5">
                              {details.join(" · ")}
                            </p>
                          )
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
