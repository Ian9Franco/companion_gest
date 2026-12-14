"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ExternalLink, FolderOpen, Layers, Plus, Settings2, X } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { patchLastView, usePersistView } from "@/lib/viewCache";
import {
  CLIENT_PALETTES,
  IndustryCategory,
  PaletteKey,
} from "@/lib/types";
import {
  EXPAND_PANEL_VARIANTS,
  MOTION_SPRINGS,
} from "@/lib/motion/presets";
import { AvatarStack } from "@/components/ui/AvatarStack";
import { RevealStack } from "@/components/motion/RevealStack";
import { ProgressRing } from "@/components/ui/ProgressRing";

/**
 * Directorio de Clientes con enlace directo a la página completa 360° (/clients/[id]).
 * Se habilita automáticamente la división por rubro cuando hay > 10 clientes
 * (o manualmente con el toggle "Por rubro").
 */
export function ClientsView() {
  const {
    clients,
    tasks,
    members,
    resources,
    addClient,
    updateClientFields,
    currentUser,
    restoreClient,
    industryCategories,
    addIndustryCategory,
    removeIndustryCategory,
    selectedFlavorId,
    hydrated,
  } = useAppStore();
  const router = useRouter();
  const [resumeClientId, setResumeClientId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [manageRubros, setManageRubros] = useState(false);
  const [newRubroName, setNewRubroName] = useState("");
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [listMode, setListMode] = useState<"active" | "archived">("active");
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState("");
  const [phone, setPhone] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [industryCategory, setIndustryCategory] =
    useState<IndustryCategory>("Gastronomía");
  const [palette, setPalette] = useState<PaletteKey>("peach");

  const [manualGroupByCategory, setManualGroupByCategory] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<
    IndustryCategory | "all"
  >("all");
  const clientsSnapshot = useMemo(
    () => ({
      listMode,
      category: selectedCategory,
      groupByCategory: manualGroupByCategory,
    }),
    [listMode, selectedCategory, manualGroupByCategory]
  );
  usePersistView(selectedFlavorId, "clients", clientsSnapshot, (saved) => {
    const cached = saved.clients;
    if (!cached) return;
    if (cached.activeClientId) {
      setResumeClientId(cached.activeClientId);
      return;
    }
    if (cached.listMode === "active" || cached.listMode === "archived") setListMode(cached.listMode);
    if (typeof cached.category === "string") {
      setSelectedCategory(cached.category as IndustryCategory | "all");
    }
    if (typeof cached.groupByCategory === "boolean") {
      setManualGroupByCategory(cached.groupByCategory);
    }
  });

  useEffect(() => {
    if (!resumeClientId) return;
    const exists = clients.some((c) => c.id === resumeClientId);
    if (exists) {
      router.replace(`/clients/${resumeClientId}`);
      return;
    }
    if (hydrated) {
      if (selectedFlavorId) {
        patchLastView(selectedFlavorId, "clients", { activeClientId: null });
      }
      const timer = window.setTimeout(() => setResumeClientId(null), 0);
      return () => window.clearTimeout(timer);
    }
  }, [resumeClientId, clients, hydrated, router, selectedFlavorId]);

  const scopedClients = useMemo(
    () => clients.filter((client) => (listMode === "archived" ? Boolean(client.archivedAt) : !client.archivedAt)),
    [clients, listMode]
  );
  const showCategoryDivision = scopedClients.length > 10 || manualGroupByCategory || manageRubros;

  const filteredClients = useMemo(() => {
    if (!showCategoryDivision || selectedCategory === "all") return scopedClients;
    return scopedClients.filter((c) => c.industryCategory === selectedCategory);
  }, [scopedClients, showCategoryDivision, selectedCategory]);

  const categoriesPresent = useMemo(() => {
    if (manageRubros) return industryCategories;
    const set = new Set(scopedClients.map((c) => c.industryCategory));
    const ordered = industryCategories.filter((cat) => set.has(cat));
    return ordered.length > 0 ? ordered : industryCategories;
  }, [scopedClients, industryCategories, manageRubros]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const cleanUrl = websiteUrl.trim();
    const formattedUrl =
      cleanUrl && !/^https?:\/\//i.test(cleanUrl)
        ? `https://${cleanUrl}`
        : cleanUrl;

    addClient({
      name: name.trim(),
      industry: industry.trim() || industryCategory,
      industryCategory,
      palette,
      nextMilestone: "Próxima semana · Kickoff",
      websiteUrl: formattedUrl || undefined,
      memberIds: memberIds.length > 0 ? memberIds : currentUser ? [currentUser.id] : [],
      description: "Cuenta de agencia.",
      dossier: {
        contacts: phone.trim()
          ? [{ id: "ct_init", label: "Principal", phone: phone.trim() }]
          : [],
        locations: [],
        responseProtocol: "",
        brief: "",
        communicationStrategy: "",
        activePromos: "",
        marketingBudget: "",
        activeCampaigns: [],
        budgetChangelog: [],
        adsTracking: [],
        webChangelog: [],
        customTabs: [],
      },
    });
    setName("");
    setIndustry("");
    setPhone("");
    setWebsiteUrl("");
    setShowForm(false);
  };

  if (resumeClientId) {
    return null;
  }

  return (
    <RevealStack
      className="space-y-5"
      itemClassName={(index) =>
        index === 0
          ? "section-sticky-header sticky -top-4 z-30 -mx-1 px-1 pt-4 pb-3 bg-[var(--bg-canvas)]/95 backdrop-blur-md border-b border-[var(--border-subtle)]/70"
          : undefined
      }
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-editorial text-2xl md:text-3xl font-bold text-[#141413]">
          {listMode === "archived" ? "Archivados" : "Clientes"} ({filteredClients.length})
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.96 }}
            transition={MOTION_SPRINGS.snappy}
            onClick={() => setManualGroupByCategory((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold border cursor-pointer transition-colors ${
              showCategoryDivision
                ? "bg-[#141413] text-white border-[#141413]"
                : "bg-white text-[#5C5A55] border-[#E6E2D8]"
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Por rubro</span>
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.96 }}
            transition={MOTION_SPRINGS.snappy}
            onClick={() => setManageRubros((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold border cursor-pointer transition-colors ${
              manageRubros
                ? "bg-[#FCE694] text-[#452E04] border-[#EED06B]"
                : "bg-white text-[#5C5A55] border-[#E6E2D8] hover:border-[#141413]"
            }`}
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>{manageRubros ? "Listo rubros" : "Rubros"}</span>
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.96 }}
            transition={MOTION_SPRINGS.snappy}
            onClick={() => setListMode("active")}
            className={`inline-flex items-center rounded-full px-3.5 py-2 text-xs font-bold border cursor-pointer transition-colors ${
              listMode === "active" ? "bg-[#141413] text-white border-[#141413]" : "bg-white text-[#5C5A55] border-[#E6E2D8]"
            }`}
          >
            Activos
          </motion.button>
          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.96 }}
            transition={MOTION_SPRINGS.snappy}
            onClick={() => setListMode("archived")}
            className={`inline-flex items-center rounded-full px-3.5 py-2 text-xs font-bold border cursor-pointer transition-colors ${
              listMode === "archived" ? "bg-[#141413] text-white border-[#141413]" : "bg-white text-[#5C5A55] border-[#E6E2D8]"
            }`}
          >
            Archivados
          </motion.button>
          <motion.button
            type="button"
            whileHover={{ scale: 1.02, y: -1 }}
            whileTap={{ scale: 0.96 }}
            transition={MOTION_SPRINGS.snappy}
            onClick={() => {
              setShowForm((open) => {
                if (!open && currentUser) setMemberIds([currentUser.id]);
                return !open;
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#141413] text-white px-4 py-2 text-xs font-semibold hover:bg-[#2A2A28] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nuevo cliente</span>
          </motion.button>
        </div>
      </div>

      {/* Filtros por Rubro + alta/baja de rubros */}
      <AnimatePresence>
        {showCategoryDivision && (
          <motion.div
            key="category-division"
            variants={EXPAND_PANEL_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="space-y-2"
          >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold border cursor-pointer ${
                selectedCategory === "all"
                  ? "bg-[#141413] text-white border-[#141413]"
                  : "bg-white text-[#5C5A55] border-[#E6E2D8]"
              }`}
            >
              Todos los rubros
            </button>
            {categoriesPresent.map((cat) => (
              <span
                key={cat}
                className={`inline-flex items-center rounded-full text-xs font-bold border transition-colors ${
                  selectedCategory === cat
                    ? "bg-[#141413] text-white border-[#141413]"
                    : "bg-white text-[#5C5A55] border-[#E6E2D8]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className="pl-3.5 pr-2.5 py-1.5 cursor-pointer"
                >
                  {cat}
                </button>
                {manageRubros && cat !== "Otros" && (
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedCategory === cat) setSelectedCategory("all");
                      if (industryCategory === cat) setIndustryCategory("Otros");
                      removeIndustryCategory(cat);
                    }}
                    title={`Eliminar rubro "${cat}" (reasigna sus clientes a Otros)`}
                    className="pr-2.5 py-1.5 text-[#EF4444] hover:opacity-80 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </span>
            ))}
          </div>

          <AnimatePresence>
            {manageRubros && (
              <motion.form
                key="manage-rubros-form"
                variants={EXPAND_PANEL_VARIANTS}
                initial="hidden"
                animate="visible"
                exit="exit"
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = newRubroName.trim();
                  if (!clean) return;
                  addIndustryCategory(clean);
                  setIndustryCategory(clean);
                  setNewRubroName("");
                }}
                className="inline-flex flex-wrap items-center gap-2 rounded-2xl bg-white border border-[#E6E2D8] p-2 shadow-2xs"
              >
                <input
                  type="text"
                  value={newRubroName}
                  onChange={(e) => setNewRubroName(e.target.value)}
                  placeholder="Nuevo rubro (ej. Estética, Automotriz)..."
                  className="rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] px-3 py-1.5 text-xs focus:outline-none focus:border-[#141413] w-64"
                />
                <button
                  type="submit"
                  disabled={!newRubroName.trim()}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#141413] text-white px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Crear rubro</span>
                </button>
                <span className="text-[10px] text-[#9A968E] px-1">
                  Tocá la × en un rubro para eliminarlo (sus clientes pasan a Otros).
                </span>
              </motion.form>
            )}
          </AnimatePresence>
        </motion.div>
        )}
      </AnimatePresence>
      </div>

      <AnimatePresence>
        {showForm && (
          <motion.form
            key="new-client-form"
            variants={EXPAND_PANEL_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            onSubmit={handleCreate}
            className="rounded-[22px] bg-white border border-[#E6E2D8] p-4 grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3 items-end shadow-xs"
          >
          <div>
            <label className="block text-[11px] font-bold text-[#5C5A55] mb-1">
              Nombre del cliente
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Atelier Luz"
              className="w-full rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs focus:outline-none focus:border-[#141413]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#5C5A55] mb-1">
              Teléfono / WhatsApp
            </label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Ej. +54 9 11..."
              className="w-full rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs focus:outline-none focus:border-[#141413]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#5C5A55] mb-1">
              Sitio web (URL)
            </label>
            <input
              type="text"
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs focus:outline-none focus:border-[#141413]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#5C5A55] mb-1">
              Rubro
            </label>
            <select
              value={industryCategories.includes(industryCategory) ? industryCategory : (industryCategories[0] ?? "Otros")}
              onChange={(e) =>
                setIndustryCategory(e.target.value as IndustryCategory)
              }
              className="w-full rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs focus:outline-none focus:border-[#141413]"
            >
              {industryCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#5C5A55] mb-1">
              Paleta
            </label>
            <div className="flex gap-1.5 py-1">
              {(Object.keys(CLIENT_PALETTES) as PaletteKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPalette(key)}
                  className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                    palette === key ? "border-[#141413] scale-110" : "border-white"
                  }`}
                  style={{ backgroundColor: CLIENT_PALETTES[key].bg }}
                />
              ))}
            </div>
          </div>
          <div className="md:col-span-3 lg:col-span-6">
            <p className="block text-[11px] font-bold text-[#5C5A55] mb-1">
              Integrantes asignados
            </p>
            <div className="flex flex-wrap gap-2">
              {members.map((member) => {
                const checked = memberIds.includes(member.id) || member.id === currentUser?.id;
                return (
                  <label key={member.id} className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF8F3] border border-[#E6E2D8] px-2.5 py-1 text-[11px] font-semibold">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={member.id === currentUser?.id}
                      onChange={() =>
                        setMemberIds((current) =>
                          current.includes(member.id)
                            ? current.filter((id) => id !== member.id)
                            : [...current, member.id]
                        )
                      }
                    />
                    {member.name}
                  </label>
                );
              })}
            </div>
          </div>
          <button
            type="submit"
            className="rounded-xl bg-[#141413] text-white py-2 px-4 text-xs font-semibold cursor-pointer"
          >
            Guardar cliente
          </button>
        </motion.form>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 p-3 -m-3">
        {filteredClients.map((client, index) => {
          const palette = CLIENT_PALETTES[client.palette];
          const clientTasks = tasks.filter((t) => t.clientId === client.id);
          const done = clientTasks.filter((t) => t.status === "completada").length;
          const pct =
            clientTasks.length > 0
              ? Math.round((done / clientTasks.length) * 100)
              : 0;
          const clientMembers = members.filter((m) =>
            client.memberIds.includes(m.id)
          );
          const clientResources = resources.filter(
            (r) => r.clientId === client.id
          );

          return (
            <motion.article
              key={client.id}
              initial={{ opacity: 0, y: 10, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={MOTION_SPRINGS.snappy}
              whileHover={{
                boxShadow: "0 14px 28px -18px rgba(20,20,19,0.45)",
                transition: MOTION_SPRINGS.snappy,
              }}
              whileTap={{ scale: 0.985 }}
              className="rounded-[24px] bg-white border border-[#E6E2D8] p-3.5 flex flex-col justify-between shadow-[var(--shadow-card)]"
            >
              <div>
                <div
                  className="pastel-surface relative h-28 rounded-[18px] p-3.5 overflow-hidden flex flex-col justify-between"
                  style={{
                    background: `linear-gradient(135deg, ${palette.bg} 0%, ${palette.motif} 100%)`,
                  }}
                >
                  <motion.span
                    aria-hidden
                    className="pointer-events-none absolute -right-8 -bottom-10 h-28 w-28 rounded-full"
                    style={{ backgroundColor: palette.accent }}
                    animate={{ x: [0, -10, 0], y: [0, -8, 0], scale: [1, 1.08, 1], opacity: [0.16, 0.28, 0.16] }}
                    transition={{
                      duration: 8,
                      delay: index * 0.35,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                  />
                  <div className="relative z-10 flex items-center justify-between">
                    <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-bold text-[#141413]">
                      {client.nextMilestone}
                    </span>
                    <ProgressRing
                      percent={pct}
                      size={36}
                      strokeWidth={4}
                      color={palette.accent}
                      trackColor="rgba(255,255,255,0.65)"
                      showLabel
                    />
                  </div>
                  <div className="relative z-10 flex items-center">
                    <select
                      aria-label={`Cambiar rubro de ${client.name}`}
                      title="Cambiar rubro del cliente"
                      value={client.industryCategory}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => {
                        const next = e.target.value as IndustryCategory;
                        updateClientFields(client.id, {
                          industryCategory: next,
                          industry: next,
                        });
                      }}
                      className="keep-light max-w-full rounded-full bg-white/75 hover:bg-white border border-black/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#141413] focus:outline-none focus:border-[#141413] cursor-pointer transition-colors"
                    >
                      {!industryCategories.includes(client.industryCategory) && (
                        <option value={client.industryCategory}>
                          {client.industryCategory}
                        </option>
                      )}
                      {industryCategories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="px-1.5 pt-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-editorial text-xl font-bold text-[#141413] truncate">
                      {client.name}
                    </h2>
                    {client.websiteUrl && (
                      <a
                        href={client.websiteUrl}
                        target="_blank"
                        rel="noreferrer"
                        title={`Abrir sitio web (${client.websiteUrl})`}
                        className="w-7 h-7 rounded-lg bg-[var(--bg-canvas)] border border-[#E6E2D8] hover:border-[#141413] flex items-center justify-center text-[#3B82F6] shrink-0 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                  <p className="text-xs text-[#5C5A55] mt-1 line-clamp-2">
                    {client.description}
                  </p>
                </div>
              </div>

              <div className="px-1.5 pt-4 mt-4 border-t border-[#E6E2D8] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AvatarStack members={clientMembers} max={3} size="xs" />
                  <span className="text-[11px] font-semibold text-[#5C5A55] tabular-nums">
                    {clientTasks.length}t · {clientResources.length}r
                  </span>
                </div>

                {client.archivedAt ? (
                  <span className="inline-flex items-center gap-2">
                    <Link href={`/clients/${client.id}`} className="text-[11px] font-bold text-[#5C5A55] underline">
                      Ficha
                    </Link>
                    <button
                      type="button"
                      onClick={() => void restoreClient(client.id)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#141413] text-white px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                    >
                      Reactivar
                    </button>
                  </span>
                ) : (
                  <Link
                    href={`/clients/${client.id}`}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#141413] text-white px-3.5 py-1.5 text-xs font-bold hover:bg-[#2A2A28] transition-colors"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>Ficha 360°</span>
                  </Link>
                )}
              </div>
            </motion.article>
          );
        })}
      </div>
    </RevealStack>
  );
}
