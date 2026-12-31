"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  GitCommitHorizontal,
  Loader2,
  Pin,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useAppStore } from "@/lib/store";
import { Client, ClientDossierHistoryEntry } from "@/lib/types";
import { getSupabaseClient } from "@/lib/supabase/client";
import { fetchClientDossierHistory } from "@/lib/supabase/roadmapSync";
import { computeLineDiff } from "./DossierTextEditor";
import {
  CHANGE_KIND_META,
  ENTITY_LEVEL_LABEL,
  formatArtTime,
  formatChangeDetails,
  formatExactDateHeader,
  formatFieldDiffForDisplay,
  type MetaStructureChangeRow,
} from "@/lib/meta/changeFormat";
import { getMetaChangeEventIso } from "@/lib/meta/structureChangeSort";
import {
  fetchClientMetaStructureHistory,
  type MetaStructureHistoryRange,
} from "@/lib/meta/metaStructureChangesQuery";
import {
  countMetaChangeKinds,
  filterMetaRowsByKind,
  mergeGitHistoryItems,
  type MetaChangeKindFilter,
} from "@/lib/meta/gitHistoryMerge";
import { META_SYNCED_EVENT, readMetaCache, writeMetaCache } from "@/lib/meta/metaCache";
import { isAgentAuthor } from "./ClientExportModal";
import { MetaChangeAdsManagerButton } from "@/components/meta/MetaChangeAdsContext";
import { ShareMetaToChatButton } from "@/components/clients/ShareMetaToChatButton";

interface GitDiffRow {
  kind: "hunk" | "context" | "added" | "removed";
  oldLine?: number;
  newLine?: number;
  text: string;
}

interface GitDiffSummary {
  rows: GitDiffRow[];
  additions: number;
  deletions: number;
}

/**
 * Construye un diff unificado estilo Git (hunks @@ -a,b +c,d @@ con contexto de 2 líneas
 * y numeración de línea vieja/nueva) a partir de dos snapshots de texto.
 */
function buildGitUnifiedDiff(beforeText: string, afterText: string): GitDiffSummary {
  const raw = computeLineDiff(beforeText || "", afterText || "");

  // Anotar números de línea reales antes y después
  let oldNum = 1;
  let newNum = 1;
  const numbered = raw.map((line) => {
    if (line.kind === "same") {
      const item = { kind: "context" as const, oldLine: oldNum, newLine: newNum, text: line.text };
      oldNum += 1;
      newNum += 1;
      return item;
    }
    if (line.kind === "removed") {
      const item = { kind: "removed" as const, oldLine: oldNum, newLine: undefined, text: line.text };
      oldNum += 1;
      return item;
    }
    const item = { kind: "added" as const, oldLine: undefined, newLine: newNum, text: line.text };
    newNum += 1;
    return item;
  });

  const additions = numbered.filter((r) => r.kind === "added").length;
  const deletions = numbered.filter((r) => r.kind === "removed").length;

  if (additions === 0 && deletions === 0) {
    return { rows: [], additions: 0, deletions: 0 };
  }

  // Marcar qué líneas se incluyen (cambios + 2 líneas de contexto alrededor)
  const CONTEXT = 2;
  const keep = new Array<boolean>(numbered.length).fill(false);
  for (let i = 0; i < numbered.length; i += 1) {
    if (numbered[i].kind !== "context") {
      const start = Math.max(0, i - CONTEXT);
      const end = Math.min(numbered.length - 1, i + CONTEXT);
      for (let k = start; k <= end; k += 1) keep[k] = true;
    }
  }

  // Agrupar bloques contiguos en hunks estilo `@@ -oldStart,oldCount +newStart,newCount @@`
  const rows: GitDiffRow[] = [];
  let idx = 0;
  while (idx < numbered.length) {
    if (!keep[idx]) {
      idx += 1;
      continue;
    }
    const hunkStart = idx;
    while (idx < numbered.length && keep[idx]) idx += 1;
    const slice = numbered.slice(hunkStart, idx);

    const firstOld = slice.find((s) => s.oldLine !== undefined)?.oldLine ?? 1;
    const firstNew = slice.find((s) => s.newLine !== undefined)?.newLine ?? 1;
    const oldCount = slice.filter((s) => s.oldLine !== undefined).length;
    const newCount = slice.filter((s) => s.newLine !== undefined).length;

    rows.push({
      kind: "hunk",
      text: `@@ -${firstOld},${oldCount} +${firstNew},${newCount} @@`,
    });
    for (const line of slice) {
      rows.push(line);
    }
  }

  return { rows: rows.slice(0, 80), additions, deletions };
}

function formatCompactDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function SegmentedFilter({
  ariaLabel,
  options,
  value,
  onChange,
}: {
  ariaLabel: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="inline-flex rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5"
    >
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          aria-pressed={value === opt.value}
          onClick={() => onChange(opt.value)}
          className={`rounded-full px-2 py-0.5 text-[10px] font-bold transition-colors cursor-pointer ${
            value === opt.value
              ? "bg-[var(--ui-accent)] text-[var(--ui-on-accent)]"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Commit de Meta Ads dentro del Historial Git: mismo lenguaje visual que
 * los diffs de la ficha (líneas `-` rojas / `+` verdes con las clases
 * dossier-git-diff-*, legibles en light y dark), con responsable, fecha
 * exacta ART, botón a Ads Manager y compartir al chat.
 */
function resolveCampaignObjectiveForChange(
  client: Client | undefined,
  row: MetaStructureChangeRow,
): string | undefined {
  const campaigns = client?.dossier?.activeCampaigns ?? [];
  const extId = row.external_id;
  const nameLower = row.entity_name.trim().toLowerCase();
  for (const camp of campaigns) {
    const obj = camp.objective?.trim();
    if (!obj) continue;
    if (
      row.entity_level === "campaign" &&
      ((extId && camp.externalId === extId) || camp.name.trim().toLowerCase() === nameLower)
    ) {
      return obj;
    }
    for (const set of camp.adSets ?? []) {
      if (
        row.entity_level === "adset" &&
        ((extId && set.externalId === extId) || set.name.trim().toLowerCase() === nameLower)
      ) {
        return obj;
      }
      if (row.entity_level === "ad") {
        for (const ad of set.ads ?? []) {
          if (
            (extId && ad.externalId === extId) ||
            ad.name.trim().toLowerCase() === nameLower
          ) {
            return obj;
          }
        }
      }
    }
  }
  return undefined;
}

function objectiveBadgeClass(objective: string): string {
  const o = objective.toLowerCase();
  if (o.includes("venta") || o.includes("sales") || o.includes("convers")) {
    return "meta-objective-badge meta-objective-badge--sales";
  }
  if (o.includes("traf") || o.includes("tráf") || o.includes("traffic")) {
    return "meta-objective-badge meta-objective-badge--traffic";
  }
  if (o.includes("interacc") || o.includes("engag") || o.includes("mensaj") || o.includes("messag")) {
    return "meta-objective-badge meta-objective-badge--engagement";
  }
  if (o.includes("lead") || o.includes("potencial") || o.includes("form")) {
    return "meta-objective-badge meta-objective-badge--leads";
  }
  return "meta-objective-badge meta-objective-badge--default";
}

function MetaGitHistoryCard({
  row,
  clientId,
  clientName,
  clients,
  isOpen,
  highlighted,
  onToggle,
}: {
  row: MetaStructureChangeRow;
  clientId: string;
  clientName?: string;
  clients: Client[];
  isOpen: boolean;
  highlighted?: boolean;
  onToggle: () => void;
}) {
  const kindMeta = CHANGE_KIND_META[row.change_kind];
  const details = formatChangeDetails(row);
  const timeStr = formatArtTime(getMetaChangeEventIso(row));
  const diffs = Array.isArray(row.field_diffs) ? row.field_diffs : [];
  const additions = diffs.filter((d) => d.after).length;
  const deletions = diffs.filter((d) => d.before).length;
  const campaignObjective = resolveCampaignObjectiveForChange(
    clients.find((c) => c.id === clientId),
    row,
  );

  return (
    <div
      id={`git-meta-${row.id}`}
      className={`rounded-xl border bg-[var(--bg-canvas)] overflow-hidden transition-shadow ${
        highlighted
          ? "border-amber-400/80 ring-2 ring-amber-400/60"
          : "border-[var(--border-subtle)]"
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="w-full px-3 py-2 text-left flex items-start justify-between gap-2 hover:bg-[var(--bg-surface)]/70 transition-colors cursor-pointer"
      >
        <div className="flex items-start gap-1.5 min-w-0">
          {isOpen ? (
            <ChevronDown className="w-3.5 h-3.5 mt-0.5 text-[var(--text-muted)] shrink-0" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 mt-0.5 text-[var(--text-muted)] shrink-0" />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`keep-light inline-flex items-center rounded border px-1.5 py-px text-[9px] font-bold ${kindMeta.badgeClass}`}
              >
                {kindMeta.label}
              </span>
              <span className="rounded px-1.5 py-px text-[9px] font-bold uppercase tracking-wide bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                {ENTITY_LEVEL_LABEL[row.entity_level]}
              </span>
              <span className="inline-flex items-center gap-1 rounded px-1.5 py-px text-[9px] font-bold uppercase tracking-wide bg-[var(--accent-primary)]/10 border border-[var(--accent-primary)]/25 text-[var(--accent-primary)]">
                Meta Ads
              </span>
              {campaignObjective && (
                <span
                  className={`inline-flex items-center rounded px-1.5 py-px text-[9px] font-bold ${objectiveBadgeClass(campaignObjective)}`}
                >
                  {campaignObjective}
                </span>
              )}
            </div>
            <span className="block text-[11px] font-bold text-[var(--text-primary)] truncate mt-1">
              {row.entity_name}
            </span>
            <span className="block font-mono text-[10px] text-[var(--text-muted)] mt-0.5">
              {formatExactDateHeader(row.sync_date)}
              {timeStr ? ` · ${timeStr} hs` : ""}
              {row.actor_name ? ` · por ${row.actor_name}` : ""}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 font-mono text-[10px] font-bold shrink-0">
          {additions > 0 && (
            <span className="text-emerald-600 dark:text-emerald-400">+{additions}</span>
          )}
          {deletions > 0 && (
            <span className="text-rose-600 dark:text-rose-400">-{deletions}</span>
          )}
        </div>
      </button>

      {isOpen && (
        <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          {diffs.length > 0 ? (
            <div className="font-mono text-[10.5px] leading-[1.45] overflow-x-auto">
              {diffs.map((d, diffIdx) => {
                const display = formatFieldDiffForDisplay(d, row);
                if (d.before && d.after) {
                  return (
                    <div key={`${d.field}-${diffIdx}`}>
                      <div className="dossier-git-diff-line--del flex items-stretch">
                        <span className="w-4 shrink-0 text-center py-0.5 select-none dossier-git-diff-sign--del">
                          -
                        </span>
                        <span className="flex-1 px-1.5 py-0.5 whitespace-pre-wrap break-words">
                          {display.label}: {display.before}
                        </span>
                      </div>
                      <div className="dossier-git-diff-line--add flex items-stretch">
                        <span className="w-4 shrink-0 text-center py-0.5 select-none dossier-git-diff-sign--add">
                          +
                        </span>
                        <span className="flex-1 px-1.5 py-0.5 whitespace-pre-wrap break-words">
                          {display.label}: {display.after}
                        </span>
                      </div>
                    </div>
                  );
                }
                return (
                  <div
                    key={`${d.field}-${diffIdx}`}
                    className="flex items-stretch text-[var(--text-secondary)]"
                  >
                    <span className="w-4 shrink-0 text-center py-0.5 select-none opacity-40">
                      •
                    </span>
                    <span className="flex-1 px-1.5 py-0.5 whitespace-pre-wrap break-words">
                      {display.summary}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : details.length > 0 ? (
            <p className="px-3 py-2 text-[11px] text-[var(--text-secondary)] leading-relaxed">
              {details.join(" · ")}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-1.5 px-3 py-2 border-t border-[var(--border-subtle)]/60">
            <button
              type="button"
              onClick={() => {
                window.dispatchEvent(
                  new CustomEvent("companion:meta-highlight-entity", {
                    detail: {
                      entityName: row.entity_name,
                      entityLevel: row.entity_level,
                      changeKind: row.change_kind,
                    },
                  }),
                );
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-[10px] font-bold text-[var(--text-primary)] hover:border-[var(--accent-primary)]/60 cursor-pointer"
            >
              Ver en campañas
            </button>
            <MetaChangeAdsManagerButton clients={clients} clientId={clientId} row={row} />
            <ShareMetaToChatButton
              compact
              clientId={clientId}
              clientName={clientName}
              title={`${kindMeta.label} · ${ENTITY_LEVEL_LABEL[row.entity_level]}: ${row.entity_name}`}
              summary={[
                formatExactDateHeader(row.sync_date),
                timeStr ? `${timeStr} hs` : "",
                row.actor_name ? `por ${row.actor_name}` : "",
                details.length > 0 ? details.join(" · ") : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            />
          </div>
        </div>
      )}
    </div>
  );
}

interface ClientDossierSidebarProps {
  clientId: string;
  activeTabId: string;
  activeTabLabel: string;
  /** Incrementar cuando se guarda texto para recargar el historial de diffs */
  historyVersion: number;
}

/**
 * Panel lateral derecho de la Ficha 360°:
 * - Notas rápidas fijables (por solapa o globales del cliente)
 * - Historial de cambios con diff unificado estilo Git (hunks, números de línea y +/-)
 */
export function ClientDossierSidebar({
  clientId,
  activeTabId,
  activeTabLabel,
  historyVersion,
}: ClientDossierSidebarProps) {
  const { clients, clientNotes, addDirectClientNote, toggleClientNotePinned, removeClientNote } =
    useAppStore();

  const [history, setHistory] = useState<ClientDossierHistoryEntry[]>([]);
  const [noteFilter, setNoteFilter] = useState<"tab" | "all">("tab");
  const [historyFilter, setHistoryFilter] = useState<"all" | "tab">("all");
  const [addingNote, setAddingNote] = useState(false);
  const [noteBody, setNoteBody] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [highlightedMetaChangeId, setHighlightedMetaChangeId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const id = params.get("metaChangeId");
    const initTimer = id ? window.setTimeout(() => setHighlightedMetaChangeId(id), 0) : null;

    const onHighlight = (e: Event) => {
      const detail = (e as CustomEvent<{ changeId?: string }>).detail;
      if (detail?.changeId) {
        setHighlightedMetaChangeId(detail.changeId);
      }
    };
    window.addEventListener("companion:meta-highlight-entity", onHighlight);
    return () => {
      if (initTimer !== null) window.clearTimeout(initTimer);
      window.removeEventListener("companion:meta-highlight-entity", onHighlight);
    };
  }, []);

  useEffect(() => {
    if (!highlightedMetaChangeId) return;
    const expandTimer = window.setTimeout(() => {
      setExpandedIds((prev) =>
        prev[`meta:${highlightedMetaChangeId}`]
          ? prev
          : { ...prev, [`meta:${highlightedMetaChangeId}`]: true },
      );
    }, 0);
    const timer = window.setTimeout(() => {
      document
        .getElementById(`git-meta-${highlightedMetaChangeId}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 360);
    return () => {
      window.clearTimeout(expandTimer);
      window.clearTimeout(timer);
    };
  }, [highlightedMetaChangeId]);

  // Historial Git unificado: en la solapa Marketing & Ads se suman los
  // cambios reales de Meta Ads (sin límite de 7 días; rango + paginado).
  const isMarketingTab = activeTabId === "marketing";
  const clientName = clients.find((c) => c.id === clientId)?.name;
  const [metaRows, setMetaRows] = useState<MetaStructureChangeRow[]>([]);
  const [metaHasLinks, setMetaHasLinks] = useState<boolean | null>(null);
  const [metaLoading, setMetaLoading] = useState(false);
  const [metaRange, setMetaRange] = useState<MetaStructureHistoryRange>("all");
  const [metaLimit, setMetaLimit] = useState(120);
  const [originFilter, setOriginFilter] = useState<"all" | "dossier" | "meta">("all");
  const [actorFilter, setActorFilter] = useState<"all" | "human" | "agent">("all");
  const [kindFilter, setKindFilter] = useState<MetaChangeKindFilter>("all");
  const [historyExpanded, setHistoryExpanded] = useState(false);
  const [historyYear, setHistoryYear] = useState<string>("all");
  const [historyMonth, setHistoryMonth] = useState<string>("all");

  const loadMetaHistory = useCallback(
    async (forceRefresh = false) => {
      if (!isMarketingTab) return;
      const cacheKey = `changes:${clientId}:${metaRange}:${metaLimit}`;
      if (!forceRefresh) {
        const cached = readMetaCache<{ hasLinks: boolean; rows: MetaStructureChangeRow[] }>(
          cacheKey,
        );
        if (cached) {
          setMetaHasLinks(cached.hasLinks);
          setMetaRows(cached.rows);
          return;
        }
      }
      setMetaLoading(true);
      try {
        const { hasLinks, rows } = await fetchClientMetaStructureHistory(clientId, {
          range: metaRange,
          limit: metaLimit,
        });
        setMetaHasLinks(hasLinks);
        setMetaRows(rows);
        writeMetaCache(cacheKey, { hasLinks, rows });
      } finally {
        setMetaLoading(false);
      }
    },
    [clientId, isMarketingTab, metaLimit, metaRange],
  );

  useEffect(() => {
    if (!isMarketingTab) return;
    const initTimer = window.setTimeout(() => void loadMetaHistory(), 0);
    const onSynced = (e: Event) => {
      const detail = (e as CustomEvent<{ clientId?: string }>).detail;
      if (!detail?.clientId || detail.clientId === clientId) {
        void loadMetaHistory(true);
      }
    };
    window.addEventListener(META_SYNCED_EVENT, onSynced);
    return () => {
      window.clearTimeout(initTimer);
      window.removeEventListener(META_SYNCED_EVENT, onSynced);
    };
  }, [clientId, isMarketingTab, loadMetaHistory]);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    let cancelled = false;
    void fetchClientDossierHistory(supabase, clientId).then((rows) => {
      if (!cancelled) {
        setHistory(rows);
        if (rows[0]) {
          setExpandedIds((prev) =>
            Object.keys(prev).length === 0 ? { [rows[0].id]: true } : prev
          );
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [clientId, historyVersion]);

  const notesForClient = useMemo(
    () =>
      clientNotes
        .filter((n) => n.clientId === clientId)
        .filter((n) =>
          noteFilter === "all"
            ? true
            : n.sectionKey === activeTabId ||
              n.sectionKey === activeTabLabel ||
              !n.sectionKey ||
              n.sectionKey === "general"
        )
        .sort((a, b) => Number(b.pinned) - Number(a.pinned)),
    [clientNotes, clientId, noteFilter, activeTabId, activeTabLabel]
  );

  const visibleHistory = useMemo(() => {
    if (historyFilter === "all") return history;
    const target = activeTabLabel.toLowerCase();
    const isSummaryTab =
      activeTabId === "summary" || target.includes("resumen") || target.includes("protocolo");
    return history.filter((h) => {
      const label = h.sectionLabel.toLowerCase();
      if (label.includes(target) || target.includes(label)) return true;
      if (isSummaryTab && label.startsWith("resumen ·")) return true;
      return false;
    });
  }, [history, historyFilter, activeTabLabel, activeTabId]);

  const metaKindCounts = useMemo(() => countMetaChangeKinds(metaRows), [metaRows]);

  const visibleMetaRows = useMemo(
    () => (isMarketingTab ? filterMetaRowsByKind(metaRows, kindFilter) : []),
    [isMarketingTab, metaRows, kindFilter],
  );

  const mergedHistory = useMemo(
    () => mergeGitHistoryItems(visibleHistory, visibleMetaRows),
    [visibleHistory, visibleMetaRows],
  );

  const historyYears = useMemo(() => {
    const years = new Set<string>();
    for (const item of mergedHistory) {
      const iso =
        item.origin === "dossier"
          ? item.entry.createdAt
          : item.row.sync_date;
      const y = iso ? new Date(iso).getFullYear() : NaN;
      if (Number.isFinite(y)) years.add(String(y));
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [mergedHistory]);

  const filteredItems = useMemo(() => {
    return mergedHistory.filter((item) => {
      if (originFilter === "dossier" && item.origin !== "dossier") return false;
      if (originFilter === "meta" && item.origin !== "meta") return false;
      if (actorFilter !== "all") {
        const isAgent =
          item.origin === "dossier"
            ? isAgentAuthor(item.entry.authorName, (item.entry as { viaAgent?: boolean }).viaAgent)
            : false;
        if (actorFilter === "agent" && !isAgent) return false;
        if (actorFilter === "human" && isAgent) return false;
      }
      if (historyExpanded && (historyYear !== "all" || historyMonth !== "all")) {
        const iso =
          item.origin === "dossier"
            ? item.entry.createdAt
            : item.row.sync_date;
        const d = iso ? new Date(iso) : null;
        if (!d || Number.isNaN(d.getTime())) return false;
        if (historyYear !== "all" && String(d.getFullYear()) !== historyYear) return false;
        if (historyMonth !== "all" && String(d.getMonth() + 1) !== historyMonth) return false;
      }
      return true;
    });
  }, [mergedHistory, originFilter, actorFilter, historyExpanded, historyYear, historyMonth]);

  const visibleItems = useMemo(
    () => (historyExpanded ? filteredItems : filteredItems.slice(0, 6)),
    [filteredItems, historyExpanded],
  );

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteBody.trim()) return;
    setSavingNote(true);
    const ok = await addDirectClientNote(clientId, noteBody.trim(), activeTabId, true);
    setSavingNote(false);
    if (ok) {
      setNoteBody("");
      setAddingNote(false);
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <aside className="flex flex-col gap-3 xl:h-full xl:min-h-0">
      {/* Bloque 1: Notas rápidas */}
      <section className="shrink-0 rounded-[22px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Pin className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-primary)] truncate">
              Notas
            </h2>
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[var(--bg-canvas)] text-[var(--text-muted)]">
              {notesForClient.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setNoteFilter((v) => (v === "tab" ? "all" : "tab"))}
              className="rounded-lg px-2 py-1 text-[10px] font-bold text-[var(--text-secondary)] hover:bg-[var(--bg-canvas)] cursor-pointer transition-colors"
              title="Alternar entre notas de esta solapa o todas"
            >
              {noteFilter === "tab" ? "Solapa" : "Todas"}
            </button>
            <button
              type="button"
              onClick={() => setAddingNote((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)] cursor-pointer transition-colors"
            >
              {addingNote ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
              <span>{addingNote ? "Cerrar" : "Agregar"}</span>
            </button>
          </div>
        </div>

        {addingNote && (
          <form onSubmit={handleAddNote} className="space-y-2">
            <textarea
              rows={2}
              autoFocus
              value={noteBody}
              onChange={(e) => setNoteBody(e.target.value)}
              placeholder={`Nota rápida para "${activeTabLabel}"...`}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)] resize-none"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingNote || !noteBody.trim()}
                className="rounded-lg bg-[var(--accent-primary)] text-white px-3 py-1.5 text-[11px] font-bold cursor-pointer disabled:opacity-40"
              >
                {savingNote ? "Guardando..." : "Fijar nota"}
              </button>
            </div>
          </form>
        )}

        {notesForClient.length === 0 ? (
          <p className="text-[11px] text-[var(--text-muted)] py-1">
            Sin notas fijadas para esta vista.
          </p>
        ) : (
          <div className="space-y-2 max-h-40 overflow-y-auto pr-0.5">
            {notesForClient.map((note) => (
              <div
                key={note.id}
                className={`group rounded-xl border px-3 py-2.5 space-y-1 transition-colors ${
                  note.pinned
                    ? "bg-amber-500/10 border-amber-500/30"
                    : "bg-[var(--bg-canvas)] border-[var(--border-subtle)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="font-bold text-[var(--text-secondary)] truncate">
                    {note.authorName}
                  </span>
                  <div className="flex items-center gap-1.5 opacity-70 group-hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={() => void toggleClientNotePinned(note.id, !note.pinned)}
                      className="font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      {note.pinned ? "Desfijar" : "Fijar"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeClientNote(note.id)}
                      aria-label="Eliminar nota"
                      className="text-rose-500 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <p className="text-xs text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed">
                  {note.body}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Bloque 2: Historial de cambios (Git Unified Diff) */}
      <section className="flex flex-col rounded-[22px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 space-y-3 xl:min-h-0 xl:flex-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <GitCommitHorizontal className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-primary)] truncate">
              Historial Git
            </h2>
            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full bg-[var(--bg-canvas)] text-[var(--text-muted)]">
              {visibleItems.length}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setHistoryFilter((v) => (v === "all" ? "tab" : "all"))}
            className="rounded-lg px-2 py-1 text-[10px] font-bold text-[var(--text-secondary)] hover:bg-[var(--bg-canvas)] cursor-pointer transition-colors"
          >
            {historyFilter === "all" ? "Todo" : "Esta solapa"}
          </button>
        </div>

        <details className="group rounded-xl border border-[var(--border-subtle)]/80 bg-[var(--bg-canvas)] px-2.5 py-2">
          <summary className="cursor-pointer text-[10px] font-bold text-[var(--text-secondary)] list-none [&::-webkit-details-marker]:hidden">
            ¿Cómo leer los colores?{" "}
            <span className="font-normal text-[var(--text-muted)] group-open:hidden">
              (sin saber Git)
            </span>
          </summary>
          <ul className="mt-2 space-y-1.5 text-[10px] leading-relaxed text-[var(--text-secondary)]">
            <li>
              <span className="font-bold text-rose-600 dark:text-rose-400">Rojo con −</span>: lo que{" "}
              <strong className="font-bold text-[var(--text-primary)]">había antes</strong> y se
              quitó o reemplazó.
            </li>
            <li>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">Verde con +</span>:
              lo que{" "}
              <strong className="font-bold text-[var(--text-primary)]">quedó nuevo</strong> después
              del cambio.
            </li>
            <li>
              <span className="font-bold text-sky-700 dark:text-sky-300">Azul con @@</span>: marca
              de formato (estilo Git) que indica{" "}
              <strong className="font-bold text-[var(--text-primary)]">dónde empieza este bloque</strong>
              ; no es contenido del cliente — podés ignorarla si solo querés ver antes/después.
            </li>
            <li>
              <span className="font-mono font-bold text-[var(--text-primary)]">+1 −1</span> en la
              esquina: resumen de cuántas líneas se agregaron (+) y se sacaron (−).
            </li>
          </ul>
        </details>

        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1" role="group" aria-label="Filtrar por autor">
            {(
              [
                ["all", "Todos"],
                ["human", "Humanos"],
                ["agent", "Agentes"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={actorFilter === id}
                onClick={() => setActorFilter(id)}
                className={`cursor-pointer rounded-full border px-2 py-0.5 text-[10px] font-bold transition-colors ${
                  actorFilter === id
                    ? "border-transparent bg-[var(--ui-accent)] text-[var(--ui-on-accent)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {filteredItems.length > 6 || historyExpanded ? (
            <button
              type="button"
              onClick={() => setHistoryExpanded((v) => !v)}
              className="cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
            >
              {historyExpanded
                ? "Ver solo últimos"
                : `Ver todo (${filteredItems.length})`}
            </button>
          ) : null}
        </div>

        {historyExpanded ? (
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-2">
            <select
              aria-label="Filtrar historial por año"
              value={historyYear}
              onChange={(e) => setHistoryYear(e.target.value)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[10.5px] font-bold text-[var(--text-primary)]"
            >
              <option value="all">Todos los años</option>
              {historyYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <select
              aria-label="Filtrar historial por mes"
              value={historyMonth}
              onChange={(e) => setHistoryMonth(e.target.value)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[10.5px] font-bold text-[var(--text-primary)]"
            >
              <option value="all">Todos los meses</option>
              {[
                "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
                "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
              ].map((label, idx) => (
                <option key={label} value={String(idx + 1)}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {isMarketingTab && metaHasLinks !== false && (
          <div className="flex flex-wrap items-center gap-1.5">
            <SegmentedFilter
              ariaLabel="Origen del historial"
              value={originFilter}
              onChange={(v) => setOriginFilter(v as "all" | "dossier" | "meta")}
              options={[
                { value: "all", label: "Todos" },
                { value: "dossier", label: "Ficha" },
                ...(metaHasLinks ? [{ value: "meta", label: "Meta Ads" }] : []),
              ]}
            />
            {metaHasLinks && (
              <SegmentedFilter
                ariaLabel="Rango de cambios de Meta Ads"
                value={String(metaRange)}
                onChange={(v) => {
                  setMetaRange(v === "all" ? "all" : (Number(v) as 30 | 7));
                  setMetaLimit(120);
                }}
                options={[
                  { value: "all", label: "Todo" },
                  { value: "30", label: "30 días" },
                  { value: "7", label: "7 días" },
                ]}
              />
            )}
          </div>
        )}

        {isMarketingTab && metaRows.length > 0 && originFilter !== "dossier" && (
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Tipo de cambio de Meta Ads"
          >
            {(
              [
                { key: "all", label: `Todos (${metaRows.length})` },
                { key: "added", label: `Nuevos (${metaKindCounts.added})` },
                { key: "changed", label: `Modificados (${metaKindCounts.changed})` },
                { key: "deactivated", label: `Desactivados (${metaKindCounts.deactivated})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                aria-pressed={kindFilter === opt.key}
                onClick={() => setKindFilter(opt.key)}
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold border transition-colors cursor-pointer ${
                  kindFilter === opt.key
                    ? "bg-[var(--ui-accent)] text-[var(--ui-on-accent)] border-transparent"
                    : "bg-[var(--bg-canvas)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--ui-accent-border)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {visibleItems.length === 0 ? (
          <p className="text-[11px] text-[var(--text-muted)] py-1 leading-relaxed">
            {originFilter === "meta"
              ? "Sin cambios de Meta Ads en este rango."
              : metaLoading
                ? "Cargando historial…"
                : "Los cambios de texto (brief, protocolo, solapas) y de webs/redes al guardar generan un commit con diff unificado (`+` / `-`) acá."}
          </p>
        ) : (
          <div className="space-y-2.5 max-h-[540px] xl:max-h-none xl:flex-1 xl:min-h-0 overflow-y-auto pr-0.5">
            {visibleItems.map((item) => {
              if (item.origin === "meta") {
                return (
                  <MetaGitHistoryCard
                    key={`meta:${item.id}`}
                    row={item.row}
                    clientId={clientId}
                    clientName={clientName}
                    clients={clients}
                    isOpen={Boolean(expandedIds[`meta:${item.id}`])}
                    highlighted={highlightedMetaChangeId === item.id}
                    onToggle={() => toggleExpand(`meta:${item.id}`)}
                  />
                );
              }
              const entry = item.entry;
              const diff = buildGitUnifiedDiff(entry.previousText, entry.newText);
              const isOpen = Boolean(expandedIds[entry.id]);

              return (
                <div
                  key={entry.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] overflow-hidden"
                >
                  {/* Cabecera estilo commit */}
                  <button
                    type="button"
                    onClick={() => toggleExpand(entry.id)}
                    className="w-full px-3 py-2 text-left flex items-start justify-between gap-2 hover:bg-[var(--bg-surface)]/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-start gap-1.5 min-w-0">
                      {isOpen ? (
                        <ChevronDown className="w-3.5 h-3.5 mt-0.5 text-[var(--text-muted)] shrink-0" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 mt-0.5 text-[var(--text-muted)] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-bold text-[var(--text-primary)] truncate">
                            {entry.authorName}
                          </span>
                          <span className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                            {entry.sectionLabel}
                          </span>
                        </div>
                        <span className="block font-mono text-[10px] text-[var(--text-muted)] mt-0.5">
                          {formatCompactDate(entry.createdAt)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 font-mono text-[10px] font-bold shrink-0">
                      {diff.additions > 0 && (
                        <span className="text-emerald-600 dark:text-emerald-400">
                          +{diff.additions}
                        </span>
                      )}
                      {diff.deletions > 0 && (
                        <span className="text-rose-600 dark:text-rose-400">
                          -{diff.deletions}
                        </span>
                      )}
                    </div>
                  </button>

                  {/* Bloque de código Unified Diff */}
                  {isOpen && diff.rows.length > 0 && (
                    <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] font-mono text-[10.5px] leading-[1.45] overflow-x-auto">
                      {diff.rows.map((row, i) => {
                        if (row.kind === "hunk") {
                          return (
                            <div
                              key={i}
                              className="dossier-git-diff-hunk px-2.5 py-1 border-y border-[var(--border-subtle)]/60 select-none text-[10px]"
                            >
                              {row.text}
                            </div>
                          );
                        }

                        const isAdd = row.kind === "added";
                        const isDel = row.kind === "removed";

                        return (
                          <div
                            key={i}
                            className={`flex items-stretch ${
                              isAdd
                                ? "dossier-git-diff-line--add"
                                : isDel
                                  ? "dossier-git-diff-line--del"
                                  : "text-[var(--text-secondary)] bg-[var(--bg-surface)]"
                            }`}
                          >
                            <span className="dossier-git-diff-gutter w-7 shrink-0 px-1 py-0.5 text-right select-none border-r border-[var(--border-subtle)]/50">
                              {row.oldLine ?? ""}
                            </span>
                            <span className="dossier-git-diff-gutter w-7 shrink-0 px-1 py-0.5 text-right select-none border-r border-[var(--border-subtle)]/50">
                              {row.newLine ?? ""}
                            </span>
                            <span
                              className={`w-4 shrink-0 text-center py-0.5 select-none ${
                                isAdd
                                  ? "dossier-git-diff-sign--add"
                                  : isDel
                                    ? "dossier-git-diff-sign--del"
                                    : "opacity-40"
                              }`}
                            >
                              {isAdd ? "+" : isDel ? "-" : " "}
                            </span>
                            <span className="flex-1 px-1.5 py-0.5 whitespace-pre-wrap break-words">
                              {row.text || " "}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {isMarketingTab && metaHasLinks && originFilter !== "dossier" && metaRows.length >= metaLimit && !metaLoading && (
          <button
            type="button"
            onClick={() => setMetaLimit((l) => l + 120)}
            className="w-full inline-flex items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
          >
            Cargar más cambios de Meta Ads
          </button>
        )}

        {isMarketingTab && metaLoading && (
          <p className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Cargando cambios de Meta Ads…
          </p>
        )}
      </section>
    </aside>
  );
}
