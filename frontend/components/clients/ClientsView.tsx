"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { warmClientDossierRoute } from "@/lib/sectionPreload";
import { AnimatePresence, motion } from "framer-motion";
import { ExternalLink, Download, FileDown, FolderOpen, Layers, Plug, Plus, Settings2, X } from "lucide-react";
import { ClientAvatar } from "@/components/clients/ClientAvatar";
import { ClientBannerBackground } from "@/components/clients/ClientBannerBackground";
import { resolveClientBannerMedia } from "@/lib/clients/clientBannerMedia";
import { useClientBannerReels } from "@/lib/clients/useClientBannerReels";
import { DossierHeaderSelect } from "@/components/clients/DossierHeaderSelect";
import { ClientAccessPanel } from "@/components/team/ClientAccessPanel";
import { MonthlyReportModal } from "@/components/planner/MonthlyReportModal";
import { useMetaSyncOptional } from "@/components/meta/MetaSyncProvider";
import { ConnectMetaModal, type MetaCredentialsStatus } from "@/components/meta/ConnectMetaModal";
import { ImportMetaClientsModal } from "@/components/clients/ImportMetaClientsModal";
import { useAppStore } from "@/lib/store";
import { usePersistView } from "@/lib/viewCache";
import {
  CLIENT_PALETTES,
  getIndustryPaletteTokens,
  getPaletteForIndustry,
  INDUSTRY_CATEGORIES,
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
import { edgeLightProps } from "@/components/ui/EdgeLight";
import { ClientPrioritizeToggle } from "@/components/clients/ClientPrioritizeToggle";
import { InstagramBatchSyncButton } from "@/components/clients/InstagramBatchSyncButton";

const CLIENTS_INDUSTRY_FILTER_LAYOUT = "clients-industry-filter";
const INITIAL_CLIENTS_BATCH = 16;
const CLIENTS_BATCH_STEP = 16;

/**
 * Directorio de Clientes con enlace directo a la página completa 360° (/clients/[id]).
 * Se habilita automáticamente la división por rubro cuando hay > 10 clientes
 * (o manualmente con el toggle "Por rubro").
 */
export function ClientsView() {
  const router = useRouter();
  const warmDossier = (clientId: string) => warmClientDossierRoute(clientId, router.prefetch.bind(router));
  const metaSync = useMetaSyncOptional();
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
    isClientPrioritized,
  } = useAppStore();
  const [showForm, setShowForm] = useState(false);
  const [showImportMeta, setShowImportMeta] = useState(false);
  const [showConnectMeta, setShowConnectMeta] = useState(false);
  const [metaCredStatus, setMetaCredStatus] = useState<MetaCredentialsStatus | null>(null);
  const [metaBadgeVersion, setMetaBadgeVersion] = useState(0);
  const feedReelMap = useClientBannerReels(selectedFlavorId);

  useEffect(() => {
    if (!metaSync?.isFlavorAdmin) return;
    let cancelled = false;
    fetch("/api/meta/credentials", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: MetaCredentialsStatus | null) => {
        if (!cancelled) setMetaCredStatus(data);
      })
      .catch(() => {
        if (!cancelled) setMetaCredStatus(null);
      });
    return () => {
      cancelled = true;
    };
  }, [metaSync?.isFlavorAdmin, selectedFlavorId, metaBadgeVersion]);

  const metaBtnState = useMemo(() => {
    const expired = Boolean(metaSync?.tokenExpired) || metaCredStatus?.status === "invalid";
    if (expired) {
      return {
        tone: "invalid" as const,
        label: "Meta Ads · Reconectar",
        title: "El token de Meta venció o es inválido. Tocá para reconectar.",
      };
    }
    if (metaCredStatus?.source === "db") {
      const active = (metaCredStatus.credentials ?? []).filter((c) => c.status !== "invalid");
      const activeCount = active.length || 1;
      const firstLabel = active[0]?.label?.trim();
      const detail =
        activeCount > 1
          ? `${activeCount} tokens`
          : firstLabel
            ? firstLabel
            : metaCredStatus.tokenLast4
              ? `••••${metaCredStatus.tokenLast4}`
              : "Conectado";
      return {
        tone: "connected" as const,
        label: `Meta Ads · ${detail}`,
        title:
          activeCount > 1
            ? `Tokens activos: ${active.map((c, i) => c.label?.trim() || `Token #${i + 1}`).join(", ")}`
            : `Token activo: ${detail}`,
      };
    }
    if (metaCredStatus?.source === "env" || metaCredStatus?.source === "legacy") {
      return {
        tone: "connected" as const,
        label: "Meta Ads · Env",
        title: "Conectado por variable de entorno",
      };
    }
    if (metaCredStatus?.source === "none") {
      return {
        tone: "disconnected" as const,
        label: "Meta Ads · Sin token",
        title: "Sin token de Meta conectado para esta agencia. Tocá para conectar.",
      };
    }
    return {
      tone: "idle" as const,
      label: "Conectar Meta Ads",
      title: "Conectar tokens de Meta Ads (solo lectura)",
    };
  }, [metaCredStatus, metaSync?.tokenExpired]);
  const [pdfClientId, setPdfClientId] = useState<string | null>(null);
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
    if (cached.listMode === "active" || cached.listMode === "archived") setListMode(cached.listMode);
    if (typeof cached.category === "string") {
      setSelectedCategory(cached.category as IndustryCategory | "all");
    }
    if (typeof cached.groupByCategory === "boolean") {
      setManualGroupByCategory(cached.groupByCategory);
    }
  });

  const scopedClients = useMemo(
    () => clients.filter((client) => (listMode === "archived" ? Boolean(client.archivedAt) : !client.archivedAt)),
    [clients, listMode]
  );
  const showCategoryDivision = scopedClients.length > 10 || manualGroupByCategory || manageRubros;

  const filteredClients = useMemo(() => {
    const base =
      !showCategoryDivision || selectedCategory === "all"
        ? scopedClients
        : scopedClients.filter((c) => c.industryCategory === selectedCategory);
    return [...base].sort((a, b) => {
      const ap = isClientPrioritized(a.id) ? 0 : 1;
      const bp = isClientPrioritized(b.id) ? 0 : 1;
      if (ap !== bp) return ap - bp;
      return a.name.localeCompare(b.name, "es");
    });
  }, [scopedClients, showCategoryDivision, selectedCategory, isClientPrioritized]);

  const clientsBatchKey = `${selectedFlavorId}|${listMode}|${selectedCategory}|${showCategoryDivision}`;
  const [clientsBatch, setClientsBatch] = useState({ key: clientsBatchKey, count: INITIAL_CLIENTS_BATCH });
  const visibleClientsCount =
    clientsBatch.key === clientsBatchKey ? clientsBatch.count : INITIAL_CLIENTS_BATCH;
  const setVisibleClientsCount = (updater: (prev: number) => number) => {
    setClientsBatch((prev) => {
      const base = prev.key === clientsBatchKey ? prev.count : INITIAL_CLIENTS_BATCH;
      return { key: clientsBatchKey, count: updater(base) };
    });
  };
  const clientsSentinelRef = useRef<HTMLDivElement | null>(null);

  const visibleClients = useMemo(
    () => filteredClients.slice(0, visibleClientsCount),
    [filteredClients, visibleClientsCount]
  );
  const hasMoreClients = visibleClients.length < filteredClients.length;

  useEffect(() => {
    if (!hasMoreClients) return;
    const sentinel = clientsSentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisibleClientsCount((prev) =>
            Math.min(filteredClients.length, prev + CLIENTS_BATCH_STEP)
          );
        }
      },
      { rootMargin: "320px" }
    );
    io.observe(sentinel);
    return () => io.disconnect();
  }, [hasMoreClients, filteredClients.length]);

  const clientStatsById = useMemo(() => {
    const taskTotal = new Map<string, number>();
    const taskDone = new Map<string, number>();
    for (const t of tasks) {
      if (!t.clientId) continue;
      taskTotal.set(t.clientId, (taskTotal.get(t.clientId) ?? 0) + 1);
      if (t.status === "completada") {
        taskDone.set(t.clientId, (taskDone.get(t.clientId) ?? 0) + 1);
      }
    }
    const resourceCount = new Map<string, number>();
    for (const r of resources) {
      if (!r.clientId) continue;
      resourceCount.set(r.clientId, (resourceCount.get(r.clientId) ?? 0) + 1);
    }
    const memberById = new Map(members.map((m) => [m.id, m]));
    return { taskTotal, taskDone, resourceCount, memberById };
  }, [tasks, resources, members]);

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
      palette: getPaletteForIndustry(industryCategory),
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

  return (
    <>
    <RevealStack
      className="min-w-0 w-full max-w-full overflow-x-clip space-y-3 lg:space-y-5"
      itemClassName={(index) =>
        index === 0
          ? "section-sticky-header min-w-0 px-1 pb-2 lg:pt-2 lg:pb-3"
          : "min-w-0"
      }
    >
      <div className="space-y-3">
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 lg:flex lg:flex-wrap lg:justify-between">
        <h1 className="font-editorial text-xl md:text-3xl font-bold text-[#141413]">
          {listMode === "archived" ? "Archivados" : "Clientes"} ({filteredClients.length})
        </h1>

        <div className="col-span-2 row-start-2 flex min-w-0 flex-wrap items-center gap-1.5 lg:gap-2">
          <ClientAccessPanel key={[selectedFlavorId, currentUser?.id].join(":")} compact />
          {metaSync?.isFlavorAdmin && (
            <>
              <motion.button
                type="button"
                transition={MOTION_SPRINGS.snappy}
                onClick={() => setShowConnectMeta(true)}
                title={metaBtnState.title}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors max-w-[230px] ${
                  metaBtnState.tone === "connected"
                    ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-900 dark:text-emerald-100 hover:bg-emerald-500/20"
                    : metaBtnState.tone === "invalid"
                      ? "border-rose-500/60 bg-rose-500/15 text-rose-900 dark:text-rose-100 hover:bg-rose-500/20"
                      : metaBtnState.tone === "disconnected"
                        ? "border-dashed border-stone-400/80 bg-transparent text-stone-600 dark:text-stone-300 hover:border-stone-500 hover:text-[var(--text-primary)]"
                        : "border-stone-300 bg-transparent text-[var(--text-secondary)] hover:border-stone-400"
                }`}
              >
                <Plug className="w-3.5 h-3.5 shrink-0" />
                <span
                  className={`size-2 rounded-full shrink-0 ${
                    metaBtnState.tone === "connected"
                      ? "bg-emerald-500"
                      : metaBtnState.tone === "invalid"
                        ? "bg-rose-500"
                        : "bg-stone-400"
                  }`}
                  aria-hidden
                />
                <span className="truncate">{metaBtnState.label}</span>
              </motion.button>
              <motion.button
                type="button"
                transition={MOTION_SPRINGS.snappy}
                onClick={() => setShowImportMeta(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E2D8] bg-white px-3.5 py-2 text-xs font-bold text-[#5C5A55] hover:border-[#141413] hover:text-[#141413] cursor-pointer transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Sincronizar portfolio</span>
              </motion.button>
            </>
          )}
          <motion.button
            type="button"
            transition={MOTION_SPRINGS.snappy}
            aria-pressed={showCategoryDivision}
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
            transition={MOTION_SPRINGS.snappy}
            aria-pressed={listMode === "active"}
            onClick={() => setListMode("active")}
            className={`inline-flex items-center rounded-full px-3.5 py-2 text-xs font-bold border cursor-pointer transition-colors ${
              listMode === "active" ? "bg-[#141413] text-white border-[#141413]" : "bg-white text-[#5C5A55] border-[#E6E2D8]"
            }`}
          >
            Activos
          </motion.button>
          <motion.button data-tour="archive"
            type="button"
            transition={MOTION_SPRINGS.snappy}
            aria-pressed={listMode === "archived"}
            onClick={() => setListMode("archived")}
            className={`inline-flex items-center rounded-full px-3.5 py-2 text-xs font-bold border cursor-pointer transition-colors ${
              listMode === "archived" ? "bg-[#141413] text-white border-[#141413]" : "bg-white text-[#5C5A55] border-[#E6E2D8]"
            }`}
          >
            Archivados
          </motion.button>

        </div>
        <div className="col-start-2 row-start-1 flex items-center gap-2">
          {metaSync?.canSyncAllLinked ? (
            <InstagramBatchSyncButton
              label="Sync IG"
              className="min-h-9 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
            />
          ) : null}
          <motion.button
            type="button"
            transition={MOTION_SPRINGS.snappy}
            onClick={() => {
              setShowForm((open) => {
                if (!open && currentUser) setMemberIds([currentUser.id]);
                return !open;
              });
            }}
            className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full bg-[#141413] text-white px-2.5 py-2 sm:px-4 text-xs font-semibold hover:bg-[#2A2A28] cursor-pointer"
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
          <select aria-label="Filtrar clientes por rubro" value={selectedCategory}
            onChange={(event) => setSelectedCategory(event.target.value)}
            className="min-h-10 w-full min-w-0 rounded-xl border border-[#E6E2D8] bg-white px-2 text-xs font-bold lg:hidden">
            <option value="all">Todos los rubros</option>
            {categoriesPresent.map((category) => <option key={category} value={category}>{category}</option>)}
          </select>
          <div
            className={`min-w-0 w-full flex-wrap items-center gap-2 ${manageRubros ? "flex" : "hidden lg:flex"}`}
          >
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              aria-pressed={selectedCategory === "all"}
              {...(selectedCategory === "all" ? edgeLightProps() : {})}
              data-open={selectedCategory === "all" ? "true" : undefined}
              className={`relative overflow-hidden rounded-full border px-3.5 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                selectedCategory === "all"
                  ? "ui-edge-light border-transparent text-[var(--ui-action-text)] shadow-xs"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              }`}
            >
              {selectedCategory === "all" && (
                <motion.span
                  aria-hidden
                  layoutId={CLIENTS_INDUSTRY_FILTER_LAYOUT}
                  transition={MOTION_SPRINGS.snappy}
                  className="absolute inset-0 z-0 rounded-full bg-[var(--ui-action-bg)]"
                />
              )}
              <span className="relative z-10">Todos los rubros</span>
            </button>
            {categoriesPresent.map((cat) => {
              const catTokens = getIndustryPaletteTokens(cat);
              const isSelected = selectedCategory === cat;
              return (
                <span
                  key={cat}
                  className="keep-light inline-flex items-center rounded-full text-xs font-extrabold"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    aria-pressed={isSelected}
                    {...(isSelected ? edgeLightProps() : {})}
                    data-open={isSelected ? "true" : undefined}
                    style={{
                      backgroundColor: catTokens.bg,
                      color: catTokens.textOnPastel,
                      borderColor: isSelected ? catTokens.accent : catTokens.motif,
                    }}
                    className={`relative overflow-hidden rounded-full border pl-3 pr-2.5 py-1.5 inline-flex items-center gap-1.5 cursor-pointer transition-opacity ${
                      isSelected
                        ? "ring-2 ring-inset ring-current/15 shadow-xs"
                        : "opacity-85 hover:opacity-100"
                    }`}
                  >
                    {isSelected ? (
                      <motion.span
                        layoutId={CLIENTS_INDUSTRY_FILTER_LAYOUT}
                        transition={MOTION_SPRINGS.snappy}
                        className="absolute inset-0 rounded-full"
                        style={{ backgroundColor: catTokens.bg }}
                      />
                    ) : (
                      <span
                        aria-hidden
                        className="absolute inset-0 rounded-full"
                        style={{ backgroundColor: catTokens.bg }}
                      />
                    )}
                    <span
                      className="relative z-10 w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: catTokens.accent }}
                    />
                    <span className="relative z-10">{cat}</span>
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
                      className="pr-2.5 py-1.5 text-[#7C2D12] hover:opacity-80 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </span>
              );
            })}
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
                  className="rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] px-3 py-1.5 text-xs focus:outline-none focus:border-[#141413] w-full max-w-64"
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
              {members.filter((member) => currentUser?.appRole === "admin" || member.id === currentUser?.id).map((member) => {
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

      <div className="grid min-w-0 grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {visibleClients.map((client) => {
          const palette = getIndustryPaletteTokens(client.industryCategory);
          const bannerMedia = resolveClientBannerMedia(client, feedReelMap);
          const totalTasks = clientStatsById.taskTotal.get(client.id) ?? 0;
          const done = clientStatsById.taskDone.get(client.id) ?? 0;
          const pct = totalTasks > 0 ? Math.round((done / totalTasks) * 100) : 0;
          const clientMembers = client.memberIds
            .map((id) => clientStatsById.memberById.get(id))
            .filter((m): m is (typeof members)[number] => Boolean(m));
          const clientResourcesCount = clientStatsById.resourceCount.get(client.id) ?? 0;
          const activeServicesCount = (client.dossier.services ?? []).filter(
            (s) => s.active
          ).length;

          return (
            <motion.article
              key={client.id}
              initial={false}
              style={{
                contentVisibility: "auto",
                containIntrinsicSize: "0 270px",
              }}
              className="rounded-[24px] ui-panel ui-card-interaction client-industry-card p-3.5 flex flex-col justify-between min-w-0"
            >
              <div>
                <div
                  className="pastel-surface relative h-28 rounded-[18px] p-3.5 flex flex-col justify-between"
                  style={{
                    background: `linear-gradient(135deg, ${palette.bg} 0%, ${palette.motif} 100%)`,
                  }}
                >
                  <ClientBannerBackground
                    media={bannerMedia}
                    palette={palette}
                    industryCategory={client.industryCategory}
                    variant="card"
                    roundedClass="rounded-[18px]"
                    seed={client.id}
                  />
                  <div className="relative z-10 flex items-start justify-between gap-2">
                    <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-bold text-[#141413]">
                      {client.nextMilestone}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isClientPrioritized(client.id) && (
                        <span className="hidden sm:inline rounded-full bg-[#141413]/90 px-2 py-0.5 text-[9px] font-bold text-[#FCE694]">
                          Priorizado
                        </span>
                      )}
                      <ClientPrioritizeToggle clientId={client.id} variant="card" className="relative z-20" />
                      <ProgressRing
                        percent={pct}
                        size={36}
                        strokeWidth={4}
                        color={palette.accent}
                        trackColor="rgba(255,255,255,0.65)"
                        showLabel
                      />
                    </div>
                  </div>
                  <div
                    className="relative z-20 flex items-center"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <DossierHeaderSelect
                      ariaLabel={`Cambiar rubro de ${client.name}`}
                      value={client.industryCategory}
                      maxWidthClass="max-w-[11rem]"
                      options={[
                        ...(!industryCategories.includes(client.industryCategory)
                          ? [{ value: client.industryCategory, label: client.industryCategory }]
                          : []),
                        ...industryCategories.map((cat) => ({ value: cat, label: cat })),
                      ]}
                      onChange={(nextVal) => {
                        const next = nextVal as IndustryCategory;
                        updateClientFields(client.id, {
                          industryCategory: next,
                          industry: next,
                          palette: getPaletteForIndustry(next),
                        });
                      }}
                    />
                  </div>
                </div>

                <div className="px-1.5 pt-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <ClientAvatar
                        name={client.name}
                        avatarUrl={client.dossier?.avatarUrl}
                        accent={palette.accent}
                        textColor={palette.textOnPastel}
                        size="sm"
                      />
                      <h2 className="font-editorial text-xl font-bold text-[#141413] truncate">
                        {client.name}
                      </h2>
                    </div>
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
                <div className="flex items-center gap-2 min-w-0">
                  <AvatarStack members={clientMembers} max={3} size="xs" />
                  <span className="text-[11px] font-semibold text-[#5C5A55] tabular-nums truncate">
                    {totalTasks}t · {clientResourcesCount}r
                    {activeServicesCount > 0 ? ` · ${activeServicesCount}s` : ""}
                  </span>
                </div>

                {client.archivedAt ? (
                  <span className="inline-flex items-center gap-2">
                    <Link data-tour="dossier"
                      href={`/clients/${client.id}`}
                      prefetch={false}
                      onPointerEnter={() => warmDossier(client.id)}
                      onTouchStart={() => warmDossier(client.id)}
                      className="text-[11px] font-bold text-[#5C5A55] underline"
                    >
                      Ficha
                    </Link>
                    {currentUser && client.memberIds.includes(currentUser.id) && <button
                      type="button"
                      onClick={() => void restoreClient(client.id)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#141413] text-white px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                    >
                      Reactivar
                    </button>}
                  </span>
                ) : (
                  <div className="inline-flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPdfClientId(client.id)}
                      title={`Generar informe PDF de ${client.name}`}
                      className="keep-light inline-flex items-center gap-1 rounded-full bg-[#FCE694] hover:bg-[#EED06B] text-[#452E04] px-2.5 py-1.5 text-[11px] font-bold cursor-pointer transition-colors"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      <span>PDF</span>
                    </button>
                    <Link data-tour="dossier"
                      href={`/clients/${client.id}`}
                      prefetch={false}
                      onPointerEnter={() => warmDossier(client.id)}
                      onTouchStart={() => warmDossier(client.id)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#141413] text-white px-3 py-1.5 text-xs font-bold hover:bg-[#2A2A28] transition-colors"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>Ficha 360°</span>
                    </Link>
                  </div>
                )}
              </div>
            </motion.article>
          );
        })}
      </div>

      {hasMoreClients && (
        <div ref={clientsSentinelRef} className="flex justify-center py-3">
          <button
            type="button"
            onClick={() =>
              setVisibleClientsCount((prev) =>
                Math.min(filteredClients.length, prev + CLIENTS_BATCH_STEP)
              )
            }
            className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-bold text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
          >
            Mostrar más clientes ({filteredClients.length - visibleClients.length} restantes)
          </button>
        </div>
      )}
    </RevealStack>

      {metaSync?.isFlavorAdmin && (
        <>
          <ConnectMetaModal
            open={showConnectMeta}
            onClose={() => setShowConnectMeta(false)}
            onChanged={() => {
              setMetaBadgeVersion((v) => v + 1);
              void metaSync?.refreshLinkedCount();
            }}
          />
          <ImportMetaClientsModal
            open={showImportMeta}
            onClose={() => setShowImportMeta(false)}
          />
        </>
      )}

      <MonthlyReportModal
        open={Boolean(pdfClientId)}
        onClose={() => setPdfClientId(null)}
        initialClientId={pdfClientId ?? "all"}
        clients={clients.filter((c) => !c.archivedAt || c.id === pdfClientId)}
        monthLabel={
          [
            "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
            "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
          ][new Date().getMonth()]
        }
        year={new Date().getFullYear()}
        allMonthTasks={tasks}
      />
    </>
  );
}
