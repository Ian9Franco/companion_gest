"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Coins, Plus, Trash2 } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { usePersistView } from "@/lib/viewCache";
import { CommissionExtra } from "@/lib/types";
import { MOTION_EASING, MOTION_SPRINGS } from "@/lib/motion/presets";
import { RevealStack } from "@/components/motion/RevealStack";
import { getSupabaseClient } from "@/lib/supabase/client";
import {
  deleteCommissionExtraRemote,
  fetchCommissionExtras,
  insertCommissionExtra,
} from "@/lib/supabase/roadmapSync";

const MONTHS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

function money(value: number): string {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  }).format(value);
}

/**
 * Módulo de Comisiones y Honorarios — exclusivo para el flavor Fanger.
 * Calcula automáticamente PUB / DIS / VID desde el Planificador Mensual,
 * multiplica por tarifas unitarias y suma trabajos Adicionales.
 */
export function CommissionsView() {
  const {
    activeFlavor,
    clients,
    tasks,
    members,
    currentUser,
    updateOwnCommissionRates,
    selectedFlavorId,
  } = useAppStore();

  const [tab, setTab] = useState<"summary" | "matrix" | "extras">("summary");
  const [month, setMonth] = useState(11);
  const [year, setYear] = useState(2026);
  const [selectedMemberId, setSelectedMemberId] = useState<string>("");
  const [extras, setExtras] = useState<CommissionExtra[]>([]);
  const [extraTitle, setExtraTitle] = useState("");
  const [extraAmount, setExtraAmount] = useState("");
  const [extraClientId, setExtraClientId] = useState("");
  const [extraNotes, setExtraNotes] = useState("");
  const [rateDraft, setRateDraft] = useState<{ pub: string; dis: string; vid: string } | null>(null);
  const [rateNotice, setRateNotice] = useState("");
  const commissionsSnapshot = useMemo(
    () => ({ tab, month, year, memberId: selectedMemberId }),
    [tab, month, year, selectedMemberId]
  );
  usePersistView(selectedFlavorId, "commissions", commissionsSnapshot, (saved) => {
    const now = new Date();
    const cached = saved.commissions;
    if (cached?.tab === "summary" || cached?.tab === "matrix" || cached?.tab === "extras") {
      setTab(cached.tab);
    }
    setMonth(typeof cached?.month === "number" ? cached.month : now.getMonth());
    setYear(typeof cached?.year === "number" ? cached.year : now.getFullYear());
    if (typeof cached?.memberId === "string") setSelectedMemberId(cached.memberId);
  });

  const isAdmin = currentUser?.appRole === "admin";
  const targetMember =
    (isAdmin && selectedMemberId
      ? members.find((m) => m.id === selectedMemberId)
      : currentUser) ?? currentUser;

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase || !activeFlavor.features.commissions) return;
    let cancelled = false;
    void fetchCommissionExtras(supabase, year, month).then((rows) => {
      if (!cancelled) setExtras(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [year, month, activeFlavor.features.commissions]);

  const activeClients = useMemo(
    () => clients.filter((c) => !c.archivedAt),
    [clients]
  );

  const memberMonthTasks = useMemo(() => {
    if (!targetMember) return [];
    return tasks.filter(
      (t) =>
        t.planYear === year &&
        t.planMonth === month &&
        t.status !== "descartada" &&
        (t.assigneeIds.includes(targetMember.id) || t.createdBy === targetMember.id)
    );
  }, [tasks, targetMember, year, month]);

  const memberExtras = useMemo(
    () => extras.filter((e) => !targetMember || e.userId === targetMember.id),
    [extras, targetMember]
  );

  const rates = targetMember?.commissionRates ?? { pub: 0, dis: 0, vid: 0 };
  const currentRatesForm = rateDraft ?? {
    pub: String(rates.pub),
    dis: String(rates.dis),
    vid: String(rates.vid),
  };

  const matrix = useMemo(() => {
    return activeClients.map((client) => {
      const rows = memberMonthTasks.filter((t) => t.clientId === client.id);
      const pub = rows.reduce(
        (s, t) => s + (t.pubCount ?? (t.platforms.length > 0 ? 1 : 0)),
        0
      );
      const dis = rows.reduce(
        (s, t) =>
          s +
          (t.disCount ??
            (t.contentType === "Flyer" || t.contentType === "Diseño" || t.contentType === "Carrusel"
              ? 1
              : 0)),
        0
      );
      const vid = rows.reduce(
        (s, t) => s + (t.vidCount ?? (t.contentType === "Video" ? 1 : 0)),
        0
      );
      return {
        client,
        pub,
        dis,
        vid,
        subtotal: pub * rates.pub + dis * rates.dis + vid * rates.vid,
      };
    });
  }, [activeClients, memberMonthTasks, rates.pub, rates.dis, rates.vid]);

  const totals = useMemo(() => {
    const pub = matrix.reduce((s, r) => s + r.pub, 0);
    const dis = matrix.reduce((s, r) => s + r.dis, 0);
    const vid = matrix.reduce((s, r) => s + r.vid, 0);
    const commissions = pub * rates.pub + dis * rates.dis + vid * rates.vid;
    const extrasSum = memberExtras.reduce((s, e) => s + e.amount, 0);
    return { pub, dis, vid, commissions, extrasSum, grandTotal: commissions + extrasSum };
  }, [matrix, rates.pub, rates.dis, rates.vid, memberExtras]);

  if (!activeFlavor.features.commissions) {
    return (
      <div className="rounded-[24px] bg-white border border-[#E6E2D8] p-8 text-center space-y-2 shadow-[var(--shadow-card)]">
        <Coins className="w-8 h-8 mx-auto text-[#9A968E]" />
        <h1 className="font-editorial text-xl font-bold text-[#141413]">
          Comisiones exclusivo para flavor Fanger
        </h1>
        <p className="text-xs text-[#5C5A55] max-w-md mx-auto">
          Este módulo está desactivado en el espacio actual ({activeFlavor.agencyName}) para mantener la interfaz enfocada.
        </p>
      </div>
    );
  }

  const handleSaveRates = async (e: React.FormEvent) => {
    e.preventDefault();
    setRateNotice("");
    const err = await updateOwnCommissionRates({
      pub: Math.max(0, Number(currentRatesForm.pub) || 0),
      dis: Math.max(0, Number(currentRatesForm.dis) || 0),
      vid: Math.max(0, Number(currentRatesForm.vid) || 0),
    });
    setRateDraft(null);
    setRateNotice(err ? `Error: ${err}` : "Tarifas actualizadas.");
  };

  const handleAddExtra = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extraTitle.trim() || !targetMember) return;
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const created = await insertCommissionExtra(supabase, activeFlavor.id, {
      userId: targetMember.id,
      clientId: extraClientId || undefined,
      periodYear: year,
      periodMonth: month,
      title: extraTitle,
      amount: Number(extraAmount) || 0,
      notes: extraNotes,
    });
    if (created) {
      setExtras((prev) => [created, ...prev]);
      setExtraTitle("");
      setExtraAmount("");
      setExtraNotes("");
    }
  };

  const handleDeleteExtra = async (id: string) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const ok = await deleteCommissionExtraRemote(supabase, id);
    if (ok) setExtras((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <RevealStack
      className="space-y-5"
      itemClassName={(index) =>
        index === 0
          ? "section-sticky-header sticky -top-4 max-lg:top-0 z-30 -mx-1 max-lg:mx-0 px-1 pt-4 pb-3 bg-[var(--bg-canvas)]/95 backdrop-blur-md border-b border-[var(--border-subtle)]/70"
          : undefined
      }
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-editorial text-2xl md:text-3xl font-bold text-[#141413]">
            Comisiones & Honorarios
          </h1>
          <p className="text-xs text-[#5C5A55]">
            {MONTHS[month]} {year} · {targetMember?.name ?? "Equipo"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <select
              value={targetMember?.id ?? ""}
              onChange={(e) => setSelectedMemberId(e.target.value)}
              className="rounded-xl bg-white border border-[#E6E2D8] px-3 py-2 text-xs font-bold"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          )}
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="rounded-xl bg-white border border-[#E6E2D8] px-3 py-2 text-xs font-bold"
          >
            {MONTHS.map((m, idx) => (
              <option key={m} value={idx}>
                {m}
              </option>
            ))}
          </select>
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="rounded-xl bg-white border border-[#E6E2D8] px-3 py-2 text-xs font-bold font-mono"
          >
            {[2025, 2026, 2027].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="inline-flex rounded-xl bg-white border border-[#E6E2D8] p-1">
        {(
          [
            { id: "summary", label: "Resumen" },
            { id: "matrix", label: `Comisiones (${activeClients.length})` },
            { id: "extras", label: `Adicionales (${memberExtras.length})` },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`relative rounded-lg px-4 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                active
                  ? "text-white"
                  : "text-[#5C5A55] hover:text-[#141413]"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="commissions-active-tab"
                  transition={MOTION_SPRINGS.snappy}
                  className="absolute inset-0 rounded-lg bg-[#141413]"
                />
              )}
              <span className="relative z-10">{item.label}</span>
            </button>
          );
        })}
      </div>
      </div>

      <AnimatePresence mode="wait">
        {tab === "summary" && (
          <motion.div
            key="commissions-summary"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: MOTION_EASING.editorial }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-5"
          >
          <div className="lg:col-span-7 rounded-[24px] bg-white border border-[#E6E2D8] p-5 space-y-4 shadow-[var(--shadow-card)]">
            <h2 className="font-editorial text-lg font-bold text-[#141413]">
              Resumen de Honorarios · {MONTHS[month]} {year}
            </h2>
            <div className="divide-y divide-[#E6E2D8] text-xs">
              <div className="py-2.5 flex items-center justify-between">
                <span>
                  Publicaciones ({totals.pub} × {money(rates.pub)})
                </span>
                <span className="font-mono font-bold">{money(totals.pub * rates.pub)}</span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span>
                  Diseños ({totals.dis} × {money(rates.dis)})
                </span>
                <span className="font-mono font-bold">{money(totals.dis * rates.dis)}</span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span>
                  Videos ({totals.vid} × {money(rates.vid)})
                </span>
                <span className="font-mono font-bold">{money(totals.vid * rates.vid)}</span>
              </div>
              <div className="py-2.5 flex items-center justify-between font-bold text-[#141413]">
                <span>Total Comisiones</span>
                <span className="font-mono">{money(totals.commissions)}</span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span>Trabajos Adicionales ({memberExtras.length})</span>
                <span className="font-mono font-bold">{money(totals.extrasSum)}</span>
              </div>
              <div className="pt-3 flex items-center justify-between text-base font-extrabold text-[#141413]">
                <span>Total Honorarios</span>
                <span className="font-mono">{money(totals.grandTotal)}</span>
              </div>
            </div>
          </div>

          <form
            onSubmit={handleSaveRates}
            className="lg:col-span-5 rounded-[24px] bg-white border border-[#E6E2D8] p-5 space-y-3 shadow-[var(--shadow-card)]"
          >
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#5C5A55]">
              Valor unitario de comisión
            </h2>
            {(
              [
                { key: "pub", label: "Por Publicación (ARS)" },
                { key: "dis", label: "Por Diseño (ARS)" },
                { key: "vid", label: "Por Video (ARS)" },
              ] as const
            ).map(({ key, label }) => (
              <div key={key}>
                <label className="block text-[11px] font-bold text-[#5C5A55] mb-1">
                  {label}
                </label>
                <input
                  type="number"
                  min={0}
                  value={currentRatesForm[key]}
                  onChange={(e) =>
                    setRateDraft({ ...currentRatesForm, [key]: e.target.value })
                  }
                  className="w-full rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs font-mono"
                />
              </div>
            ))}
            <button
              type="submit"
              className="w-full rounded-xl bg-[#141413] text-white py-2 text-xs font-bold cursor-pointer"
            >
              Guardar tarifas
            </button>
            {rateNotice && (
              <p className="text-[11px] font-semibold text-[#14532D]">{rateNotice}</p>
            )}
          </form>
        </motion.div>
      )}

      {tab === "matrix" && (
        <motion.div
          key="commissions-matrix"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2, ease: MOTION_EASING.editorial }}
          className="rounded-[24px] bg-white border border-[#E6E2D8] overflow-x-auto shadow-[var(--shadow-card)]"
        >
          <table className="w-full text-xs text-left">
            <thead className="bg-[#FAF8F3] border-b border-[#E6E2D8] text-[10px] uppercase text-[#5C5A55]">
              <tr>
                <th className="px-4 py-3 font-extrabold">Cliente</th>
                <th className="px-4 py-3 font-extrabold text-right">PUB</th>
                <th className="px-4 py-3 font-extrabold text-right">DIS</th>
                <th className="px-4 py-3 font-extrabold text-right">VID</th>
                <th className="px-4 py-3 font-extrabold text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E2D8]">
              {matrix.map((row) => (
                <tr key={row.client.id} className="hover:bg-[#FAF8F3]/60">
                  <td className="px-4 py-2.5 font-bold text-[#141413]">{row.client.name}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{row.pub}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{row.dis}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{row.vid}</td>
                  <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums">
                    {money(row.subtotal)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-[#FAF8F3] border-t border-[#E6E2D8] font-extrabold text-[#141413]">
              <tr>
                <td className="px-4 py-3">Total</td>
                <td className="px-4 py-3 text-right font-mono">{totals.pub}</td>
                <td className="px-4 py-3 text-right font-mono">{totals.dis}</td>
                <td className="px-4 py-3 text-right font-mono">{totals.vid}</td>
                <td className="px-4 py-3 text-right font-mono">{money(totals.commissions)}</td>
              </tr>
            </tfoot>
          </table>
        </motion.div>
      )}

      {tab === "extras" && (
        <motion.div
          key="commissions-extras"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2, ease: MOTION_EASING.editorial }}
          className="space-y-4"
        >
          <form
            onSubmit={handleAddExtra}
            className="rounded-[24px] bg-white border border-[#E6E2D8] p-4 grid grid-cols-1 md:grid-cols-5 gap-3 items-end"
          >
            <input
              type="text"
              required
              value={extraTitle}
              onChange={(e) => setExtraTitle(e.target.value)}
              placeholder="Trabajo adicional..."
              className="rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs"
            />
            <select
              value={extraClientId}
              onChange={(e) => setExtraClientId(e.target.value)}
              className="rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs"
            >
              <option value="">Sin cliente</option>
              {activeClients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              required
              min={0}
              value={extraAmount}
              onChange={(e) => setExtraAmount(e.target.value)}
              placeholder="Monto ARS"
              className="rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs font-mono"
            />
            <input
              type="text"
              value={extraNotes}
              onChange={(e) => setExtraNotes(e.target.value)}
              placeholder="Detalle opcional"
              className="rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="rounded-xl bg-[#141413] text-white py-2 px-4 text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Agregar
            </button>
          </form>

          <div className="rounded-[24px] bg-white border border-[#E6E2D8] divide-y divide-[#E6E2D8]">
            {memberExtras.length === 0 ? (
              <p className="p-6 text-center text-xs text-[#9A968E]">
                No hay trabajos adicionales cargados para {MONTHS[month]} {year}.
              </p>
            ) : (
              memberExtras.map((item) => (
                <div
                  key={item.id}
                  className="p-4 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-[#141413]">{item.title}</p>
                    <p className="text-[11px] text-[#5C5A55]">
                      {clients.find((c) => c.id === item.clientId)?.name ?? "General"}
                      {item.notes ? ` · ${item.notes}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-extrabold text-[#141413]">
                      {money(item.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleDeleteExtra(item.id)}
                      className="text-[#9A968E] hover:text-[#EF4444] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </motion.div>
      )}
      </AnimatePresence>
    </RevealStack>
  );
}
