"use client";

import React, { useState } from "react";
import { Briefcase, PauseCircle, Pencil, PlayCircle, Plus, Trash2 } from "lucide-react";
import {
  CLIENT_SERVICE_FREQUENCIES,
  CLIENT_SERVICE_TYPES,
  ClientServiceFrequency,
  ClientServiceItem,
  ClientServiceType,
  formatServiceFrequency,
} from "@/lib/types";

interface ClientServicesPanelProps {
  services: ClientServiceItem[];
  onChange: (next: ClientServiceItem[]) => void;
  showCommissionAmount?: boolean;
}

function makeServiceId(): string {
  return `srv_${typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10)}`;
}

function money(value: number): string {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  }).format(value);
}

/**
 * Panel modular de servicios contratados por cliente:
 * permite asignar 1 o más servicios (Mantenimiento Web, Marketing, Redes, Mailing, YouTube + Google Ads, etc.),
 * personalizar la frecuencia de cada uno y definir comisión/honorario mensual por cliente.
 */
export function ClientServicesPanel({
  services,
  onChange,
  showCommissionAmount = true,
}: ClientServicesPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [type, setType] = useState<ClientServiceType>("Mantenimiento Web");
  const [customLabel, setCustomLabel] = useState("");
  const [frequency, setFrequency] = useState<ClientServiceFrequency>("mensual");
  const [customFrequency, setCustomFrequency] = useState("");
  const [monthlyRate, setMonthlyRate] = useState("");
  const [notes, setNotes] = useState("");

  const resetForm = () => {
    setEditingId(null);
    setType("Mantenimiento Web");
    setCustomLabel("");
    setFrequency("mensual");
    setCustomFrequency("");
    setMonthlyRate("");
    setNotes("");
  };

  const startEdit = (srv: ClientServiceItem) => {
    setEditingId(srv.id);
    setType(srv.type);
    setCustomLabel(srv.customLabel ?? "");
    setFrequency(srv.frequency);
    setCustomFrequency(srv.customFrequency ?? "");
    setMonthlyRate(srv.monthlyRate ? String(srv.monthlyRate) : "");
    setNotes(srv.notes ?? "");
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedRate = Number(monthlyRate);
    const payload = {
      type,
      customLabel: customLabel.trim() || undefined,
      frequency,
      customFrequency:
        frequency === "personalizada" ? customFrequency.trim() || undefined : undefined,
      monthlyRate: Number.isFinite(parsedRate) && parsedRate > 0 ? parsedRate : undefined,
      notes: notes.trim() || undefined,
    };
    if (editingId) {
      onChange(services.map((s) => (s.id === editingId ? { ...s, ...payload } : s)));
    } else {
      onChange([...services, { id: makeServiceId(), ...payload, active: true }]);
    }
    resetForm();
  };

  const handleToggleActive = (id: string) => {
    onChange(
      services.map((s) => (s.id === id ? { ...s, active: !s.active } : s))
    );
  };

  const handleUpdateField = (
    id: string,
    patch: Partial<ClientServiceItem>
  ) => {
    onChange(services.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const handleDelete = (id: string) => {
    onChange(services.filter((s) => s.id !== id));
  };

  const activeCount = services.filter((s) => s.active).length;

  return (
    <div className="space-y-4">
      <div className="rounded-[22px] ui-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-editorial text-lg font-bold text-[#141413] flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-[var(--ui-accent-ink)]" />
              Servicios contratados ({activeCount} activos)
            </h2>
            <p className="text-xs text-[#5C5A55]">
              Asigná uno o más servicios recurrentes con frecuencia y comisión personalizada; se incluyen en Comisiones y en el Informe PDF del cliente.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleAdd}
          className="rounded-2xl bg-[#FAF8F3] border border-[#E6E2D8] p-3.5 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end"
        >
          <div className="md:col-span-3">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#5C5A55] mb-1">
              Tipo de servicio
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as ClientServiceType)}
              className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs font-semibold"
            >
              {CLIENT_SERVICE_TYPES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#5C5A55] mb-1">
              Detalle / nombre (opcional)
            </label>
            <input
              type="text"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              placeholder="Ej. WordPress + Backups"
              className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#5C5A55] mb-1">
              Frecuencia
            </label>
            <select
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as ClientServiceFrequency)}
              className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs font-semibold"
            >
              {CLIENT_SERVICE_FREQUENCIES.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

          {frequency === "personalizada" && (
            <div className="md:col-span-2">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#5C5A55] mb-1">
                Frecuencia libre
              </label>
              <input
                type="text"
                required
                value={customFrequency}
                onChange={(e) => setCustomFrequency(e.target.value)}
                placeholder="Ej. 2 veces/sem"
                className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs"
              />
            </div>
          )}

          {showCommissionAmount && (
            <div className="md:col-span-2">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#5C5A55] mb-1">
                Comisión / Fee (ARS)
              </label>
              <input
                type="number"
                min={0}
                value={monthlyRate}
                onChange={(e) => setMonthlyRate(e.target.value)}
                placeholder="Opcional"
                className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs font-mono"
              />
            </div>
          )}

          <div className={frequency === "personalizada" ? "md:col-span-10" : "md:col-span-10"}>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#5C5A55] mb-1">
              Notas para informe / alcance (opcional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Incluye 8 publicaciones, monitoreo de campañas y reporte mensual..."
              className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs"
            />
          </div>

          <div className="md:col-span-2 flex gap-1.5">
            <button
              type="submit"
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#141413] text-white px-3 py-2 text-xs font-bold cursor-pointer hover:opacity-90 transition-opacity"
            >
              <Plus className="w-3.5 h-3.5" /> {editingId ? "Guardar" : "Agregar"}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-xl border border-[#E6E2D8] bg-white px-2.5 py-2 text-xs font-bold text-[#5C5A55] cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>
        </form>

        {services.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-[#E6E2D8] p-6 text-center text-xs text-[#9A968E]">
            Este cliente todavía no tiene servicios asignados. Agregá uno arriba (Mantenimiento Web, Marketing, Redes, Mailing, YouTube + Google Ads, etc.).
          </p>
        ) : (
          <div className="space-y-2.5">
            {services.map((srv) => (
              <div
                key={srv.id}
                className={`rounded-2xl border p-3.5 flex flex-wrap items-center justify-between gap-3 transition-opacity ${
                  srv.active
                    ? "bg-white border-[#E6E2D8]"
                    : "bg-[#FAF8F3] border-[#E6E2D8]/70 opacity-65"
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="keep-light rounded-full bg-[#DBEAFE] text-[#1E3A8A] px-2.5 py-0.5 text-[10px] font-bold">
                      {srv.type}
                    </span>
                    <span className="keep-light rounded-full bg-[#FEF3C7] text-[#92400E] px-2.5 py-0.5 text-[10px] font-bold">
                      {formatServiceFrequency(srv)}
                    </span>
                    {!srv.active && (
                      <span className="rounded-full bg-[#F2EFE9] text-[#5C5A55] px-2 py-0.5 text-[10px] font-bold">
                        Pausado
                      </span>
                    )}
                  </div>
                  {srv.customLabel && (
                    <p className="text-xs font-bold text-[#141413]">{srv.customLabel}</p>
                  )}
                  {srv.notes && (
                    <p className="text-[11px] text-[#5C5A55]">{srv.notes}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    aria-label={`Frecuencia de ${srv.type}`}
                    value={srv.frequency}
                    onChange={(e) =>
                      handleUpdateField(srv.id, {
                        frequency: e.target.value as ClientServiceFrequency,
                      })
                    }
                    className="rounded-lg border border-[#E6E2D8] bg-[#FAF8F3] px-2 py-1 text-[11px] font-semibold"
                  >
                    {CLIENT_SERVICE_FREQUENCIES.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>

                  {showCommissionAmount && (
                    <input
                      type="number"
                      min={0}
                      aria-label={`Comisión ARS de ${srv.type}`}
                      value={srv.monthlyRate ?? ""}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        handleUpdateField(srv.id, {
                          monthlyRate: Number.isFinite(n) && n > 0 ? n : undefined,
                        });
                      }}
                      placeholder="ARS"
                      className="w-24 rounded-lg border border-[#E6E2D8] bg-[#FAF8F3] px-2 py-1 text-[11px] font-mono"
                    />
                  )}

                  {showCommissionAmount && srv.monthlyRate ? (
                    <span className="text-xs font-mono font-bold text-[#141413]">
                      {money(srv.monthlyRate)}
                    </span>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => handleToggleActive(srv.id)}
                    title={srv.active ? "Pausar servicio" : "Reactivar servicio"}
                    className="rounded-lg border border-[#E6E2D8] bg-white hover:border-[#141413] p-1.5 text-[#5C5A55] hover:text-[#141413] cursor-pointer transition-colors"
                  >
                    {srv.active ? (
                      <PauseCircle className="w-3.5 h-3.5" />
                    ) : (
                      <PlayCircle className="w-3.5 h-3.5 text-[#22C55E]" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => startEdit(srv)}
                    title="Editar servicio"
                    className="rounded-lg border border-[#E6E2D8] bg-white hover:border-[#141413] p-1.5 text-[#5C5A55] hover:text-[#141413] cursor-pointer transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (editingId === srv.id) resetForm();
                      handleDelete(srv.id);
                    }}
                    title="Eliminar servicio"
                    className="rounded-lg border border-[#E6E2D8] bg-white hover:border-[#EF4444] p-1.5 text-[#9A968E] hover:text-[#EF4444] cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
