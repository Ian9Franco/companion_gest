"use client";

import React, { useState } from "react";
import {
  Briefcase,
  Check,
  Copy,
  ExternalLink,
  Globe,
  MapPin,
  MessageSquareText,
  Pencil,
  Phone,
  Plus,
  Trash2,
} from "lucide-react";
import { dossierHref, formatDossierMoney } from "@/lib/dossierNormalize";
import { Client, formatServiceFrequency } from "@/lib/types";
import { ClientCompetitorsPanel } from "./ClientCompetitorsPanel";
import { ClientDigitalLinksPanel } from "./ClientDigitalLinksPanel";
import { ClientInstagramOrganicPanel } from "./ClientInstagramOrganicPanel";
import { ClientServicesPanel } from "./ClientServicesPanel";
import { DossierTextEditor } from "./DossierTextEditor";

const makeId = (prefix: string) =>
  `${prefix}_${typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10)}`;

interface ClientDossierSummaryTabProps {
  client: Client;
  isEditing: boolean;
  authorName?: string;
  onUpdateClientWebsite: (websiteUrl: string) => void;
  onUpdateDossier: (next: Client["dossier"]) => void;
  onRecordDiff: (sectionLabel: string, prevText: string, nextText: string) => void;
}

/**
 * Solapa principal "Resumen & Protocolo":
 * - Modo lectura limpio: contactos copiables en 1 clic, webs/redes, servicios y protocolo legible.
 * - Modo edición: habilita agregar/editar/eliminar inline sin saturar la pantalla cuando solo se consulta.
 */
export function ClientDossierSummaryTab({
  client,
  isEditing,
  authorName,
  onUpdateClientWebsite,
  onUpdateDossier,
  onRecordDiff,
}: ClientDossierSummaryTabProps) {
  const dossier = client.dossier;
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [snapshotMap, setSnapshotMap] = useState<Record<string, string>>({});

  // Contactos inline
  const [newLabel, setNewLabel] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [editContactId, setEditContactId] = useState<string | null>(null);
  const [editContactLabel, setEditContactLabel] = useState("");
  const [editContactPhone, setEditContactPhone] = useState("");
  const [editContactEmail, setEditContactEmail] = useState("");

  // Locales inline
  const [newLocation, setNewLocation] = useState("");
  const [editLocIdx, setEditLocIdx] = useState<number | null>(null);
  const [editLocVal, setEditLocVal] = useState("");

  const copyText = (key: string, value: string) => {
    if (!value) return;
    void navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1600);
  };

  const handleAddContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim() || !newPhone.trim()) return;
    onUpdateDossier({
      ...dossier,
      contacts: [
        ...dossier.contacts,
        {
          id: makeId("ct"),
          label: newLabel.trim(),
          phone: newPhone.trim(),
          email: newEmail.trim() || undefined,
        },
      ],
    });
    setNewLabel("");
    setNewPhone("");
    setNewEmail("");
  };

  const handleSaveContact = (id: string) => {
    if (!editContactLabel.trim() || !editContactPhone.trim()) return;
    onUpdateDossier({
      ...dossier,
      contacts: dossier.contacts.map((c) =>
        c.id === id
          ? {
              ...c,
              label: editContactLabel.trim(),
              phone: editContactPhone.trim(),
              email: editContactEmail.trim() || undefined,
            }
          : c
      ),
    });
    setEditContactId(null);
  };

  const handleAddLocation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLocation.trim()) return;
    onUpdateDossier({
      ...dossier,
      locations: [...dossier.locations, newLocation.trim()],
    });
    setNewLocation("");
  };

  const handleSaveLocation = (idx: number) => {
    if (!editLocVal.trim()) return;
    onUpdateDossier({
      ...dossier,
      locations: dossier.locations.map((loc, i) => (i === idx ? editLocVal.trim() : loc)),
    });
    setEditLocIdx(null);
  };

  const websites = [
    ...(client.websiteUrl
      ? [{ id: "main", label: "Sitio principal", url: String(client.websiteUrl) }]
      : []),
    ...(dossier.websites ?? []),
  ].filter((w) => dossierHref(w.url));
  const socials = (dossier.socialLinks ?? []).filter((s) => dossierHref(s.url));
  const activeServices = (dossier.services ?? []).filter((s) => s.active !== false);

  return (
    <div className="space-y-5">
      {/* 1. Tarjeta de Contactos, Webs, Redes y Locales */}
      <section className="rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-5">
        {/* Webs & Redes */}
        {isEditing ? (
          <ClientDigitalLinksPanel
            client={client}
            dossier={dossier}
            onUpdateClientWebsite={onUpdateClientWebsite}
            onUpdateDossier={onUpdateDossier}
            onRecordDiff={onRecordDiff}
          />
        ) : (
          (websites.length > 0 || socials.length > 0) && (
            <div className="space-y-2.5">
              <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] inline-flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5" /> Webs & Redes
              </h3>
              <div className="flex flex-wrap gap-2">
                {websites.map((w) => {
                  const href = dossierHref(w.url);
                  if (!href) return null;
                  return (
                  <div
                    key={w.id}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-canvas)] border border-[var(--border-subtle)] pl-3 pr-2 py-1.5 text-xs"
                  >
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-[var(--text-primary)] hover:underline inline-flex items-center gap-1"
                    >
                      <span>{w.label || w.url}</span>
                      <ExternalLink className="w-3 h-3 opacity-60" />
                    </a>
                    <button
                      type="button"
                      onClick={() => copyText(`w:${w.id}`, w.url)}
                      title="Copiar URL"
                      className="p-1 rounded-full hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      {copiedKey === `w:${w.id}` ? (
                        <Check className="w-3 h-3 text-emerald-500" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                  );
                })}
                {socials.map((s) => {
                  const href = dossierHref(s.url);
                  if (!href) return null;
                  return (
                  <div
                    key={s.id}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-canvas)] border border-[var(--border-subtle)] pl-3 pr-2 py-1.5 text-xs"
                  >
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-[var(--text-primary)] hover:underline inline-flex items-center gap-1"
                    >
                      <span className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                        {s.platform}
                      </span>
                      <span>{s.label || s.url}</span>
                      <ExternalLink className="w-3 h-3 opacity-60" />
                    </a>
                    <button
                      type="button"
                      onClick={() => copyText(`s:${s.id}`, s.label || s.url)}
                      title="Copiar"
                      className="p-1 rounded-full hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      {copiedKey === `s:${s.id}` ? (
                        <Check className="w-3 h-3 text-emerald-500" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                  );
                })}
              </div>
            </div>
          )
        )}

        {/* Teléfonos / Contactos */}
        {(dossier.contacts.length > 0 || isEditing) && (
          <div className="space-y-2.5">
            <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] inline-flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5" /> Teléfonos & Contactos
            </h3>

            {dossier.contacts.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {dossier.contacts.map((ct) => {
                  if (isEditing && editContactId === ct.id) {
                    return (
                      <div
                        key={ct.id}
                        className="sm:col-span-2 rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--bg-canvas)] p-3 space-y-2"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={editContactLabel}
                            onChange={(e) => setEditContactLabel(e.target.value)}
                            placeholder="Rol / Local"
                            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                          />
                          <input
                            type="text"
                            value={editContactPhone}
                            onChange={(e) => setEditContactPhone(e.target.value)}
                            placeholder="Teléfono / WhatsApp"
                            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                          />
                          <input
                            type="email"
                            value={editContactEmail}
                            onChange={(e) => setEditContactEmail(e.target.value)}
                            placeholder="Email (opcional)"
                            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditContactId(null)}
                            className="rounded-lg px-2.5 py-1 text-xs font-bold text-[var(--text-secondary)] cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveContact(ct.id)}
                            className="rounded-lg bg-[var(--accent-primary)] text-white px-3 py-1 text-xs font-bold cursor-pointer"
                          >
                            Guardar
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={ct.id}
                      className="group rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3.5 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                          {ct.label}
                        </p>
                        <p className="text-xs font-mono text-[var(--text-secondary)] truncate">
                          {ct.phone}
                        </p>
                        {ct.email && (
                          <p className="text-[11px] text-[var(--text-muted)] truncate">
                            {ct.email}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => copyText(`ct:${ct.id}`, ct.phone)}
                          title="Copiar teléfono"
                          className="p-1.5 rounded-lg hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          {copiedKey === `ct:${ct.id}` ? (
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        {isEditing && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditContactId(ct.id);
                                setEditContactLabel(ct.label);
                                setEditContactPhone(ct.phone);
                                setEditContactEmail(ct.email ?? "");
                              }}
                              title="Editar contacto"
                              className="p-1.5 rounded-lg hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateDossier({
                                  ...dossier,
                                  contacts: dossier.contacts.filter((c) => c.id !== ct.id),
                                })
                              }
                              title="Eliminar contacto"
                              className="p-1.5 rounded-lg hover:bg-rose-500/10 text-rose-500 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {isEditing && (
              <form onSubmit={handleAddContact} className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
                <input
                  type="text"
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  placeholder="Rol / Local (ej. WhatsApp Ventas)"
                  className="sm:col-span-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
                <input
                  type="text"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="Teléfono / WhatsApp"
                  className="sm:col-span-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="Email (opcional)"
                  className="sm:col-span-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
                <button
                  type="submit"
                  className="sm:col-span-1 rounded-xl bg-[var(--accent-primary)] text-white py-2 text-xs font-bold inline-flex items-center justify-center cursor-pointer"
                  title="Sumar contacto"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </form>
            )}
          </div>
        )}

        {/* Locales / Direcciones */}
        {(dossier.locations.length > 0 || isEditing) && (
          <div className="space-y-2.5">
            <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" /> Locales & Direcciones
            </h3>
            {dossier.locations.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {dossier.locations.map((loc, idx) =>
                  isEditing && editLocIdx === idx ? (
                    <div key={idx} className="flex items-center gap-1.5 w-full sm:w-auto">
                      <input
                        type="text"
                        value={editLocVal}
                        onChange={(e) => setEditLocVal(e.target.value)}
                        className="flex-1 rounded-xl border border-[var(--accent-primary)]/50 bg-[var(--bg-canvas)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveLocation(idx)}
                        className="rounded-lg bg-[var(--accent-primary)] text-white px-2.5 py-1.5 text-xs font-bold cursor-pointer"
                      >
                        OK
                      </button>
                    </div>
                  ) : (
                    <div
                      key={idx}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
                    >
                      <span>{loc}</span>
                      <button
                        type="button"
                        onClick={() => copyText(`loc:${idx}`, loc)}
                        title="Copiar dirección"
                        className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        {copiedKey === `loc:${idx}` ? (
                          <Check className="w-3 h-3 text-emerald-500" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                      {isEditing && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditLocIdx(idx);
                              setEditLocVal(loc);
                            }}
                            className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateDossier({
                                ...dossier,
                                locations: dossier.locations.filter((_, i) => i !== idx),
                              })
                            }
                            className="p-0.5 text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </>
                      )}
                    </div>
                  )
                )}
              </div>
            )}
            {isEditing && (
              <form onSubmit={handleAddLocation} className="flex gap-2">
                <input
                  type="text"
                  value={newLocation}
                  onChange={(e) => setNewLocation(e.target.value)}
                  placeholder="Agregar dirección de local..."
                  className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-[var(--accent-primary)] text-white px-3.5 py-2 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Sumar
                </button>
              </form>
            )}
          </div>
        )}

        {!isEditing &&
          websites.length === 0 &&
          socials.length === 0 &&
          dossier.contacts.length === 0 &&
          dossier.locations.length === 0 && (
            <p className="text-xs text-[var(--text-muted)]">
              Todavía no cargaste webs, redes ni teléfonos. Tocá <strong>Editar</strong> arriba para completarlos.
            </p>
          )}
      </section>

      {!isEditing && (
        <div className="space-y-3">
          <ClientInstagramOrganicPanel client={client} onRecordDiff={onRecordDiff} />
          <ClientCompetitorsPanel clientId={client.id} onRecordDiff={onRecordDiff} />
        </div>
      )}

      {/* 2. Servicios contratados (alimentan PDF mensual y Comisiones) */}
      {(activeServices.length > 0 || isEditing) && (
        <section className="rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-3">
          {isEditing ? (
            <ClientServicesPanel
              services={dossier.services ?? []}
              onChange={(services) => onUpdateDossier({ ...dossier, services })}
            />
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] inline-flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5" /> Servicios contratados ({activeServices.length})
                </h3>
                {dossier.serviceFee && (
                  <span className="rounded-full bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-primary)]">
                    Abono: {dossier.serviceFee}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {activeServices.map((svc) => {
                  const rateLabel = formatDossierMoney(svc.monthlyRate);
                  return (
                  <div
                    key={svc.id}
                    className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3 py-2 space-y-0.5"
                  >
                    <p className="text-xs font-bold text-[var(--text-primary)]">
                      {svc.customLabel || svc.type}
                    </p>
                    <p className="text-[10px] text-[var(--text-secondary)]">
                      {formatServiceFrequency(svc)}
                      {rateLabel ? ` · ARS ${rateLabel}` : ""}
                    </p>
                  </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}

      {/* 3. Protocolo de respuestas */}
      <section className="rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] inline-flex items-center gap-1.5">
            <MessageSquareText className="w-3.5 h-3.5" /> Protocolo de respuestas
          </h3>
          {!isEditing && dossier.responseProtocol?.trim() && (
            <button
              type="button"
              onClick={() => copyText("protocol", dossier.responseProtocol)}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {copiedKey === "protocol" ? (
                <>
                  <Check className="w-3 h-3 text-emerald-500" /> Copiado
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" /> Copiar
                </>
              )}
            </button>
          )}
        </div>

        {isEditing ? (
          <DossierTextEditor
            label="Protocolo de respuestas"
            value={dossier.responseProtocol}
            originalValue={snapshotMap.protocol ?? dossier.responseProtocol}
            authorName={authorName}
            minRows={7}
            placeholder="Guía de respuestas frecuentes, horarios, derivaciones por WhatsApp, tono de marca..."
            onFocus={() =>
              setSnapshotMap((prev) =>
                prev.protocol !== undefined ? prev : { ...prev, protocol: dossier.responseProtocol }
              )
            }
            onChange={(next) => onUpdateDossier({ ...dossier, responseProtocol: next })}
            onBlur={() => {
              const prev = snapshotMap.protocol ?? dossier.responseProtocol;
              if (prev !== dossier.responseProtocol) {
                onRecordDiff("Protocolo de respuestas", prev, dossier.responseProtocol);
                setSnapshotMap((m) => ({ ...m, protocol: dossier.responseProtocol }));
              }
            }}
          />
        ) : dossier.responseProtocol?.trim() ? (
          <div className="rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-4 text-sm text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed">
            {dossier.responseProtocol}
          </div>
        ) : (
          <p className="text-xs text-[var(--text-muted)]">
            Sin protocolo cargado. Tocá <strong>Editar</strong> para escribir respuestas frecuentes y tono de marca.
          </p>
        )}
      </section>

      {/* 4. Brief, Promociones & Estrategia */}
      {(dossier.brief?.trim() || dossier.activePromos?.trim() || dossier.communicationStrategy?.trim() || isEditing) && (
        <section className="rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-4">
          <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
            Brief, Promociones & Estrategia
          </h3>

          {isEditing ? (
            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1.5">
                  Brief & Posicionamiento
                </label>
                <DossierTextEditor
                  label="Brief"
                  value={dossier.brief}
                  originalValue={snapshotMap.brief ?? dossier.brief}
                  authorName={authorName}
                  minRows={4}
                  placeholder="Historia de la marca, público objetivo, diferenciales..."
                  onFocus={() =>
                    setSnapshotMap((p) => (p.brief !== undefined ? p : { ...p, brief: dossier.brief }))
                  }
                  onChange={(next) => onUpdateDossier({ ...dossier, brief: next })}
                  onBlur={() => {
                    const prev = snapshotMap.brief ?? dossier.brief;
                    if (prev !== dossier.brief) {
                      onRecordDiff("Brief", prev, dossier.brief);
                      setSnapshotMap((m) => ({ ...m, brief: dossier.brief }));
                    }
                  }}
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1.5">
                  Promociones vigentes
                </label>
                <DossierTextEditor
                  label="Promociones"
                  value={dossier.activePromos}
                  originalValue={snapshotMap.promos ?? dossier.activePromos}
                  authorName={authorName}
                  minRows={3}
                  placeholder="Cuotas, descuentos, campañas del mes..."
                  onFocus={() =>
                    setSnapshotMap((p) =>
                      p.promos !== undefined ? p : { ...p, promos: dossier.activePromos }
                    )
                  }
                  onChange={(next) => onUpdateDossier({ ...dossier, activePromos: next })}
                  onBlur={() => {
                    const prev = snapshotMap.promos ?? dossier.activePromos;
                    if (prev !== dossier.activePromos) {
                      onRecordDiff("Promociones", prev, dossier.activePromos);
                      setSnapshotMap((m) => ({ ...m, promos: dossier.activePromos }));
                    }
                  }}
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1.5">
                  Estrategia general
                </label>
                <DossierTextEditor
                  label="Estrategia"
                  value={dossier.communicationStrategy}
                  originalValue={snapshotMap.strategy ?? dossier.communicationStrategy}
                  authorName={authorName}
                  minRows={3}
                  placeholder="Pilares de contenido, objetivos trimestrales..."
                  onFocus={() =>
                    setSnapshotMap((p) =>
                      p.strategy !== undefined
                        ? p
                        : { ...p, strategy: dossier.communicationStrategy }
                    )
                  }
                  onChange={(next) =>
                    onUpdateDossier({ ...dossier, communicationStrategy: next })
                  }
                  onBlur={() => {
                    const prev = snapshotMap.strategy ?? dossier.communicationStrategy;
                    if (prev !== dossier.communicationStrategy) {
                      onRecordDiff("Estrategia", prev, dossier.communicationStrategy);
                      setSnapshotMap((m) => ({ ...m, strategy: dossier.communicationStrategy }));
                    }
                  }}
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {dossier.brief?.trim() && (
                <div className="rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-4 space-y-1">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                    Brief
                  </p>
                  <p className="text-sm text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed">
                    {dossier.brief}
                  </p>
                </div>
              )}
              {dossier.activePromos?.trim() && (
                <div className="rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-4 space-y-1">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                    Promociones vigentes
                  </p>
                  <p className="text-sm text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed">
                    {dossier.activePromos}
                  </p>
                </div>
              )}
              {dossier.communicationStrategy?.trim() && (
                <div className="rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-4 space-y-1">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                    Estrategia
                  </p>
                  <p className="text-sm text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed">
                    {dossier.communicationStrategy}
                  </p>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
