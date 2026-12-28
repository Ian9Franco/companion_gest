"use client";

import { SlidingGroup } from "@/components/ui/SlidingGroup";

import React, { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, Cloud, ExternalLink, Film, Folder, Pin, Play, Plus, Settings2, Trash2, X } from "lucide-react";
import { PinterestLogo } from "@/components/ui/PinterestLogo";
import { GlassFolderCard } from "@/components/ui/GlassFolderCard";
import { useAppStore } from "@/lib/store";
import { usePersistView } from "@/lib/viewCache";
import { CLIENT_PALETTES, ResourceItem } from "@/lib/types";
import { extractYouTubeId, getYouTubeThumbnail } from "@/lib/youtube";
import {
  EXPAND_PANEL_VARIANTS,
  LIST_CONTAINER_VARIANTS,
  LIST_ITEM_VARIANTS,
  MOTION_SPRINGS,
} from "@/lib/motion/presets";
import { ResourceChip } from "@/components/ui/ResourceChip";
import { EdgeLightButton, edgeLightProps } from "@/components/ui/EdgeLight";
import { warmDriveOverview } from "@/lib/drive/clientCache";
import { ResourceDetailDrawer } from "./ResourceDetailDrawer";
import { PinterestLibrarySection } from "./PinterestLibrarySection";
import { RevealStack } from "@/components/motion/RevealStack";

const TeamDrive = lazy(() => import("@/components/team/TeamDrive"));

const FOLDERS: {
  id: ResourceItem["kind"] | "all";
  label: string;
  accent: string;
}[] = [
  { id: "tool", label: "Herramientas", accent: "#FCE694" },
  { id: "doc", label: "Documentación", accent: "#C3D7F7" },
  { id: "forum", label: "Foros & Comunidades", accent: "#E5DEFF" },
  { id: "report", label: "Reportes", accent: "#B3C48A" },
  { id: "video", label: "Videos / Multimedia", accent: "#FFE4E6" },
];

export function ResourcesView() {
  const {
    resources,
    clients,
    searchQuery,
    addResource,
    updateResource,
    deleteResource,
    resourceCategories,
    addResourceCategory,
    removeResourceCategory,
    openFloatingVideo,
    selectedFlavorId,
  } = useAppStore();
  const [kindFilter, setKindFilter] = useState<ResourceItem["kind"] | "all">(
    "all"
  );
  const [entryFilter, setEntryFilter] = useState<"all" | "link" | "sop">("all");
  const [catFilter, setCatFilter] = useState<string>("all");
  const [manageCats, setManageCats] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedResourceId, setSelectedResourceId] = useState<string | null>(null);
  const resourcesSnapshot = useMemo(
    () => ({
      kind: kindFilter,
      entry: entryFilter,
      category: catFilter,
      resourceId: selectedResourceId,
    }),
    [kindFilter, entryFilter, catFilter, selectedResourceId]
  );
  usePersistView(selectedFlavorId, "resources", resourcesSnapshot, (saved) => {
    const cached = saved.resources;
    if (!cached) return;
    const kinds = ["all", "tool", "doc", "forum", "report", "video", "figma", "meet", "drive", "github"];
    if (cached.kind && kinds.includes(cached.kind)) {
      setKindFilter(cached.kind as ResourceItem["kind"] | "all");
    }
    if (cached.entry === "all" || cached.entry === "link" || cached.entry === "sop") {
      setEntryFilter(cached.entry);
    }
    if (typeof cached.category === "string") setCatFilter(cached.category);
    if (cached.resourceId) setSelectedResourceId(cached.resourceId);
  });
  const [showAdd, setShowAdd] = useState(false);
  const [driveOpen, setDriveOpen] = useState(false);
  const [pinterestOpen, setPinterestOpen] = useState(false);
  const [pinterestStatus, setPinterestStatus] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const status = params.get("pinterest");
    if (status) {
      setPinterestStatus(status);
      setPinterestOpen(true);
      params.delete("pinterest");
      const next = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ""}${window.location.hash}`;
      window.history.replaceState({}, "", next);
    }
  }, []);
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
        return matchKind && matchEntry && matchCat && matchQ;
      })
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  }, [resources, clients, kindFilter, entryFilter, catFilter, searchQuery]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const detectedYt = extractYouTubeId(url);
    addResource({
      clientId: clientId === "general" ? undefined : clientId,
      title: title.trim(),
      description:
        description.trim() ||
        (entryType === "sop"
          ? "Guía interna / SOP."
          : detectedYt
          ? "Video de YouTube reproducible en mini reproductor flotante."
          : "Recurso compartido."),
      kind: entryType === "sop" ? "doc" : detectedYt ? "video" : kind,
      url: url.trim(),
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
    <RevealStack
      className="min-w-0 w-full max-w-full overflow-x-clip space-y-3 lg:space-y-5"
      itemClassName={(index) =>
        index === 0
          ? "section-sticky-header min-w-0 lg:sticky lg:-top-4 lg:z-30 px-1 pb-2 lg:pt-4 lg:pb-3 lg:bg-[var(--bg-canvas)]/95 lg:backdrop-blur-md border-b border-[var(--border-subtle)]/70"
          : "min-w-0"
      }
    >
      <div className="space-y-3">
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 lg:flex lg:flex-wrap lg:justify-between">
        <h1 className="font-editorial text-xl md:text-3xl font-bold text-[#141413]">
          Recursos & Links
        </h1>

        <div className="col-span-2 row-start-2 min-w-0">
          <SlidingGroup data-tour="library" className="inline-flex max-w-full rounded-xl bg-white border border-[#E6E2D8] p-1">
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
                aria-pressed={entryFilter === tab.id}
                onClick={() => setEntryFilter(tab.id)}
                className="ui-option rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer"
              >
                {tab.label}
              </button>
            ))}
          </SlidingGroup>


        </div>
        <div className="col-start-2 row-start-1 flex items-center gap-2">
          <EdgeLightButton data-tour="pinterest"
            type="button"
            variant="surface"
            aria-pressed={pinterestOpen}
            onClick={() => setPinterestOpen((v) => !v)}
            title="Biblioteca compartida de Pinterest"
            className={`min-h-9 px-2.5 sm:px-3.5 ${pinterestOpen ? "ring-2 ring-[#E60023]/40" : ""}`}
          >
            <PinterestLogo className="size-3.5 text-[#E60023]" />
            <span className="hidden sm:inline">Pinterest</span>
          </EdgeLightButton>
          <EdgeLightButton data-tour="drive"
            type="button"
            variant="surface"
            onPointerEnter={() => {
              if (selectedFlavorId) void warmDriveOverview(selectedFlavorId).catch(() => {});
            }}
            onClick={() => setDriveOpen(true)}
            title="Abrir archivos de Google Drive"
            className="min-h-9 px-2.5 sm:px-3.5"
          >
            <Cloud className="size-3.5 text-[var(--ui-accent-ink)]" aria-hidden />
            <span className="hidden sm:inline">Drive</span>
          </EdgeLightButton>
          <motion.button
            type="button"
            transition={MOTION_SPRINGS.snappy}
            onClick={() => setShowAdd((s) => !s)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-[#141413] text-white px-2.5 py-2 sm:px-4 text-xs font-semibold hover:bg-[#2A2A28] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nueva entrada<span className="hidden sm:inline"> / SOP</span></span>
          </motion.button>
        </div>
      </div>

      {/* Vista opcional de Biblioteca visual compartida de Pinterest */}
      {pinterestOpen && (
        <PinterestLibrarySection oauthStatus={pinterestStatus} />
      )}

      {/* Filtros por categoría de Knowledge Base + alta/baja de categorías */}
      <div className="space-y-2">
        <div className="flex min-w-0 items-center gap-2 lg:hidden">
          <select aria-label="Filtrar recursos por categoría" value={catFilter}
            onChange={(event) => setCatFilter(event.target.value)}
            className="min-h-10 min-w-0 flex-1 rounded-xl border border-[#E6E2D8] bg-white px-2 text-xs font-bold">
            <option value="all">Todas las categorías</option>
            {resourceCategories.map((category) => <option key={category} value={category}>{category}</option>)}
          </select>
          <button type="button" onClick={() => setManageCats((previous) => !previous)}
            aria-label={manageCats ? "Cerrar gestión de categorías" : "Gestionar categorías"}
            aria-expanded={manageCats}
            className="grid size-10 shrink-0 place-items-center rounded-xl border border-[#E6E2D8] bg-white">
            <Settings2 className="size-4" />
          </button>
        </div>
        <div
          className={`min-w-0 w-full flex-wrap items-center gap-1.5 ${manageCats ? "flex" : "hidden lg:flex"}`}
        >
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
          {resourceCategories.map((cat) => (
            <span
              key={cat}
              className={`inline-flex items-center gap-1 rounded-full text-[11px] font-bold border transition-colors ${
                catFilter === cat
                  ? "bg-[#141413] text-white border-[#141413]"
                  : "bg-white text-[#5C5A55] border-[#E6E2D8]"
              }`}
            >
              <button
                type="button"
                onClick={() => setCatFilter((prev) => (prev === cat ? "all" : cat))}
                className="pl-3 pr-2 py-1 cursor-pointer"
              >
                {cat}
              </button>
              {manageCats && (
                <button
                  type="button"
                  onClick={() => {
                    if (catFilter === cat) setCatFilter("all");
                    setCategories((prev) => prev.filter((c) => c !== cat));
                    removeResourceCategory(cat);
                  }}
                  title={`Eliminar categoría "${cat}"`}
                  className="pr-2 py-1 text-[#EF4444] hover:opacity-80 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </span>
          ))}
          <button
            type="button"
            onClick={() => setManageCats((v) => !v)}
            className={`hidden lg:inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold border cursor-pointer transition-colors ${
              manageCats
                ? "bg-[#FCE694] text-[#452E04] border-[#EED06B]"
                : "bg-[#FAF8F3] text-[#5C5A55] border-[#E6E2D8] hover:border-[#141413]"
            }`}
          >
            <Settings2 className="w-3 h-3" />
            <span>{manageCats ? "Listo" : "Gestionar categorías"}</span>
          </button>
        </div>

        <AnimatePresence>
          {manageCats && (
            <motion.form
              key="manage-cats-form"
              variants={EXPAND_PANEL_VARIANTS}
              initial="hidden"
              animate="visible"
              exit="exit"
              onSubmit={(e) => {
                e.preventDefault();
                if (!newCategoryName.trim()) return;
                addResourceCategory(newCategoryName.trim());
                setNewCategoryName("");
              }}
              className="inline-flex flex-wrap items-center gap-2 rounded-2xl bg-white border border-[#E6E2D8] p-2 shadow-2xs"
            >
              <input
                type="text"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="Nueva categoría (ej. TikTok Ads, Branding)..."
                className="rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] px-3 py-1.5 text-xs focus:outline-none focus:border-[#141413] w-64"
              />
              <button
                type="submit"
                disabled={!newCategoryName.trim()}
                className="inline-flex items-center gap-1 rounded-xl bg-[#141413] text-white px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Crear categoría</span>
              </button>
              <span className="text-[10px] text-[#9A968E] px-1">
                Tocá la × en cualquier categoría arriba para eliminarla.
              </span>
            </motion.form>
          )}
        </AnimatePresence>
      </div>
      </div>

      {/* Tarjetas de Carpetas (inspirado en Knowledge Base dark/sleek) */}
      <motion.div
        variants={LIST_CONTAINER_VARIANTS}
        initial="hidden"
        animate="visible"
        className="grid w-full max-w-full min-w-0 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5 gap-3.5 px-0.5 py-1"
      >
        {FOLDERS.map((folder) => {
          const items = resources.filter((r) => r.kind === folder.id);
          const active = kindFilter === folder.id;
          return (
            <motion.div
              key={folder.id}
              variants={LIST_ITEM_VARIANTS}
              className={`min-w-0 max-w-full rounded-[22px] transition-shadow ${
                active ? "ring-2 ring-inset ring-[var(--ui-accent,var(--text-primary))] shadow-[var(--ui-shadow-hover)]" : ""
              }`}
            >
              <GlassFolderCard
                name={folder.label}
                accent={folder.accent}
                subtitle={`${items.length} ${items.length === 1 ? "archivo" : "archivos"}`}
                subtitleIcon={
                  folder.id === "video" ? (
                    <Film className="size-3" />
                  ) : (
                    <Folder className="size-3" />
                  )
                }
                badge={active ? "Activo" : undefined}
                onClick={() =>
                  setKindFilter((prev) =>
                    prev === folder.id ? "all" : folder.id
                  )
                }
              />
            </motion.div>
          );
        })}
      </motion.div>

      <AnimatePresence>
        {showAdd && (
          <motion.form
            key="new-resource-form"
            variants={EXPAND_PANEL_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            onSubmit={handleAdd}
            className="rounded-2xl bg-white border border-[#E6E2D8] p-4 space-y-3 overflow-hidden min-w-0 max-w-full"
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

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-end min-w-0">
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
              className="min-w-0 w-full rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Resumen breve..."
              className="min-w-0 w-full rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs"
            />
            <input
              type="url"
              value={url}
              onChange={(e) => {
                const val = e.target.value;
                setUrl(val);
                if (extractYouTubeId(val)) setKind("video");
              }}
              placeholder={entryType === "sop" ? "URL opcional..." : "https://... (o link de YouTube)"}
              className="min-w-0 w-full rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs sm:col-span-2 lg:col-span-1"
            />
            <div
              className={`grid gap-2 min-w-0 w-full ${
                entryType === "link" ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"
              } sm:col-span-2 lg:col-span-3`}
            >
              <select
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="min-w-0 w-full rounded-xl border border-[#E6E2D8] px-2 py-2 text-xs"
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
                  className="min-w-0 w-full max-w-full rounded-xl border border-[#E6E2D8] px-2 py-2 text-xs truncate"
                >
                  <option value="tool">Herramienta</option>
                  <option value="doc">Documentación</option>
                  <option value="forum">Foro</option>
                  <option value="report">Reporte</option>
                  <option value="video">Video / Multimedia</option>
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

          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between min-w-0">
            <div className="flex flex-wrap gap-1.5 min-w-0 flex-1">
              {resourceCategories.map((cat) => {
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
              className="w-full sm:w-auto shrink-0 rounded-xl bg-[#141413] text-white py-2 px-4 text-xs font-semibold cursor-pointer"
            >
              Guardar {entryType === "sop" ? "SOP" : "recurso"}
            </button>
          </div>
        </motion.form>
        )}
      </AnimatePresence>

      <div className="grid min-w-0 grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((res) => {
          const client = res.clientId
            ? clients.find((c) => c.id === res.clientId)
            : undefined;
          const palette = client
            ? CLIENT_PALETTES[client.palette]
            : CLIENT_PALETTES.lavender;
          const ytId = extractYouTubeId(res.url);
          const isSelected = selectedResourceId === res.id;

          return (
            <motion.div
              key={res.id}
              data-open={isSelected}
              initial={{ opacity: 0.75 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.2 }}
              {...(isSelected ? edgeLightProps() : {})}
              className={`rounded-2xl [--task-detail-radius:1rem] ui-panel ui-card-interaction task-detail-card p-4 flex flex-col justify-between min-w-0 ${
                isSelected ? "ui-edge-light" : ""
              }`}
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
                      className={`w-8 h-8 shrink-0 rounded-lg flex items-center justify-center cursor-pointer ${
                        res.pinned
                          ? "bg-[#FCE694] text-[#452E04]"
                          : "text-[#9A968E] hover:text-[#141413]"
                      }`}
                    >
                      <Pin className="w-3 h-3" />
                    </button>
                    {confirmDeleteId === res.id ? (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#FAD4C0] px-1.5 py-0.5 text-[10px] font-bold text-[#7C2D12]">
                        <button
                          type="button"
                          onClick={() => {
                            deleteResource(res.id);
                            setConfirmDeleteId(null);
                            if (selectedResourceId === res.id) setSelectedResourceId(null);
                          }}
                          className="underline cursor-pointer"
                        >
                          Sí, borrar
                        </button>
                        <span>·</span>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="cursor-pointer opacity-75"
                        >
                          No
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(res.id)}
                        title="Eliminar recurso"
                        className="w-8 h-8 shrink-0 rounded-lg flex items-center justify-center text-[#9A968E] hover:bg-[#FAD4C0] hover:text-[#7C2D12] cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <span
                    className="keep-light rounded-lg px-2.5 py-0.5 text-[10px] font-bold text-[#141413]"
                    style={{
                      backgroundColor: client ? palette.bg : "var(--ui-accent-soft)",
                      color: client ? palette.textOnPastel : "var(--ui-accent-ink)",
                    }}
                  >
                    {client?.name ?? "Equipo"}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-[#141413] mt-3">
                  {res.title}
                </h3>
                <p className="text-xs text-[#5C5A55] mt-1 line-clamp-2">{res.description}</p>
                {ytId && (
                  <button
                    type="button"
                    onClick={() =>
                      openFloatingVideo({
                        videoId: ytId,
                        url: res.url,
                        title: res.title,
                      })
                    }
                    className="group relative mt-3 block w-full aspect-video rounded-xl overflow-hidden bg-black border border-black/10 cursor-pointer"
                    title="Reproducir en mini reproductor flotante"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={getYouTubeThumbnail(ytId)}
                      alt={res.title}
                      loading="lazy"
                      className="w-full h-full object-cover opacity-90 group-hover:opacity-100 group-hover:scale-[1.03] transition-all duration-300"
                    />
                    <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent flex items-center justify-center">
                      <span className="w-11 h-11 rounded-full bg-[#EF4444] text-white flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                        <Play className="w-5 h-5 fill-current ml-0.5" />
                      </span>
                    </span>
                    <span className="absolute bottom-2 left-2 rounded-full bg-black/75 px-2.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                      Reproductor flotante
                    </span>
                  </button>
                )}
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
                  {ytId && (
                    <button
                      type="button"
                      onClick={() =>
                        openFloatingVideo({
                          videoId: ytId,
                          url: res.url,
                          title: res.title,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-[#EF4444] hover:bg-[#DC2626] text-white px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>Reproducir</span>
                    </button>
                  )}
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
      </div>

      <ResourceDetailDrawer
        resource={selectedResource}
        onClose={() => setSelectedResourceId(null)}
      />

      {driveOpen ? (
        <Suspense fallback={null}>
          <TeamDrive entry={null} close={() => setDriveOpen(false)} />
        </Suspense>
      ) : null}
    </RevealStack>
  );
}
