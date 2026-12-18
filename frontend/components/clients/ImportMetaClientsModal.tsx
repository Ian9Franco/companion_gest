"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Link2,
  Loader2,
  Search,
  UserPlus,
  X,
} from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useMetaSyncOptional } from "@/components/meta/MetaSyncProvider";
import { normalizeActId } from "@/lib/meta/graph";
import { MOTION_SPRINGS } from "@/lib/motion/presets";

type MetaRemoteAccount = {
  id: string;
  name: string;
  currency?: string;
  account_status?: number;
};

type ExistingLink = {
  accountId: string;
  clientId: string;
  clientName: string;
};

type ImportMode = "create" | "link";

type RowState = {
  selected: boolean;
  mode: ImportMode;
  clientId: string;
  name: string;
  industryCategory: string;
};

type ImportResultRow = {
  accountId: string;
  accountName: string;
  mode: ImportMode;
  status: "created" | "linked" | "skipped" | "error";
  clientId?: string;
  clientName?: string;
  message?: string;
};

type ImportSummary = {
  createdClients: number;
  linkedAccounts: number;
  skipped: number;
  errors: number;
  results: ImportResultRow[];
};

type AccountsResponse = {
  configured?: boolean;
  accounts?: MetaRemoteAccount[];
  existingLinks?: ExistingLink[];
  message?: string;
  error?: string;
};

interface ImportMetaClientsModalProps {
  open: boolean;
  onClose: () => void;
}

const STATUS_STYLES: Record<ImportResultRow["status"], string> = {
  created: "text-emerald-700",
  linked: "text-sky-700",
  skipped: "text-amber-700",
  error: "text-rose-700",
};

const STATUS_LABELS: Record<ImportResultRow["status"], string> = {
  created: "Cliente creado",
  linked: "Cuenta vinculada",
  skipped: "Salteada",
  error: "Error",
};

export function ImportMetaClientsModal({ open, onClose }: ImportMetaClientsModalProps) {
  const { clients, industryCategories, selectedFlavorId, syncNow } = useAppStore();
  const metaSync = useMetaSyncOptional();
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<MetaRemoteAccount[]>([]);
  const [existingLinks, setExistingLinks] = useState<ExistingLink[]>([]);
  const [rows, setRows] = useState<Record<string, RowState>>({});
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<ImportSummary | null>(null);

  const activeClients = useMemo(
    () => clients.filter((client) => !client.archivedAt).sort((a, b) => a.name.localeCompare(b.name, "es")),
    [clients],
  );

  const categories = useMemo(() => {
    const set = new Set<string>([...industryCategories, "Otros"]);
    return [...set];
  }, [industryCategories]);

  const existingByAccount = useMemo(() => {
    const map = new Map<string, ExistingLink>();
    for (const link of existingLinks) map.set(normalizeActId(link.accountId), link);
    return map;
  }, [existingLinks]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/meta/ad-accounts");
      const json = (await res.json()) as AccountsResponse;
      if (!res.ok) throw new Error(json.error || "No se pudieron listar las cuentas Meta");

      const nextAccounts = json.accounts ?? [];
      const nextExisting = json.existingLinks ?? [];
      const existingMap = new Map(
        nextExisting.map((link) => [normalizeActId(link.accountId), link] as const),
      );

      setConfigured(json.configured !== false);
      setMessage(json.message ?? null);
      setAccounts(nextAccounts);
      setExistingLinks(nextExisting);
      setRows((prev) => {
        const next: Record<string, RowState> = {};
        for (const account of nextAccounts) {
          const id = normalizeActId(account.id);
          const previous = prev[id];
          next[id] = {
            selected: existingMap.has(id) ? false : previous?.selected ?? false,
            mode: previous?.mode ?? "create",
            clientId: previous?.clientId ?? "",
            name: previous?.name ?? account.name ?? id,
            industryCategory: previous?.industryCategory ?? "Otros",
          };
        }
        return next;
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al consultar Meta");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    void load();
  }, [open, selectedFlavorId, load]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const patchRow = (accountId: string, patch: Partial<RowState>) => {
    setRows((prev) => ({
      ...prev,
      [accountId]: {
        ...prev[accountId],
        ...patch,
      },
    }));
  };

  const filteredAccounts = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return accounts;
    return accounts.filter((account) => {
      const id = normalizeActId(account.id);
      return (
        id.toLowerCase().includes(needle) ||
        (account.name ?? "").toLowerCase().includes(needle)
      );
    });
  }, [accounts, query]);

  const selectableAccounts = useMemo(
    () => accounts.filter((account) => !existingByAccount.has(normalizeActId(account.id))),
    [accounts, existingByAccount],
  );

  const selectedCount = useMemo(
    () =>
      selectableAccounts.filter((account) => rows[normalizeActId(account.id)]?.selected).length,
    [selectableAccounts, rows],
  );

  const toggleAll = (selected: boolean) => {
    setRows((prev) => {
      const next = { ...prev };
      for (const account of selectableAccounts) {
        const id = normalizeActId(account.id);
        next[id] = {
          ...next[id],
          selected,
          clientId:
            selected && next[id]?.mode === "link" && !next[id]?.clientId
              ? activeClients[0]?.id ?? ""
              : next[id]?.clientId ?? "",
        };
      }
      return next;
    });
  };

  const submit = async () => {
    setError(null);
    const payload = selectableAccounts
      .filter((account) => rows[normalizeActId(account.id)]?.selected)
      .map((account) => {
        const id = normalizeActId(account.id);
        const row = rows[id];
        return {
          accountId: id,
          accountName: account.name || id,
          mode: row.mode,
          clientId: row.mode === "link" ? row.clientId : undefined,
          name: row.mode === "create" ? row.name.trim() || account.name || id : undefined,
          industryCategory: row.mode === "create" ? row.industryCategory : undefined,
        };
      });

    if (payload.length === 0) {
      setError("Seleccioná al menos una cuenta para importar.");
      return;
    }
    const missingClient = payload.find((item) => item.mode === "link" && !item.clientId);
    if (missingClient) {
      setError(`Elegí un cliente para ${missingClient.accountName}.`);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/meta/ad-accounts/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accounts: payload }),
      });
      const json = (await res.json()) as ImportSummary & { error?: string };
      if (!res.ok) throw new Error(json.error || "No se pudo importar");

      setResult(json);
      setExistingLinks((prev) => {
        const next = [...prev];
        for (const item of json.results) {
          if (item.status !== "created" && item.status !== "linked") continue;
          if (!item.clientId) continue;
          if (next.some((link) => normalizeActId(link.accountId) === normalizeActId(item.accountId))) {
            continue;
          }
          next.push({
            accountId: item.accountId,
            clientId: item.clientId,
            clientName: item.clientName || item.accountName,
          });
        }
        return next;
      });
      setRows((prev) => {
        const next = { ...prev };
        for (const item of json.results) {
          const id = normalizeActId(item.accountId);
          if (next[id]) next[id] = { ...next[id], selected: false };
        }
        return next;
      });

      syncNow();
      void metaSync?.refreshLinkedCount();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al importar");
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return createPortal(
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[95] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96 }}
          transition={MOTION_SPRINGS.gentle}
          onClick={(event) => event.stopPropagation()}
          className="keep-light w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-[24px] bg-white text-[#141413] border border-[#E6E2D8] shadow-[var(--shadow-float)]"
        >
          <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 bg-white/95 backdrop-blur-xs px-5 py-3.5 border-b border-[#E6E2D8]">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#5C5A55]">
                Meta Ads
              </p>
              <h2 className="font-editorial text-lg font-bold text-[#141413]">
                Importar desde Meta
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-2 text-[#5C5A55] hover:bg-[#F2EEE4] cursor-pointer"
              aria-label="Cerrar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-4 px-5 py-4">
            <p className="text-xs text-[#5C5A55]">
              Traé las cuentas publicitarias visibles para esta agencia. Podés crear un cliente
              nuevo por cuenta o vincularla a un cliente existente.
            </p>

            {!configured && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 text-amber-900 px-3.5 py-2.5 text-xs flex gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <p>
                  {message ||
                    "Faltan credenciales de Meta para esta agencia. Revisá los tokens del servidor."}
                </p>
              </div>
            )}

            {error && (
              <p className="text-xs font-semibold text-rose-600">{error}</p>
            )}

            {result && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-3 space-y-2">
                <p className="text-xs font-extrabold text-emerald-800">
                  Importación terminada: {result.createdClients} clientes creados ·{" "}
                  {result.linkedAccounts} cuentas vinculadas · {result.skipped} salteadas ·{" "}
                  {result.errors} errores
                </p>
                <ul className="space-y-1">
                  {result.results.map((item, index) => (
                    <li key={`${item.accountId}-${index}`} className="text-[11px]">
                      <span className={`font-bold ${STATUS_STYLES[item.status]}`}>
                        {STATUS_LABELS[item.status]}
                      </span>
                      <span className="text-[#5C5A55]">
                        {" "}
                        · {item.accountName} ({item.accountId})
                        {item.clientName ? ` → ${item.clientName}` : ""}
                        {item.message ? ` · ${item.message}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[200px] flex-1">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#9A968E]" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Buscar por nombre o act_..."
                  className="w-full rounded-xl border border-[#E6E2D8] bg-[#FAF8F3] pl-9 pr-3 py-2 text-xs font-semibold text-[#141413] focus:outline-none focus:border-[#141413]"
                />
              </div>
              <button
                type="button"
                onClick={() => toggleAll(true)}
                disabled={selectableAccounts.length === 0}
                className="rounded-full border border-[#E6E2D8] bg-white px-3 py-2 text-[11px] font-bold text-[#5C5A55] hover:border-[#141413] disabled:opacity-40 cursor-pointer"
              >
                Seleccionar todas
              </button>
              <button
                type="button"
                onClick={() => toggleAll(false)}
                disabled={selectedCount === 0}
                className="rounded-full border border-[#E6E2D8] bg-white px-3 py-2 text-[11px] font-bold text-[#5C5A55] hover:border-[#141413] disabled:opacity-40 cursor-pointer"
              >
                Limpiar
              </button>
            </div>

            {loading ? (
              <p className="flex items-center gap-2 text-xs text-[#9A968E]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Consultando cuentas de Meta…
              </p>
            ) : filteredAccounts.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-[#E6E2D8] px-4 py-6 text-center text-xs text-[#9A968E]">
                No hay cuentas para mostrar. Revisá los tokens de Meta o la búsqueda.
              </p>
            ) : (
              <div className="space-y-2">
                {filteredAccounts.map((account) => {
                  const id = normalizeActId(account.id);
                  const row = rows[id];
                  const existing = existingByAccount.get(id);
                  const disabled = Boolean(existing);
                  return (
                    <div
                      key={id}
                      className={`rounded-2xl border px-3.5 py-3 ${
                        disabled
                          ? "border-[#E6E2D8] bg-[#F7F4EC] opacity-80"
                          : row?.selected
                            ? "border-[#141413] bg-[#FAF8F3]"
                            : "border-[#E6E2D8] bg-white"
                      }`}
                    >
                      <div className="flex flex-wrap items-start gap-2">
                        <label className="flex min-w-0 flex-1 items-start gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(row?.selected)}
                            disabled={disabled}
                            onChange={(event) => patchRow(id, { selected: event.target.checked })}
                            className="mt-0.5 h-4 w-4 accent-[#141413]"
                          />
                          <span className="min-w-0">
                            <span className="block truncate text-xs font-bold text-[#141413]">
                              {account.name || id}
                            </span>
                            <span className="block text-[10px] font-mono text-[#5C5A55]">
                              {id}
                              {account.currency ? ` · ${account.currency}` : ""}
                              {account.account_status != null
                                ? ` · estado ${account.account_status}`
                                : ""}
                            </span>
                          </span>
                        </label>
                        {existing && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold text-amber-800">
                            <Link2 className="w-3 h-3" />
                            Ya vinculada a {existing.clientName}
                          </span>
                        )}
                      </div>

                      {!disabled && row?.selected && (
                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E6E2D8] pt-2.5">
                          <div className="inline-flex rounded-full border border-[#E6E2D8] bg-white p-0.5">
                            <button
                              type="button"
                              onClick={() => patchRow(id, { mode: "create" })}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold cursor-pointer ${
                                row.mode === "create"
                                  ? "bg-[#141413] text-white"
                                  : "text-[#5C5A55]"
                              }`}
                            >
                              <UserPlus className="w-3 h-3" /> Crear cliente
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                patchRow(id, {
                                  mode: "link",
                                  clientId: row.clientId || activeClients[0]?.id || "",
                                })
                              }
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold cursor-pointer ${
                                row.mode === "link"
                                  ? "bg-[#141413] text-white"
                                  : "text-[#5C5A55]"
                              }`}
                            >
                              <Link2 className="w-3 h-3" /> Vincular existente
                            </button>
                          </div>

                          {row.mode === "create" ? (
                            <>
                              <input
                                value={row.name}
                                onChange={(event) => patchRow(id, { name: event.target.value })}
                                placeholder="Nombre del cliente"
                                className="min-w-[180px] flex-1 rounded-xl border border-[#E6E2D8] bg-white px-2.5 py-1.5 text-[11px] font-semibold"
                              />
                              <select
                                value={row.industryCategory}
                                onChange={(event) =>
                                  patchRow(id, { industryCategory: event.target.value })
                                }
                                aria-label="Rubro del cliente"
                                className="rounded-xl border border-[#E6E2D8] bg-white px-2.5 py-1.5 text-[11px] font-semibold"
                              >
                                {categories.map((category) => (
                                  <option key={category} value={category}>
                                    {category}
                                  </option>
                                ))}
                              </select>
                            </>
                          ) : (
                            <select
                              value={row.clientId}
                              onChange={(event) => patchRow(id, { clientId: event.target.value })}
                              aria-label="Cliente existente"
                              className="min-w-[220px] flex-1 rounded-xl border border-[#E6E2D8] bg-white px-2.5 py-1.5 text-[11px] font-semibold"
                            >
                              <option value="">Elegir cliente…</option>
                              {activeClients.map((client) => (
                                <option key={client.id} value={client.id}>
                                  {client.name}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {activeClients.length === 0 && (
              <p className="text-[11px] text-[#9A968E]">
                Todavía no hay clientes activos: usá “Crear cliente” para dar de alta uno nuevo.
              </p>
            )}
          </div>

          <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 border-t border-[#E6E2D8] bg-white/95 px-5 py-3 backdrop-blur-xs">
            <p className="text-[11px] font-bold text-[#5C5A55]">
              {selectedCount} cuenta{selectedCount === 1 ? "" : "s"} seleccionada
              {selectedCount === 1 ? "" : "s"}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-[#E6E2D8] bg-white px-4 py-2 text-xs font-bold text-[#5C5A55] hover:border-[#141413] cursor-pointer"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={() => void submit()}
                disabled={submitting || selectedCount === 0 || loading}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#141413] px-4 py-2 text-xs font-bold text-white hover:bg-[#2A2A28] disabled:opacity-40 disabled:cursor-default cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : result ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                {submitting ? "Importando…" : "Importar seleccionadas"}
              </button>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>,
    document.body,
  );
}
