"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Globe,
  MapPin,
  Megaphone,
  Phone,
  Plus,
  TrendingUp,
  X,
} from "lucide-react";
import { useAppStore } from "@/lib/store";
import {
  AdsTrackingEntry,
  CLIENT_PALETTES,
  Client,
} from "@/lib/types";
import { MOTION_SPRINGS } from "@/lib/motion/presets";

type DossierTab = "contact" | "strategy" | "ads" | "changelog";

export function ClientDossierModal({
  client,
  onClose,
}: {
  client: Client | null;
  onClose: () => void;
}) {
  const { updateClientDossier, currentUser } = useAppStore();
  const [tab, setTab] = useState<DossierTab>("contact");

  // Formularios rápidos para agregar datos operativos sin salir de la ficha
  const [newPhoneLabel, setNewPhoneLabel] = useState("");
  const [newPhoneVal, setNewPhoneVal] = useState("");
  const [newLocation, setNewLocation] = useState("");

  const [adChannel, setAdChannel] =
    useState<AdsTrackingEntry["channel"]>("Meta Ads");
  const [adSpend, setAdSpend] = useState("");
  const [adNotes, setAdNotes] = useState("");

  const [webVersion, setWebVersion] = useState("");
  const [webSummary, setWebSummary] = useState("");

  if (!client) return null;
  const palette = CLIENT_PALETTES[client.palette];
  const dossier = client.dossier;

  const handleAddContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPhoneLabel.trim() || !newPhoneVal.trim()) return;
    updateClientDossier(client.id, {
      ...dossier,
      contacts: [
        ...dossier.contacts,
        {
          id: `ct_${Date.now()}`,
          label: newPhoneLabel.trim(),
          phone: newPhoneVal.trim(),
        },
      ],
    });
    setNewPhoneLabel("");
    setNewPhoneVal("");
  };

  const handleAddLocation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLocation.trim()) return;
    updateClientDossier(client.id, {
      ...dossier,
      locations: [...dossier.locations, newLocation.trim()],
    });
    setNewLocation("");
  };

  const handleAddAd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adNotes.trim()) return;
    updateClientDossier(client.id, {
      ...dossier,
      adsTracking: [
        {
          id: `ad_${Date.now()}`,
          channel: adChannel,
          period: "Dic 2026",
          spend: adSpend.trim() || "—",
          notes: adNotes.trim(),
        },
        ...dossier.adsTracking,
      ],
    });
    setAdSpend("");
    setAdNotes("");
  };

  const handleAddChangelog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!webSummary.trim()) return;
    const today = new Date().toLocaleDateString("es-AR");
    updateClientDossier(client.id, {
      ...dossier,
      webChangelog: [
        {
          id: `wc_${Date.now()}`,
          date: today,
          version: webVersion.trim() || "v1.x",
          summary: webSummary.trim(),
          author: currentUser?.name ?? "Ian",
        },
        ...dossier.webChangelog,
      ],
    });
    setWebVersion("");
    setWebSummary("");
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-3 md:p-6"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 8 }}
          transition={MOTION_SPRINGS.gentle}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-3xl max-h-[88vh] overflow-hidden rounded-[26px] bg-[#FAF8F3] border border-[#E6E2D8] shadow-[var(--shadow-float)] flex flex-col"
        >
          {/* Cabecera color cliente */}
          <div
            className="p-5 flex items-start justify-between gap-3"
            style={{ backgroundColor: palette.bg, color: palette.textOnPastel }}
          >
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                Dossier 360° · {client.industry}
              </span>
              <h2 className="font-editorial text-2xl font-bold leading-tight">
                {client.name}
              </h2>
              <p className="text-xs opacity-85 mt-1">{client.description}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/80 flex items-center justify-center text-[#141413] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Tabs */}
          <div className="px-5 pt-3 pb-2 border-b border-[#E6E2D8] flex gap-2 overflow-x-auto bg-white">
            {[
              { id: "contact", label: "Contactos & Protocolo", Icon: Phone },
              { id: "strategy", label: "Brief, Promos & Presupuesto", Icon: Megaphone },
              { id: "ads", label: "Meta / Google Ads & Mailing", Icon: TrendingUp },
              { id: "changelog", label: "Changelog Sitio Web", Icon: Globe },
            ].map(({ id, label, Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id as DossierTab)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                    active
                      ? "bg-[#141413] text-white"
                      : "bg-[#FAF8F3] text-[#5C5A55] hover:text-[#141413]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Contenido scrollable */}
          <div className="p-5 overflow-y-auto space-y-5 flex-1">
            {tab === "contact" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl bg-white border border-[#E6E2D8] p-4 space-y-3">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#5C5A55]">
                    Teléfonos y Contactos
                  </h3>
                  <div className="space-y-2">
                    {dossier.contacts.map((ct) => (
                      <div
                        key={ct.id}
                        className="rounded-xl bg-[#FAF8F3] p-2.5 text-xs"
                      >
                        <p className="font-bold text-[#141413]">{ct.label}</p>
                        <p className="text-[#5C5A55] tabular-nums">{ct.phone}</p>
                        {ct.email && (
                          <p className="text-[#5C5A55]">{ct.email}</p>
                        )}
                      </div>
                    ))}
                  </div>
                  <form onSubmit={handleAddContact} className="flex gap-1.5 pt-1">
                    <input
                      type="text"
                      placeholder="Rol/Local"
                      value={newPhoneLabel}
                      onChange={(e) => setNewPhoneLabel(e.target.value)}
                      className="w-1/3 rounded-xl border border-[#E6E2D8] px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Teléfono"
                      value={newPhoneVal}
                      onChange={(e) => setNewPhoneVal(e.target.value)}
                      className="flex-1 rounded-xl border border-[#E6E2D8] px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="submit"
                      className="w-8 h-8 rounded-full bg-[#141413] text-white flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </div>

                <div className="space-y-4">
                  <div className="rounded-2xl bg-white border border-[#E6E2D8] p-4 space-y-2.5">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#5C5A55] inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" /> Locales y Direcciones
                    </h3>
                    <ul className="space-y-1.5 text-xs text-[#141413]">
                      {dossier.locations.map((loc, i) => (
                        <li
                          key={i}
                          className="rounded-xl bg-[#FAF8F3] px-3 py-2 font-medium"
                        >
                          {loc}
                        </li>
                      ))}
                    </ul>
                    <form onSubmit={handleAddLocation} className="flex gap-1.5">
                      <input
                        type="text"
                        placeholder="Agregar dirección de local..."
                        value={newLocation}
                        onChange={(e) => setNewLocation(e.target.value)}
                        className="flex-1 rounded-xl border border-[#E6E2D8] px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="submit"
                        className="w-8 h-8 rounded-full bg-[#141413] text-white flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  </div>

                  <div className="rounded-2xl bg-white border border-[#E6E2D8] p-4 space-y-2">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#5C5A55]">
                      Protocolo de Respuestas
                    </h3>
                    <textarea
                      rows={3}
                      value={dossier.responseProtocol}
                      onChange={(e) =>
                        updateClientDossier(client.id, {
                          ...dossier,
                          responseProtocol: e.target.value,
                        })
                      }
                      className="w-full rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] p-2.5 text-xs text-[#141413] focus:outline-none focus:border-[#141413]"
                    />
                  </div>
                </div>
              </div>
            )}

            {tab === "strategy" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl bg-white border border-[#E6E2D8] p-4 space-y-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#5C5A55]">
                    Brief Creativo
                  </h3>
                  <textarea
                    rows={4}
                    value={dossier.brief}
                    onChange={(e) =>
                      updateClientDossier(client.id, {
                        ...dossier,
                        brief: e.target.value,
                      })
                    }
                    className="w-full rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] p-2.5 text-xs"
                  />
                </div>
                <div className="rounded-2xl bg-white border border-[#E6E2D8] p-4 space-y-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#5C5A55]">
                    Estrategia de Comunicación
                  </h3>
                  <textarea
                    rows={4}
                    value={dossier.communicationStrategy}
                    onChange={(e) =>
                      updateClientDossier(client.id, {
                        ...dossier,
                        communicationStrategy: e.target.value,
                      })
                    }
                    className="w-full rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] p-2.5 text-xs"
                  />
                </div>
                <div className="rounded-2xl bg-[#FCE694]/55 border border-[#EED06B] p-4 space-y-1.5">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#452E04]">
                    Promociones Vigentes
                  </h3>
                  <textarea
                    rows={2}
                    value={dossier.activePromos}
                    onChange={(e) =>
                      updateClientDossier(client.id, {
                        ...dossier,
                        activePromos: e.target.value,
                      })
                    }
                    className="w-full rounded-xl bg-white/80 border border-black/10 p-2 text-xs text-[#141413]"
                  />
                </div>
                <div className="rounded-2xl bg-[#C3D7F7]/55 border border-[#9FBCEB] p-4 space-y-1.5">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#102A54]">
                    Presupuesto de Marketing Asignado
                  </h3>
                  <textarea
                    rows={2}
                    value={dossier.marketingBudget}
                    onChange={(e) =>
                      updateClientDossier(client.id, {
                        ...dossier,
                        marketingBudget: e.target.value,
                      })
                    }
                    className="w-full rounded-xl bg-white/80 border border-black/10 p-2 text-xs text-[#141413]"
                  />
                </div>
              </div>
            )}

            {tab === "ads" && (
              <div className="space-y-4">
                <form
                  onSubmit={handleAddAd}
                  className="rounded-2xl bg-white border border-[#E6E2D8] p-4 grid grid-cols-1 md:grid-cols-4 gap-2.5 items-end"
                >
                  <div>
                    <label className="block text-[10px] font-bold text-[#5C5A55] mb-1">
                      Canal
                    </label>
                    <select
                      value={adChannel}
                      onChange={(e) =>
                        setAdChannel(e.target.value as AdsTrackingEntry["channel"])
                      }
                      className="w-full rounded-xl border border-[#E6E2D8] px-2.5 py-2 text-xs"
                    >
                      <option value="Meta Ads">Meta Ads</option>
                      <option value="Google Ads">Google Ads</option>
                      <option value="Mailing">Mailing</option>
                      <option value="YouTube">YouTube</option>
                      <option value="TikTok Ads">TikTok Ads</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-[#5C5A55] mb-1">
                      Inversión
                    </label>
                    <input
                      type="text"
                      placeholder="Ej. $150.000"
                      value={adSpend}
                      onChange={(e) => setAdSpend(e.target.value)}
                      className="w-full rounded-xl border border-[#E6E2D8] px-2.5 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-[#5C5A55] mb-1">
                      Notas / Resultados
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="CPL, ROAS, observaciones..."
                      value={adNotes}
                      onChange={(e) => setAdNotes(e.target.value)}
                      className="w-full rounded-xl border border-[#E6E2D8] px-2.5 py-2 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-full bg-[#141413] text-white py-2 px-4 text-xs font-bold cursor-pointer"
                  >
                    Anotar reporte
                  </button>
                </form>

                <div className="space-y-2.5">
                  {dossier.adsTracking.map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-2xl bg-white border border-[#E6E2D8] p-3.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-[#141413] text-white px-2.5 py-0.5 text-[10px] font-bold">
                            {entry.channel}
                          </span>
                          <span className="text-xs font-bold text-[#5C5A55]">
                            {entry.period}
                          </span>
                        </div>
                        <p className="text-xs text-[#141413] mt-1.5">
                          {entry.notes}
                        </p>
                      </div>
                      <span className="rounded-full bg-[#F2EFE9] px-3 py-1 text-xs font-extrabold text-[#141413] tabular-nums">
                        {entry.spend}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === "changelog" && (
              <div className="space-y-4">
                <form
                  onSubmit={handleAddChangelog}
                  className="rounded-2xl bg-white border border-[#E6E2D8] p-4 grid grid-cols-1 md:grid-cols-4 gap-2.5 items-end"
                >
                  <div>
                    <label className="block text-[10px] font-bold text-[#5C5A55] mb-1">
                      Versión
                    </label>
                    <input
                      type="text"
                      placeholder="Ej. v1.5.0"
                      value={webVersion}
                      onChange={(e) => setWebVersion(e.target.value)}
                      className="w-full rounded-xl border border-[#E6E2D8] px-2.5 py-2 text-xs"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[10px] font-bold text-[#5C5A55] mb-1">
                      Cambio / Deploy / Mantenimiento
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Ej. Actualización de pasarela de pago y SSL"
                      value={webSummary}
                      onChange={(e) => setWebSummary(e.target.value)}
                      className="w-full rounded-xl border border-[#E6E2D8] px-2.5 py-2 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-full bg-[#141413] text-white py-2 px-4 text-xs font-bold cursor-pointer"
                  >
                    Registrar cambio
                  </button>
                </form>

                <div className="space-y-2.5">
                  {dossier.webChangelog.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-2xl bg-white border border-[#E6E2D8] p-3.5 flex items-start justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-[#E5DEFF] text-[#4C1D95] px-2.5 py-0.5 text-[10px] font-extrabold font-mono">
                            {log.version}
                          </span>
                          <span className="text-[11px] font-semibold text-[#5C5A55]">
                            por {log.author}
                          </span>
                        </div>
                        <p className="text-xs text-[#141413] mt-1.5 font-medium">
                          {log.summary}
                        </p>
                      </div>
                      <span className="text-[11px] font-semibold text-[#9A968E] tabular-nums shrink-0">
                        {log.date}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
