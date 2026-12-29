"use client";

import React, { useMemo, useState } from "react";
import { Check, Search } from "lucide-react";

export type PickableMetaAccount = {
  id: string;
  name?: string;
  currency?: string;
  account_status?: number;
};

interface MetaDetectedAccountsPickerProps {
  accounts: PickableMetaAccount[];
  selectedIds: string[];
  onChange: (nextIds: string[]) => void;
  title?: string;
  compact?: boolean;
}

export function MetaDetectedAccountsPicker({
  accounts,
  selectedIds,
  onChange,
  title = "Cuentas detectadas",
  compact = false,
}: MetaDetectedAccountsPickerProps) {
  const [query, setQuery] = useState("");
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter(
      (acc) =>
        (acc.name ?? "").toLowerCase().includes(q) ||
        acc.id.toLowerCase().includes(q),
    );
  }, [accounts, query]);

  const omittedCount = Math.max(0, accounts.length - selectedIds.length);

  const toggleOne = (id: string) => {
    if (selectedSet.has(id)) {
      onChange(selectedIds.filter((item) => item !== id));
    } else {
      onChange([...selectedIds, id]);
    }
  };

  const selectAll = () => onChange(accounts.map((a) => a.id));
  const selectNone = () => onChange([]);

  return (
    <div
      className={`rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 ${
        compact ? "p-2.5" : "p-3"
      } space-y-2`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <p className="text-[11px] font-bold text-[var(--text-primary)]">
            {title} ({selectedIds.length}/{accounts.length})
          </p>
          {omittedCount > 0 && (
            <span className="rounded-full border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
              {omittedCount} omitida{omittedCount === 1 ? "" : "s"}
            </span>
          )}
        </div>

        {accounts.length > 0 && (
          <div className="flex items-center gap-1.5 text-[10.5px] font-bold">
            <button
              type="button"
              onClick={selectAll}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Todas
            </button>
            <button
              type="button"
              onClick={selectNone}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Ninguna
            </button>
          </div>
        )}
      </div>

      {accounts.length > 5 && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrar por nombre o act_..."
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-1.5 pl-7 pr-2.5 text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--ui-accent-ink)] focus:outline-none"
          />
        </div>
      )}

      {accounts.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">
          El token es válido pero no tiene cuentas publicitarias asignadas todavía.
        </p>
      ) : filtered.length === 0 ? (
        <p className="py-2 text-center text-[11px] text-[var(--text-muted)]">
          Sin coincidencias para &quot;{query}&quot;.
        </p>
      ) : (
        <ul
          className={`space-y-1 overflow-y-auto pr-1 text-xs ${
            compact ? "max-h-40" : "max-h-48"
          }`}
        >
          {filtered.map((acc) => {
            const checked = selectedSet.has(acc.id);
            return (
              <li key={acc.id}>
                <label
                  className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 cursor-pointer transition-colors ${
                    checked
                      ? "border-[var(--ui-accent-border)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]/45 text-[var(--text-muted)] opacity-65"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className={`flex size-4 shrink-0 items-center justify-center rounded-md border transition-colors ${
                        checked
                          ? "border-[var(--ui-accent)] bg-[var(--ui-accent)] text-[var(--ui-on-accent)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                      }`}
                    >
                      {checked && <Check className="size-2.5 stroke-[3]" />}
                    </span>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleOne(acc.id)}
                      className="sr-only"
                    />
                    <span
                      className={`truncate font-semibold ${
                        checked ? "" : "line-through"
                      }`}
                    >
                      {acc.name || acc.id}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-[10.5px] opacity-80">
                    {acc.id}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
