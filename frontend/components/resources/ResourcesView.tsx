"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ExternalLink, Folder, Plus } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { CLIENT_PALETTES, ResourceItem } from "@/lib/types";
import {
  BENTO_CONTAINER_VARIANTS,
  BENTO_ITEM_VARIANTS,
  MOTION_SPRINGS,
} from "@/lib/motion/presets";
import { ResourceChip } from "@/components/ui/ResourceChip";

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
  const { resources, clients, activeClientFilter, searchQuery, addResource } =
    useAppStore();
  const [kindFilter, setKindFilter] = useState<ResourceItem["kind"] | "all">(
    "all"
  );
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [url, setUrl] = useState("");
  const [clientId, setClientId] = useState<string>("general");
  const [kind, setKind] = useState<ResourceItem["kind"]>("tool");

  const filtered = useMemo(() => {
    const archivedIds = new Set(clients.filter((client) => client.archivedAt).map((client) => client.id));
    return resources.filter((r) => {
      if (r.clientId && archivedIds.has(r.clientId)) return false;
      const matchClient =
        activeClientFilter === "all" || r.clientId === activeClientFilter;
      const matchKind = kindFilter === "all" || r.kind === kindFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchQ =
        !q ||
        r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q);
      return matchClient && matchKind && matchQ;
    });
  }, [resources, clients, activeClientFilter, kindFilter, searchQuery]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addResource({
      clientId: clientId === "general" ? undefined : clientId,
      title: title.trim(),
      description: description.trim() || "Recurso compartido.",
      kind,
      url: url.trim() || "https://companion.app",
    });
    setTitle("");
    setDescription("");
    setUrl("");
    setShowAdd(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-editorial text-2xl md:text-3xl font-bold text-[#141413]">
          Recursos & Links
        </h1>

        <button
          type="button"
          onClick={() => setShowAdd((s) => !s)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#141413] text-white px-4 py-2 text-xs font-semibold hover:bg-[#2A2A28] cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Compartir recurso</span>
        </button>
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
          className="rounded-2xl bg-white border border-[#E6E2D8] p-4 grid grid-cols-1 md:grid-cols-5 gap-3 items-end"
        >
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Título (ej. Foro Tailwind / Ad Library)"
            className="rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs"
          />
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Para qué sirve..."
            className="rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs"
          />
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://..."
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
          </div>
          <button
            type="submit"
            className="rounded-xl bg-[#141413] text-white py-2 px-4 text-xs font-semibold cursor-pointer"
          >
            Guardar recurso
          </button>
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
                  <ResourceChip kind={res.kind} />
                  <span
                    className="rounded-lg px-2.5 py-0.5 text-[10px] font-bold text-[#141413]"
                    style={{
                      backgroundColor: client ? palette.bg : "#F2EFE9",
                    }}
                  >
                    {client?.name ?? "Equipo Palo Alto"}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-[#141413] mt-3">
                  {res.title}
                </h3>
                <p className="text-xs text-[#5C5A55] mt-1">{res.description}</p>
              </div>

              <div className="mt-4 pt-3 border-t border-[#E6E2D8] flex items-center justify-between">
                <span className="text-[11px] text-[#9A968E]">
                  {res.updatedAt}
                </span>
                <a
                  href={res.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-[#FAF8F3] hover:bg-[#141413] hover:text-white px-3 py-1 text-xs font-bold text-[#141413] transition-colors"
                >
                  <span>Abrir</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </motion.div>
          );
        })}
      </motion.div>
    </div>
  );
}
