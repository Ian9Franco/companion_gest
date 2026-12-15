"use client";

import React, { useState } from "react";
import { Pencil, Plus, Sparkles, Trash2, Users } from "lucide-react";
import { AUDIENCE_TYPES, AudienceType, ClientAudience } from "@/lib/types";

function makeAudienceId() {
  return `aud_${typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10)}`;
}

interface ClientAudiencesPanelProps {
  audiences: ClientAudience[];
  onChange: (next: ClientAudience[]) => void;
}

/**
 * Gestor estructurado de Públicos / Audiencias de Meta Ads:
 * tipo (Amplio, Intereses, Custom, Lookalike, Guardado), ubicaciones, edad, géneros,
 * intereses, exclusiones, ubicaciones de anuncio (placements) y Advantage+.
 */
export function ClientAudiencesPanel({
  audiences,
  onChange,
}: ClientAudiencesPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [type, setType] = useState<AudienceType>("intereses");
  const [locations, setLocations] = useState("Argentina");
  const [ageRange, setAgeRange] = useState("25–54");
  const [genders, setGenders] = useState("Todos");
  const [interests, setInterests] = useState("");
  const [exclusions, setExclusions] = useState("");
  const [placements, setPlacements] = useState("Advantage+ (Automáticas)");
  const [advantagePlus, setAdvantagePlus] = useState(true);
  const [notes, setNotes] = useState("");

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setType("intereses");
    setLocations("Argentina");
    setAgeRange("25–54");
    setGenders("Todos");
    setInterests("");
    setExclusions("");
    setPlacements("Advantage+ (Automáticas)");
    setAdvantagePlus(true);
    setNotes("");
  };

  const startEdit = (aud: ClientAudience) => {
    setEditingId(aud.id);
    setName(aud.name);
    setType(aud.type);
    setLocations(aud.locations);
    setAgeRange(aud.ageRange);
    setGenders(aud.genders);
    setInterests(aud.interests);
    setExclusions(aud.exclusions);
    setPlacements(aud.placements);
    setAdvantagePlus(aud.advantagePlus);
    setNotes(aud.notes ?? "");
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const payload = {
      name: name.trim(),
      type,
      locations: locations.trim(),
      ageRange: ageRange.trim(),
      genders: genders.trim(),
      interests: interests.trim(),
      exclusions: exclusions.trim(),
      placements: placements.trim(),
      advantagePlus,
      notes: notes.trim() || undefined,
    };
    if (editingId) {
      onChange(audiences.map((a) => (a.id === editingId ? { ...a, ...payload } : a)));
    } else {
      onChange([...audiences, { id: makeAudienceId(), ...payload }]);
    }
    resetForm();
  };

  return (
    <div className="rounded-[24px] ui-panel p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#5C5A55] flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-[#6366F1]" />
            Públicos y Segmentaciones ({audiences.length})
          </h2>
          <p className="text-[11px] text-[#9A968E] mt-0.5">
            Definí los públicos del cliente para vincularlos luego a cada conjunto de anuncios.
          </p>
        </div>
      </div>

      <form
        onSubmit={handleAdd}
        className="rounded-2xl bg-[#FAF8F3] border border-[#E6E2D8] p-3.5 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end"
      >
        <div className="md:col-span-4">
          <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
            Nombre del público
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ej. Compradores Lookalike 1% AR"
            className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs"
          />
        </div>
        <div className="md:col-span-2">
          <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
            Tipo
          </label>
          <select
            value={type}
            onChange={(e) => setType(e.target.value as AudienceType)}
            className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs font-semibold"
          >
            {AUDIENCE_TYPES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-2">
          <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
            Ubicaciones
          </label>
          <input
            type="text"
            value={locations}
            onChange={(e) => setLocations(e.target.value)}
            placeholder="CABA + GBA"
            className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs"
          />
        </div>
        <div className="md:col-span-2">
          <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
            Edad
          </label>
          <input
            type="text"
            value={ageRange}
            onChange={(e) => setAgeRange(e.target.value)}
            placeholder="25–54"
            className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs"
          />
        </div>
        <div className="md:col-span-2">
          <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
            Géneros
          </label>
          <input
            type="text"
            value={genders}
            onChange={(e) => setGenders(e.target.value)}
            placeholder="Todos / Mujeres"
            className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs"
          />
        </div>

        <div className="md:col-span-4">
          <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
            Intereses / Comportamientos
          </label>
          <input
            type="text"
            value={interests}
            onChange={(e) => setInterests(e.target.value)}
            placeholder="Ej. Decoración, E-commerce, Compradores activos"
            className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs"
          />
        </div>
        <div className="md:col-span-3">
          <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
            Exclusiones
          </label>
          <input
            type="text"
            value={exclusions}
            onChange={(e) => setExclusions(e.target.value)}
            placeholder="Ej. Compradores últimos 30d"
            className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs"
          />
        </div>
        <div className="md:col-span-3">
          <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
            Ubicaciones de anuncio
          </label>
          <input
            type="text"
            value={placements}
            onChange={(e) => setPlacements(e.target.value)}
            placeholder="Feed IG, Reels, Stories"
            className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs"
          />
        </div>
        <div className="md:col-span-2 flex items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#141413] cursor-pointer">
            <input
              type="checkbox"
              checked={advantagePlus}
              onChange={(e) => setAdvantagePlus(e.target.checked)}
              className="rounded accent-[#141413]"
            />
            <span>Advantage+</span>
          </label>
        </div>

        <div className="md:col-span-10">
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notas opcionales del público..."
            className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs"
          />
        </div>
        <div className="md:col-span-2 flex gap-1.5">
          <button
            type="submit"
            className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-[#141413] text-white py-2 text-xs font-bold cursor-pointer"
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

      {audiences.length === 0 ? (
        <p className="text-xs text-[#9A968E] text-center py-4">
          Todavía no hay públicos cargados. Creá el primero arriba.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {audiences.map((aud) => {
            const typeLabel =
              AUDIENCE_TYPES.find((t) => t.id === aud.type)?.label ?? aud.type;
            return (
              <div
                key={aud.id}
                className="rounded-2xl border border-[#E6E2D8] bg-white p-3.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-extrabold text-[#141413]">
                        {aud.name}
                      </span>
                      <span className="keep-light rounded-full bg-[#E5DEFF] text-[#4C1D95] px-2 py-0.5 text-[10px] font-bold">
                        {typeLabel}
                      </span>
                      {aud.advantagePlus && (
                        <span className="keep-light inline-flex items-center gap-0.5 rounded-full bg-[#DCFCE7] text-[#14532D] px-2 py-0.5 text-[10px] font-bold">
                          <Sparkles className="w-2.5 h-2.5" /> Advantage+
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#5C5A55] mt-0.5">
                      {[aud.locations, aud.ageRange, aud.genders].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEdit(aud)}
                      title="Editar público"
                      className="p-1 text-[#5C5A55] hover:text-[#141413] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (editingId === aud.id) resetForm();
                        onChange(audiences.filter((a) => a.id !== aud.id));
                      }}
                      title="Eliminar público"
                      className="p-1 text-[#9A968E] hover:text-[#EF4444] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1 text-[11px] text-[#5C5A55] border-t border-[#E6E2D8]/70 pt-2">
                  {aud.interests && (
                    <p>
                      <strong className="text-[#141413]">Intereses:</strong> {aud.interests}
                    </p>
                  )}
                  {aud.exclusions && (
                    <p>
                      <strong className="text-[#141413]">Exclusiones:</strong> {aud.exclusions}
                    </p>
                  )}
                  {aud.placements && (
                    <p>
                      <strong className="text-[#141413]">Ubicaciones:</strong> {aud.placements}
                    </p>
                  )}
                  {aud.notes && <p className="italic opacity-85">{aud.notes}</p>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
