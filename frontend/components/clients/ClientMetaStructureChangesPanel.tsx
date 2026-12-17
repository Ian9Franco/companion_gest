"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Clock, History, Loader2, User } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  CHANGE_KIND_META,
  ENTITY_LEVEL_LABEL,
  formatAntiquityLabel,
  formatArtTime,
  formatChangeDetails,
  formatExactDateHeader,
  formatFieldDiffForDisplay,
  getArtDateString,
  groupRowsIntoEntityThreads,
  type MetaStructureChangeRow,
  type TimelineEntityThread,
} from "@/lib/meta/changeFormat";
import { META_STRUCTURE_CHANGE_SELECT } from "@/lib/meta/metaStructureChangesQuery";
import {
  compareMetaChangesByEventTimeDesc,
  getMetaChangeEventIso,
  sortMetaChangesByEventTimeDesc,
} from "@/lib/meta/structureChangeSort";
import { useAppStore } from "@/lib/store";
import { MetaChangeAdsManagerButton } from "@/components/meta/MetaChangeAdsContext";
import type { Client } from "@/lib/types";
import { META_SYNCED_EVENT, readMetaCache, writeMetaCache } from "@/lib/meta/metaCache";
import { ShareMetaToChatButton } from "@/components/clients/ShareMetaToChatButton";

type KindFilter = "all" | MetaStructureChangeRow["change_kind"];

function TimelineEntityThreadCard({
  thread,
  syncDate,
  clientId,
  clientName,
  clients,
}: {
  thread: TimelineEntityThread;
  syncDate: string;
  clientId: string;
  clientName?: string;
  clients: Client[];
}) {
  const multi = thread.events.length > 1;

  return (
    <article className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
      <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)]/80 bg-[var(--bg-muted)]/25 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
          {ENTITY_LEVEL_LABEL[thread.entity_level]}
        </span>
        <span className="text-xs font-bold text-[var(--text-primary)] truncate flex-1 min-w-0">
          {thread.entity_name}
        </span>
        {multi && (
          <span className="text-[10px] font-semibold text-[var(--text-muted)]">
            {thread.events.length} movimientos
          </span>
        )}
      </div>

      <div
        className={`relative px-3.5 py-2.5 space-y-2 ${
          multi
            ? "before:content-[''] before:absolute before:left-[22px] before:top-3 before:bottom-3 before:w-[2px] before:bg-[var(--border-subtle)]"
            : ""
        }`}
      >
        {thread.events.map((item, idx) => {
          const kindMeta = CHANGE_KIND_META[item.change_kind];
          const details = formatChangeDetails(item);
          const timeStr = formatArtTime(getMetaChangeEventIso(item));
          const isLast = idx === thread.events.length - 1;

          return (
            <div key={item.id} className={`relative ${multi ? "pl-6" : ""}`}>
              {multi && (
                <span
                  className="absolute left-0 top-2.5 w-3 h-3 rounded-full border-2 border-[var(--bg-surface)]"
                  style={{ backgroundColor: TIMELINE_DOT_COLOR[item.change_kind] }}
                />
              )}
              <div
                className={`space-y-1 ${!isLast && multi ? "pb-1 border-b border-dashed border-[var(--border-subtle)]/70" : ""}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    {!multi && (
                      <span
                        className={`keep-light inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${kindMeta.badgeClass}`}
                      >
                        {kindMeta.label}
                      </span>
                    )}
                    {multi && (
                      <>
                        {timeStr && (
                          <span className="font-mono text-[10.5px] font-bold text-[var(--text-muted)]">
                            {timeStr}
                          </span>
                        )}
                        <span
                          className={`keep-light inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${kindMeta.badgeClass}`}
                        >
                          {kindMeta.label}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-[10.5px] text-[var(--text-muted)] shrink-0">
                    {item.actor_name && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-muted)] border border-[var(--border-subtle)] px-2 py-0.5 font-semibold text-[var(--text-secondary)]">
                        <User className="w-3 h-3" />
                        {item.actor_name}
                      </span>
                    )}
                    {!multi && timeStr && (
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Clock className="w-3 h-3" />
                        {timeStr}
                      </span>
                    )}
                    <MetaChangeAdsManagerButton clients={clients} clientId={clientId} row={item} />
                    <ShareMetaToChatButton
                      compact
                      clientId={clientId}
                      clientName={clientName}
                      title={`${kindMeta.label} · ${ENTITY_LEVEL_LABEL[item.entity_level]}: ${item.entity_name}`}
                      summary={[
                        formatExactDateHeader(syncDate),
                        timeStr ? `${timeStr} hs` : "",
                        item.actor_name ? `por ${item.actor_name}` : "",
                        details.length > 0 ? details.join(" · ") : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    />
                  </div>
                </div>

                {Array.isArray(item.field_diffs) && item.field_diffs.length > 0 ? (
                  <div className="space-y-1 text-[11px]">
                    {item.field_diffs.map((d, diffIdx) => {
                      const display = formatFieldDiffForDisplay(d, item);
                      return (
                        <div key={`${d.field}-${diffIdx}`}>
                          {d.before && d.after ? (
                            <div className="space-y-0.5 font-mono">
                              <div className="keep-light rounded px-2 py-0.5 bg-[#FEE2E2] text-[#991B1B]">
                                - {display.label}: {display.before}
                              </div>
                              <div className="keep-light rounded px-2 py-0.5 bg-[#DCFCE7] text-[#166534]">
                                + {display.label}: {display.after}
                              </div>
                            </div>
                          ) : (
                            <p className="text-[var(--text-secondary)]">{display.summary}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  details.length > 0 && (
                    <p className="text-[11px] text-[var(--text-secondary)]">{details.join(" · ")}</p>
                  )
                )}
              </div>
            </div>
          );
        })}
      </div>
    </article>
  );
}

const TIMELINE_DOT_COLOR: Record<MetaStructureChangeRow["change_kind"], string> = {
  added: "#22C55E",
  changed: "#3B82F6",
  deactivated: "#EF4444",
};

interface ClientMetaStructureChangesPanelProps {
  clientId: string;
  clientName?: string;
}

export function ClientMetaStructureChangesPanel({
  clientId,
  clientName,
}: ClientMetaStructureChangesPanelProps) {
  const { clients } = useAppStore();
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
          .select(META_STRUCTURE_CHANGE_SELECT)
          .eq("client_id", clientId)
          .eq("source", "meta")
          .gte("sync_date", sinceStr)
          .order("sync_date", { ascending: false })
          .order("occurred_at", { ascending: false })
          .limit(120);

        if (error) {
          console.error("[ClientMetaStructureChangesPanel]", error);
          setRows([]);
          return;
        }

        const nextRows = sortMetaChangesByEventTimeDesc((data ?? []) as MetaStructureChangeRow[]);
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
    return [...map.entries()].map(([syncDate, items]) => [
      syncDate,
      [...items].sort(compareMetaChangesByEventTimeDesc),
    ] as const);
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
            Timeline de cambios en Meta Ads
          </h3>
          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
            {windowDays === 7
              ? "Movimientos reales de los últimos 7 días con fecha exacta y responsable."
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
          Cargando timeline de cambios...
        </div>
      ) : groupedByDate.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 px-4 py-5 text-center text-xs text-[var(--text-muted)]">
          Sin cambios estructurales registrados en los últimos {windowDays} días.
        </div>
      ) : (
        <div className="space-y-4 max-h-[460px] overflow-y-auto pr-1">
          {groupedByDate.map(([syncDate, items]) => {
            const isRecent = syncDate === todayStr || syncDate === yesterdayStr;
            const antiquity = formatAntiquityLabel(syncDate);

            return (
              <div
                key={syncDate}
                className={
                  isRecent
                    ? "rounded-2xl border border-[var(--accent-primary)]/35 bg-[var(--accent-primary)]/[0.04] p-3.5 space-y-3"
                    : "rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/20 p-3.5 space-y-3"
                }
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[11px] font-extrabold uppercase tracking-wider ${
                        isRecent
                          ? "text-[var(--accent-primary)]"
                          : "text-[var(--text-primary)]"
                      }`}
                    >
                      {formatExactDateHeader(syncDate)}
                    </span>
                    {antiquity && syncDate !== todayStr && (
                      <span className="rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
                        {antiquity}
                      </span>
                    )}
                  </div>
                  <span className="text-[10.5px] font-mono text-[var(--text-muted)]">
                    {items.length} {items.length === 1 ? "evento" : "eventos"}
                  </span>
                </div>

                <div className="space-y-3">
                  {groupRowsIntoEntityThreads(items).map((thread) => (
                    <TimelineEntityThreadCard
                      key={`${syncDate}:${thread.key}`}
                      thread={thread}
                      syncDate={syncDate}
                      clientId={clientId}
                      clientName={clientName}
                      clients={clients}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
