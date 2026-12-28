"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Coins, Plus, Trash2 } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { usePersistView } from "@/lib/viewCache";
import {
  ClientServiceItem,
  CommissionExtra,
  CommissionRates,
  formatServiceFrequency,
  normalizeCommissionRates,
} from "@/lib/types";
import { MOTION_EASING } from "@/lib/motion/presets";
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

const RATE_FIELDS: { key: keyof CommissionRates; label: string; group: "work" | "service" }[] = [
  { key: "pub", label: "Por Publicación (PUB)", group: "work" },
  { key: "dis", label: "Por Diseño", group: "work" },
  { key: "flyer", label: "Por Flyer", group: "work" },
  { key: "carrusel", label: "Por Carrusel", group: "work" },
  { key: "vid", label: "Por Video", group: "work" },
  { key: "mailing", label: "Por Mailing", group: "work" },
  { key: "webDev", label: "Por Desarrollo Web", group: "work" },
  { key: "otro", label: "Por Otro trabajo", group: "work" },
  { key: "webMaint", label: "Servicio: Mantenimiento Web (base)", group: "service" },
  { key: "marketing", label: "Servicio: Marketing / Ads (base)", group: "service" },
  { key: "serviceDefault", label: "Servicio: Otros servicios (base)", group: "service" },
];

function resolveServiceCommission(
  service: ClientServiceItem,
  rates: CommissionRates
): number {
  if (typeof service.monthlyRate === "number" && service.monthlyRate > 0) {
    return service.monthlyRate;
  }
  if (service.type === "Mantenimiento Web") return rates.webMaint ?? 0;
  if (
    service.type === "Marketing Digital" ||
    service.type === "YouTube + Google Ads" ||
    service.type === "Meta Ads (IG / FB)"
  ) {
    return rates.marketing ?? 0;
  }
  return rates.serviceDefault ?? 0;
}

/**
 * Módulo de Comisiones y Honorarios — exclusivo para el flavor Fanger.
 * Calcula automáticamente todos los tipos de trabajo del Planificador,
 * suma Servicios contratados por cliente (Mantenimiento Web, Marketing, Ads, etc.)
 * y trabajos Adicionales.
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
  const [rateDraft, setRateDraft] = useState<Record<keyof CommissionRates, string> | null>(null);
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

  const rates = useMemo(
    () => normalizeCommissionRates(targetMember?.commissionRates),
    [targetMember?.commissionRates]
  );
  const currentRatesForm: Record<keyof CommissionRates, string> = rateDraft ?? {
    pub: String(rates.pub),
    dis: String(rates.dis),
    vid: String(rates.vid),
    flyer: String(rates.flyer ?? 0),
    carrusel: String(rates.carrusel ?? 0),
    mailing: String(rates.mailing ?? 0),
    webDev: String(rates.webDev ?? 0),
    otro: String(rates.otro ?? 0),
    webMaint: String(rates.webMaint ?? 0),
    marketing: String(rates.marketing ?? 0),
    serviceDefault: String(rates.serviceDefault ?? 0),
  };

  const matrix = useMemo(() => {
    return activeClients.map((client) => {
      const rows = memberMonthTasks.filter((t) => t.clientId === client.id);
      const pub = rows.reduce(
        (s, t) => s + (t.pubCount ?? (t.platforms.length > 0 ? 1 : 0)),
        0
      );
      const dis = rows.reduce(
        (s, t) => s + (t.contentType === "Diseño" ? (t.disCount || 1) : 0),
        0
      );
      const flyer = rows.reduce(
        (s, t) => s + (t.contentType === "Flyer" ? (t.disCount || 1) : 0),
        0
      );
      const carrusel = rows.reduce(
        (s, t) => s + (t.contentType === "Carrusel" ? (t.disCount || 1) : 0),
        0
      );
      const vid = rows.reduce(
        (s, t) => s + (t.vidCount ?? (t.contentType === "Video" ? 1 : 0)),
        0
      );
      const mailing = rows.filter(
        (t) => t.contentType === "Emailing" || t.contentType === ("Mailing" as string)
      ).length;
      const webDev = rows.filter((t) => t.contentType === "Web").length;
      const otro = rows.filter((t) => t.contentType === "Otro").length;

      // Servicios contratados del cliente (solo cuentan si el integrante participa en ese cliente o es admin viendo su vista)
      const clientBelongsToMember =
        !targetMember ||
        client.memberIds.length === 0 ||
        client.memberIds.includes(targetMember.id);
      const activeServices = clientBelongsToMember
        ? (client.dossier.services ?? []).filter((s) => s.active)
        : [];
      const servicesAmount = activeServices.reduce(
        (sum, srv) => sum + resolveServiceCommission(srv, rates),
        0
      );

      // Si el usuario aún no cargó tarifa específica de Flyer/Carrusel, cae a `rates.dis` para no perder compatibilidad.
      const flyerRate = (rates.flyer ?? 0) > 0 ? (rates.flyer ?? 0) : rates.dis;
      const carruselRate = (rates.carrusel ?? 0) > 0 ? (rates.carrusel ?? 0) : rates.dis;

      const workSubtotal =
        pub * rates.pub +
        dis * rates.dis +
        flyer * flyerRate +
        carrusel * carruselRate +
        vid * rates.vid +
        mailing * (rates.mailing ?? 0) +
        webDev * (rates.webDev ?? 0) +
        otro * (rates.otro ?? 0);

      return {
        client,
        pub,
        dis,
        flyer,
        carrusel,
        vid,
        mailing,
        webDev,
        otro,
        activeServices,
        servicesAmount,
        workSubtotal,
        subtotal: workSubtotal + servicesAmount,
      };
    });
  }, [activeClients, memberMonthTasks, rates, targetMember]);

  const totals = useMemo(() => {
    const pub = matrix.reduce((s, r) => s + r.pub, 0);
    const dis = matrix.reduce((s, r) => s + r.dis, 0);
    const flyer = matrix.reduce((s, r) => s + r.flyer, 0);
    const carrusel = matrix.reduce((s, r) => s + r.carrusel, 0);
    const vid = matrix.reduce((s, r) => s + r.vid, 0);
    const mailing = matrix.reduce((s, r) => s + r.mailing, 0);
    const webDev = matrix.reduce((s, r) => s + r.webDev, 0);
    const otro = matrix.reduce((s, r) => s + r.otro, 0);
    const servicesCount = matrix.reduce((s, r) => s + r.activeServices.length, 0);
    const servicesSum = matrix.reduce((s, r) => s + r.servicesAmount, 0);
    const workCommissions = matrix.reduce((s, r) => s + r.workSubtotal, 0);
    const commissions = workCommissions + servicesSum;
    const extrasSum = memberExtras.reduce((s, e) => s + e.amount, 0);
    return {
      pub,
      dis,
      flyer,
      carrusel,
      vid,
      mailing,
      webDev,
      otro,
      servicesCount,
      servicesSum,
      workCommissions,
      commissions,
      extrasSum,
      grandTotal: commissions + extrasSum,
    };
  }, [matrix, memberExtras]);

  if (!activeFlavor.features.commissions) {
    return (
      <div className="rounded-[24px] ui-panel p-8 text-center space-y-2">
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
      flyer: Math.max(0, Number(currentRatesForm.flyer) || 0),
      carrusel: Math.max(0, Number(currentRatesForm.carrusel) || 0),
      mailing: Math.max(0, Number(currentRatesForm.mailing) || 0),
      webDev: Math.max(0, Number(currentRatesForm.webDev) || 0),
      otro: Math.max(0, Number(currentRatesForm.otro) || 0),
      webMaint: Math.max(0, Number(currentRatesForm.webMaint) || 0),
      marketing: Math.max(0, Number(currentRatesForm.marketing) || 0),
      serviceDefault: Math.max(0, Number(currentRatesForm.serviceDefault) || 0),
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
          ? "section-sticky-header lg:sticky lg:-top-4 lg:z-30 lg:-mx-1 px-1 lg:pt-4 pb-3 bg-[var(--bg-canvas)]/95 backdrop-blur-md border-b border-[var(--border-subtle)]/70"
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
              aria-label="Integrante"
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
          <select data-tour="fees"
            aria-label="Mes"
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
            aria-label="Año"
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
      <div role="group" aria-label="Vista de comisiones" className="grid grid-cols-3 rounded-xl bg-white border border-[#E6E2D8] p-1 sm:inline-grid">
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
              aria-pressed={active}
                className="ui-option min-h-9 min-w-0 rounded-lg px-2 text-xs font-bold cursor-pointer sm:px-4"
            >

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
            initial={{ opacity: 0.65, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0.65 }}
            transition={{ duration: 0.2, ease: MOTION_EASING.editorial }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-5"
          >
          <div className="lg:col-span-7 rounded-[24px] ui-panel p-5 space-y-4">
            <h2 className="font-editorial text-lg font-bold text-[#141413]">
              Resumen de Honorarios · {MONTHS[month]} {year}
            </h2>
            <div className="divide-y divide-[#E6E2D8] text-xs">
              {(
                [
                  { label: `Publicaciones (${totals.pub} × ${money(rates.pub)})`, amount: totals.pub * rates.pub },
                  { label: `Diseños (${totals.dis} × ${money(rates.dis)})`, amount: totals.dis * rates.dis },
                  {
                    label: `Flyers (${totals.flyer} × ${money((rates.flyer ?? 0) > 0 ? (rates.flyer ?? 0) : rates.dis)})`,
                    amount: totals.flyer * ((rates.flyer ?? 0) > 0 ? (rates.flyer ?? 0) : rates.dis),
                  },
                  {
                    label: `Carruseles (${totals.carrusel} × ${money((rates.carrusel ?? 0) > 0 ? (rates.carrusel ?? 0) : rates.dis)})`,
                    amount: totals.carrusel * ((rates.carrusel ?? 0) > 0 ? (rates.carrusel ?? 0) : rates.dis),
                  },
                  { label: `Videos (${totals.vid} × ${money(rates.vid)})`, amount: totals.vid * rates.vid },
                  { label: `Mailings (${totals.mailing} × ${money(rates.mailing ?? 0)})`, amount: totals.mailing * (rates.mailing ?? 0) },
                  { label: `Desarrollo Web (${totals.webDev} × ${money(rates.webDev ?? 0)})`, amount: totals.webDev * (rates.webDev ?? 0) },
                  { label: `Otros trabajos (${totals.otro} × ${money(rates.otro ?? 0)})`, amount: totals.otro * (rates.otro ?? 0) },
                ] as const
              ).map((line) => (
                <div key={line.label} className="py-2 flex items-center justify-between gap-2">
                  <span>{line.label}</span>
                  <span className="font-mono font-bold">{money(line.amount)}</span>
                </div>
              ))}
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span>
                  Servicios activos de clientes ({totals.servicesCount})
                </span>
                <span className="font-mono font-bold">{money(totals.servicesSum)}</span>
              </div>
              <div className="py-2.5 flex items-center justify-between font-bold text-[#141413]">
                <span>Total Comisiones + Servicios</span>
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
            className="lg:col-span-5 rounded-[24px] ui-panel p-5 space-y-3"
          >
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#5C5A55]">
              Valor unitario por trabajo y servicio (ARS)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[380px] overflow-y-auto px-1 py-1 -mx-1">
              {RATE_FIELDS.map(({ key, label }) => (
                <div key={key}>
                  <label className="block text-[10.5px] font-bold text-[#5C5A55] mb-1 truncate" title={label}>
                    {label}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={currentRatesForm[key]}
                    onChange={(e) =>
                      setRateDraft({ ...currentRatesForm, [key]: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#E6E2D8] px-2.5 py-1.5 text-xs font-mono focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>
              ))}
            </div>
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
          initial={{ opacity: 0.65, y: 3 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0.65 }}
          transition={{ duration: 0.2, ease: MOTION_EASING.editorial }}
          className="rounded-[24px] ui-panel overflow-x-auto" tabIndex={0} role="region" aria-label="Tabla de comisiones por cliente"
        >
          <table className="commission-matrix w-full min-w-[760px] border-separate border-spacing-0 text-xs text-left">
            <thead className="bg-[#FAF8F3] border-b border-[#E6E2D8] text-[10px] uppercase text-[#5C5A55]">
              <tr>
                <th scope="col" className="px-3 py-3 font-extrabold">Cliente</th>
                <th scope="col" className="px-2.5 py-3 font-extrabold text-right">PUB</th>
                <th scope="col" className="px-2.5 py-3 font-extrabold text-right">DIS/FLY/CAR</th>
                <th scope="col" className="px-2.5 py-3 font-extrabold text-right">VID</th>
                <th scope="col" className="px-2.5 py-3 font-extrabold text-right">MAIL</th>
                <th scope="col" className="px-2.5 py-3 font-extrabold text-right">WEB</th>
                <th scope="col" className="px-2.5 py-3 font-extrabold text-right">OTRO</th>
                <th scope="col" className="px-3 py-3 font-extrabold">Servicios</th>
                <th scope="col" className="px-3 py-3 font-extrabold text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E2D8]">
              {matrix.map((row) => (
                <tr key={row.client.id} className="hover:bg-[#FAF8F3]/60">
                  <th scope="row" className="max-w-40 px-3 py-2.5 font-bold text-[var(--text-primary)] break-words">
                    {row.client.name}
                  </th>
                  <td className="px-2.5 py-2.5 text-right font-mono tabular-nums">{row.pub}</td>
                  <td className="px-2.5 py-2.5 text-right font-mono tabular-nums">
                    {row.dis + row.flyer + row.carrusel}
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-mono tabular-nums">{row.vid}</td>
                  <td className="px-2.5 py-2.5 text-right font-mono tabular-nums">{row.mailing}</td>
                  <td className="px-2.5 py-2.5 text-right font-mono tabular-nums">{row.webDev}</td>
                  <td className="px-2.5 py-2.5 text-right font-mono tabular-nums">{row.otro}</td>
                  <td className="px-3 py-2.5">
                    {row.activeServices.length === 0 ? (
                      <span className="text-[11px] text-[#9A968E]">—</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {row.activeServices.map((srv) => (
                          <span
                            key={srv.id}
                            title={`${srv.type} · ${formatServiceFrequency(srv)}`}
                            className="keep-light rounded-md bg-[#DBEAFE] text-[#1E3A8A] px-1.5 py-0.5 text-[10px] font-bold"
                          >
                            {srv.type}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums">
                    {money(row.subtotal)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-[#FAF8F3] border-t border-[#E6E2D8] font-extrabold text-[#141413]">
              <tr>
                <th scope="row" className="px-3 py-3">Total</th>
                <td className="px-2.5 py-3 text-right font-mono">{totals.pub}</td>
                <td className="px-2.5 py-3 text-right font-mono">
                  {totals.dis + totals.flyer + totals.carrusel}
                </td>
                <td className="px-2.5 py-3 text-right font-mono">{totals.vid}</td>
                <td className="px-2.5 py-3 text-right font-mono">{totals.mailing}</td>
                <td className="px-2.5 py-3 text-right font-mono">{totals.webDev}</td>
                <td className="px-2.5 py-3 text-right font-mono">{totals.otro}</td>
                <td className="px-3 py-3 font-mono text-[11px]">
                  {totals.servicesCount} ({money(totals.servicesSum)})
                </td>
                <td className="px-3 py-3 text-right font-mono">{money(totals.commissions)}</td>
              </tr>
            </tfoot>
          </table>
        </motion.div>
      )}

      {tab === "extras" && (
        <motion.div
          key="commissions-extras"
          initial={{ opacity: 0.65, y: 3 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0.65 }}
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
