"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { BookOpen, ExternalLink, Folder, Pin, Plus } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { CLIENT_PALETTES, RESOURCE_CATEGORIES, ResourceItem } from "@/lib/types";
import {
  BENTO_CONTAINER_VARIANTS,
  BENTO_ITEM_VARIANTS,
  MOTION_SPRINGS,
} from "@/lib/motion/presets";
import { ResourceChip } from "@/components/ui/ResourceChip";
import { ResourceDetailDrawer } from "./ResourceDetailDrawer";

const FOLDERS: {
  id: ResourceItem["kind"] | "all";
  label: string;
  accent: string;
}[] = [
  { id: "tool", label: "Herramientas", accent: "#FCE694" },
  { id: "doc", label: "Documentación", accent: "#C3D7F7" },
  { id: "forum", label: "Foros & Comunidades", accent: "#E5DEFF" },
  { id: "report", label: "Reportes", accent: "#B3C48A" },
];

export function ResourcesView() {
  const { resources, clients, activeClientFilter, searchQuery, addResource, updateResource } =
    useAppStore();
  const [kindFilter, setKindFilter] = useState<ResourceItem["kind"] | "all">(
    "all"
  );
  const [entryFilter, setEntryFilter] = useState<"all" | "link" | "sop">("all");
  const [catFilter, setCatFilter] = useState<string>("all");
  const [selectedResourceId, setSelectedResourceId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [entryType, setEntryType] = useState<"link" | "sop">("link");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [content, setContent] = useState("");
  const [url, setUrl] = useState("");
  const [clientId, setClientId] = useState<string>("general");
  const [kind, setKind] = useState<ResourceItem["kind"]>("tool");
  const [categories, setCategories] = useState<string[]>([]);
  const [pinned, setPinned] = useState(false);

  const selectedResource =
    resources.find((r) => r.id === selectedResourceId) ?? null;

  const filtered = useMemo(() => {
    const archivedIds = new Set(clients.filter((client) => client.archivedAt).map((client) => client.id));
    return resources
      .filter((r) => {
        if (r.clientId && archivedIds.has(r.clientId)) return false;
        const matchClient =
          activeClientFilter === "all" || r.clientId === activeClientFilter;
        const matchKind = kindFilter === "all" || r.kind === kindFilter;
        const rType = r.entryType ?? "link";
        const matchEntry = entryFilter === "all" || rType === entryFilter;
        const matchCat =
          catFilter === "all" || (r.categories ?? []).includes(catFilter);
        const q = searchQuery.trim().toLowerCase();
        const matchQ =
          !q ||
          r.title.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q) ||
          (r.content ?? "").toLowerCase().includes(q);
        return matchClient && matchKind && matchEntry && matchCat && matchQ;
      })
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  }, [resources, clients, activeClientFilter, kindFilter, entryFilter, catFilter, searchQuery]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addResource({
      clientId: clientId === "general" ? undefined : clientId,
      title: title.trim(),
      description:
        description.trim() ||
        (entryType === "sop" ? "Guía interna / SOP." : "Recurso compartido."),
      kind: entryType === "sop" ? "doc" : kind,
      url: entryType === "sop" ? url.trim() : url.trim() || "https://companion.app",
      entryType,
      content: entryType === "sop" ? content : "",
      categories,
      pinned,
    });
    setTitle("");
    setDescription("");
    setContent("");
    setUrl("");
    setCategories([]);
    setPinned(false);
    setShowAdd(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-editorial text-2xl md:text-3xl font-bold text-[#141413]">
          Recursos & Links
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-white border border-[#E6E2D8] p-1">
            {(
              [
                { id: "all", label: "Todos" },
                { id: "sop", label: "Guías / SOPs" },
                { id: "link", label: "Links" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setEntryFilter(tab.id)}
                className={`rounded-lg px-3 py-1 text-xs font-bold cursor-pointer ${
                  entryFilter === tab.id
                    ? "bg-[#141413] text-white"
                    : "text-[#5C5A55] hover:text-[#141413]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowAdd((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#141413] text-white px-4 py-2 text-xs font-semibold hover:bg-[#2A2A28] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nueva entrada / SOP</span>
          </button>
        </div>
      </div>

      {/* Filtros por categoría de Knowledge Base */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setCatFilter("all")}
          className={`rounded-full px-3 py-1 text-[11px] font-bold border cursor-pointer ${
            catFilter === "all"
              ? "bg-[#141413] text-white border-[#141413]"
              : "bg-white text-[#5C5A55] border-[#E6E2D8]"
          }`}
        >
          Todas las categorías
        </button>
        {RESOURCE_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCatFilter((prev) => (prev === cat ? "all" : cat))}
            className={`rounded-full px-3 py-1 text-[11px] font-bold border cursor-pointer ${
              catFilter === cat
                ? "bg-[#141413] text-white border-[#141413]"
                : "bg-white text-[#5C5A55] border-[#E6E2D8]"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Tarjetas de Carpetas (inspirado en Knowledge Base dark/sleek) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {FOLDERS.map((folder) => {
          const items = resources.filter((r) => r.kind === folder.id);
          const active = kindFilter === folder.id;
          return (
            <motion.button
              key={folder.id}
              type="button"
              whileHover={{ y: -2 }}
              transition={MOTION_SPRINGS.snappy}
              onClick={() =>
                setKindFilter((prev) =>
                  prev === folder.id ? "all" : folder.id
                )
              }
              className={`rounded-2xl p-4 text-left border transition-all cursor-pointer ${
                active
                  ? "bg-[#141413] text-white border-[#141413] shadow-md"
                  : "bg-white border-[#E6E2D8] text-[#141413] hover:border-[#141413]"
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <span
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-[#141413]"
                  style={{ backgroundColor: folder.accent }}
                >
                  <Folder className="w-5 h-5" />
                </span>
                <span className="text-xs font-bold tabular-nums opacity-70">
                  {items.length} archivos
                </span>
              </div>
              <p className="text-sm font-bold">{folder.label}</p>
            </motion.button>
          );
        })}
      </div>

      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="rounded-2xl bg-white border border-[#E6E2D8] p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] p-1">
              <button
                type="button"
                onClick={() => setEntryType("link")}
                className={`rounded-lg px-3 py-1 text-xs font-bold cursor-pointer ${
                  entryType === "link" ? "bg-[#141413] text-white" : "text-[#5C5A55]"
                }`}
              >
                Link rápido
              </button>
              <button
                type="button"
                onClick={() => setEntryType("sop")}
                className={`rounded-lg px-3 py-1 text-xs font-bold cursor-pointer ${
                  entryType === "sop" ? "bg-[#141413] text-white" : "text-[#5C5A55]"
                }`}
              >
                Guía / SOP interno
              </button>
            </div>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5C5A55] cursor-pointer">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
              />
              Fijar arriba
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                entryType === "sop"
                  ? "Título SOP (ej. Checklist Onboarding Meta Ads)"
                  : "Título (ej. Foro Tailwind / Ad Library)"
              }
              className="rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Resumen breve..."
              className="rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs"
            />
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder={entryType === "sop" ? "URL opcional..." : "https://..."}
              className="rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs"
            />
            <div className="flex gap-2">
              <select
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="flex-1 rounded-xl border border-[#E6E2D8] px-2 py-2 text-xs"
              >
                <option value="general">Todo el equipo</option>
                {clients.filter((c) => !c.archivedAt).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {entryType === "link" && (
                <select
                  value={kind}
                  onChange={(e) => setKind(e.target.value as ResourceItem["kind"])}
                  className="rounded-xl border border-[#E6E2D8] px-2 py-2 text-xs"
                >
                  <option value="tool">Herramienta</option>
                  <option value="doc">Documentación</option>
                  <option value="forum">Foro</option>
                  <option value="report">Reporte</option>
                  <option value="figma">Figma</option>
                  <option value="drive">Drive</option>
                </select>
              )}
            </div>
          </div>

          {entryType === "sop" && (
            <textarea
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Escribí el procedimiento paso a paso, links o rutas \\Servidor\carpeta..."
              className="w-full rounded-xl border border-[#E6E2D8] p-3 text-xs font-mono"
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {RESOURCE_CATEGORIES.map((cat) => {
                const active = categories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() =>
                      setCategories((prev) =>
                        prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
                      )
                    }
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold border cursor-pointer ${
                      active
                        ? "bg-[#141413] text-white border-[#141413]"
                        : "bg-[#FAF8F3] text-[#5C5A55] border-[#E6E2D8]"
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
            <button
              type="submit"
              className="rounded-xl bg-[#141413] text-white py-2 px-4 text-xs font-semibold cursor-pointer"
            >
              Guardar {entryType === "sop" ? "SOP" : "recurso"}
            </button>
          </div>
        </form>
      )}

      <motion.div
        variants={BENTO_CONTAINER_VARIANTS}
        initial="hidden"
        animate="visible"
        className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
      >
        {filtered.map((res) => {
          const client = res.clientId
            ? clients.find((c) => c.id === res.clientId)
            : undefined;
          const palette = client
            ? CLIENT_PALETTES[client.palette]
            : CLIENT_PALETTES.lavender;

          return (
            <motion.div
              key={res.id}
              variants={BENTO_ITEM_VARIANTS}
              className="rounded-2xl bg-white border border-[#E6E2D8] p-4 flex flex-col justify-between shadow-[var(--shadow-card)]"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {res.entryType === "sop" ? (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#141413] text-white px-2 py-0.5 text-[10px] font-bold">
                        <BookOpen className="w-3 h-3" /> SOP
                      </span>
                    ) : (
                      <ResourceChip kind={res.kind} />
                    )}
                    <button
                      type="button"
                      onClick={() => updateResource(res.id, { pinned: !res.pinned })}
                      title={res.pinned ? "Desfijar" : "Fijar arriba"}
                      className={`w-6 h-6 rounded-md flex items-center justify-center cursor-pointer ${
                        res.pinned
                          ? "bg-[#FCE694] text-[#452E04]"
                          : "text-[#9A968E] hover:text-[#141413]"
                      }`}
                    >
                      <Pin className="w-3 h-3" />
                    </button>
                  </div>
                  <span
                    className="rounded-lg px-2.5 py-0.5 text-[10px] font-bold text-[#141413]"
                    style={{
                      backgroundColor: client ? palette.bg : "#F2EFE9",
                    }}
                  >
                    {client?.name ?? "Equipo"}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-[#141413] mt-3">
                  {res.title}
                </h3>
                <p className="text-xs text-[#5C5A55] mt-1 line-clamp-2">{res.description}</p>
                {(res.categories ?? []).length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {(res.categories ?? []).map((cat) => (
                      <span
                        key={cat}
                        className="rounded-md bg-[#FAF8F3] border border-[#E6E2D8] px-1.5 py-0.5 text-[9.5px] font-bold text-[#5C5A55]"
                      >
                        {cat}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-[#E6E2D8] flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#9A968E]">
                  {res.updatedAt}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedResourceId(res.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#FAF8F3] hover:bg-[#141413] hover:text-white px-2.5 py-1 text-xs font-bold text-[#141413] transition-colors cursor-pointer"
                  >
                    <span>{res.entryType === "sop" ? "Leer / Comentar" : "Detalles"}</span>
                  </button>
                  {res.url && (
                    <a
                      href={res.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-[#141413] text-white px-2.5 py-1 text-xs font-bold transition-colors"
                    >
                      <span>Abrir</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            </motion.div>
          );
        })}
      </motion.div>

      <ResourceDetailDrawer
        resource={selectedResource}
        onClose={() => setSelectedResourceId(null)}
      />
    </div>
  );
}
