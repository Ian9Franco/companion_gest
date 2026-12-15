"use client";

import React, { useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Folder,
  Globe,
  Image as ImageIcon,
  Link2,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { Client, TaskItem } from "@/lib/types";
import {
  LocalClientAsset,
  deleteLocalAsset,
  readLocalAssets,
  saveLocalAsset,
} from "@/lib/localIndex";
import { ClientHistoryPanel } from "./ClientHistoryPanel";

const makeId = (prefix: string) =>
  `${prefix}_${typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10)}`;

interface ClientDossierActivityTabProps {
  client: Client;
  clientTasks: TaskItem[];
  isEditing: boolean;
  authorName?: string;
  onOpenPdfForPeriod: (year: number, month: number) => void;
  onUpdateDossier: (next: Client["dossier"]) => void;
}

/**
 * Solapa "Historial & Archivos":
 * Reúne en un solo lugar secundario lo que no se edita todos los días:
 * - Historial mensual de tareas cerradas (archivos mensuales)
 * - Changelog Web
 * - Carpetas locales, Links y Capturas
 */
export function ClientDossierActivityTab({
  client,
  clientTasks,
  isEditing,
  authorName,
  onOpenPdfForPeriod,
  onUpdateDossier,
}: ClientDossierActivityTabProps) {
  const dossier = client.dossier;
  const webLogs = dossier.webChangelog ?? [];

  const [webVersion, setWebVersion] = useState("");
  const [webSummary, setWebSummary] = useState("");
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [editVersion, setEditVersion] = useState("");
  const [editSummary, setEditSummary] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [localAssets, setLocalAssets] = useState<LocalClientAsset[]>(() =>
    readLocalAssets(client.id)
  );
  const [assetKind, setAssetKind] = useState<"folder_path" | "link">("folder_path");
  const [assetLabel, setAssetLabel] = useState("");
  const [assetValue, setAssetValue] = useState("");

  const copyVal = (id: string, val: string) => {
    void navigator.clipboard?.writeText(val);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1500);
  };

  const handleAddWebLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!webSummary.trim()) return;
    onUpdateDossier({
      ...dossier,
      webChangelog: [
        {
          id: makeId("wlog"),
          date: new Date().toISOString().slice(0, 10),
          version: webVersion.trim() || "v1.0",
          summary: webSummary.trim(),
          author: authorName || "Equipo",
        },
        ...webLogs,
      ],
    });
    setWebVersion("");
    setWebSummary("");
  };

  const handleSaveWebLog = (id: string) => {
    if (!editSummary.trim()) return;
    onUpdateDossier({
      ...dossier,
      webChangelog: webLogs.map((l) =>
        l.id === id
          ? { ...l, version: editVersion.trim() || l.version, summary: editSummary.trim() }
          : l
      ),
    });
    setEditingLogId(null);
  };

  const handleAddLocalAsset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetLabel.trim() || !assetValue.trim()) return;
    const saved = saveLocalAsset({
      clientId: client.id,
      kind: assetKind,
      label: assetLabel.trim(),
      value: assetValue.trim(),
    });
    setLocalAssets((prev) => [saved, ...prev]);
    setAssetLabel("");
    setAssetValue("");
  };

  const handleScreenshotUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        const saved = saveLocalAsset({
          clientId: client.id,
          kind: "screenshot",
          label: file.name,
          value: reader.result,
        });
        setLocalAssets((prev) => [saved, ...prev]);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteAsset = (id: string) => {
    deleteLocalAsset(id);
    setLocalAssets((prev) => prev.filter((a) => a.id !== id));
  };

  return (
    <div className="space-y-5">
      {/* 1. Historial mensual de entregables cerrados */}
      <section className="rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5">
        <ClientHistoryPanel
          client={client}
          clientTasks={clientTasks}
          onOpenPdfForPeriod={onOpenPdfForPeriod}
        />
      </section>

      {/* 2. Changelog Web */}
      <section className="rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-3">
        <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] inline-flex items-center gap-1.5">
          <Globe className="w-3.5 h-3.5" /> Changelog Web ({webLogs.length})
        </h3>

        {isEditing && (
          <form onSubmit={handleAddWebLog} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              value={webVersion}
              onChange={(e) => setWebVersion(e.target.value)}
              placeholder="Versión (ej. v2.1)"
              className="sm:col-span-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
            <input
              type="text"
              value={webSummary}
              onChange={(e) => setWebSummary(e.target.value)}
              placeholder="Resumen del cambio web..."
              className="sm:col-span-8 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
            <button
              type="submit"
              className="sm:col-span-1 rounded-xl bg-[var(--accent-primary)] text-white py-2 text-xs font-bold inline-flex items-center justify-center cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </form>
        )}

        {webLogs.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">Sin cambios web registrados.</p>
        ) : (
          <div className="space-y-2">
            {webLogs.map((log) =>
              isEditing && editingLogId === log.id ? (
                <div
                  key={log.id}
                  className="rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--bg-canvas)] p-3 space-y-2"
                >
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={editVersion}
                      onChange={(e) => setEditVersion(e.target.value)}
                      className="w-28 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                    />
                    <input
                      type="text"
                      value={editSummary}
                      onChange={(e) => setEditSummary(e.target.value)}
                      className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingLogId(null)}
                      className="text-xs font-bold text-[var(--text-secondary)] cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveWebLog(log.id)}
                      className="rounded-lg bg-[var(--accent-primary)] text-white px-3 py-1 text-xs font-bold cursor-pointer"
                    >
                      Guardar
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  key={log.id}
                  className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3.5 py-2.5 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 text-[11px]">
                      <span className="font-mono font-bold text-[var(--accent-primary)]">
                        {log.version}
                      </span>
                      <span className="font-mono text-[10px] text-[var(--text-muted)]">
                        {log.date}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-primary)] whitespace-pre-wrap">
                      {log.summary}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => copyVal(`wl:${log.id}`, `${log.version} (${log.date}): ${log.summary}`)}
                      className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      {copiedId === `wl:${log.id}` ? (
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
                            setEditingLogId(log.id);
                            setEditVersion(log.version);
                            setEditSummary(log.summary);
                          }}
                          className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateDossier({
                              ...dossier,
                              webChangelog: webLogs.filter((w) => w.id !== log.id),
                            })
                          }
                          className="p-1 text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )
            )}
          </div>
        )}
      </section>

      {/* 3. Carpetas locales, Links y Capturas */}
      <section className="rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] inline-flex items-center gap-1.5">
            <Folder className="w-3.5 h-3.5" /> Carpetas, Links & Capturas ({localAssets.length})
          </h3>
          {isEditing && (
            <label className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)] cursor-pointer">
              <ImageIcon className="w-3.5 h-3.5" /> Subir captura
              <input
                type="file"
                accept="image/*"
                onChange={handleScreenshotUpload}
                className="hidden"
              />
            </label>
          )}
        </div>

        {isEditing && (
          <form onSubmit={handleAddLocalAsset} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <select
              value={assetKind}
              onChange={(e) => setAssetKind(e.target.value as "folder_path" | "link")}
              className="sm:col-span-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-bold text-[var(--text-primary)]"
            >
              <option value="folder_path">Carpeta local</option>
              <option value="link">Link externo</option>
            </select>
            <input
              type="text"
              value={assetLabel}
              onChange={(e) => setAssetLabel(e.target.value)}
              placeholder="Etiqueta (ej. Drive / Logos)"
              className="sm:col-span-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
            <input
              type="text"
              value={assetValue}
              onChange={(e) => setAssetValue(e.target.value)}
              placeholder={assetKind === "folder_path" ? "D:\\Clientes\\..." : "https://..."}
              className="sm:col-span-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
            <button
              type="submit"
              className="sm:col-span-1 rounded-xl bg-[var(--accent-primary)] text-white py-2 text-xs font-bold inline-flex items-center justify-center cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </form>
        )}

        {localAssets.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            Sin carpetas, links ni capturas guardadas en este equipo.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {localAssets.map((asset) => (
              <div
                key={asset.id}
                className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {asset.kind === "screenshot" ? (
                    <img
                      src={asset.value}
                      alt={asset.label}
                      className="w-10 h-10 rounded-lg object-cover border border-[var(--border-subtle)] shrink-0"
                    />
                  ) : asset.kind === "folder_path" ? (
                    <Folder className="w-4 h-4 text-amber-500 shrink-0" />
                  ) : (
                    <Link2 className="w-4 h-4 text-sky-500 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                      {asset.label}
                    </p>
                    {asset.kind !== "screenshot" && (
                      <p className="text-[11px] font-mono text-[var(--text-muted)] truncate">
                        {asset.value}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {asset.kind === "link" && (
                    <a
                      href={asset.value.startsWith("http") ? asset.value : `https://${asset.value}`}
                      target="_blank"
                      rel="noreferrer"
                      className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  {asset.kind === "folder_path" && (
                    <button
                      type="button"
                      onClick={() => copyVal(`as:${asset.id}`, asset.value)}
                      className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      {copiedId === `as:${asset.id}` ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                  {isEditing && (
                    <button
                      type="button"
                      onClick={() => handleDeleteAsset(asset.id)}
                      className="p-1 text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
