"use client";
import { useViewedClients } from "@/lib/useViewedClients";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Archive,
  ArrowLeft,
  Check,
  FileDown,
  FolderPlus,
  Globe,
  History,
  MessageSquareText,
  MoreHorizontal,
  FileText,
  Pencil,
  RotateCcw,
  Settings2,
  BrainCircuit,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { MonthlyReportModal } from "@/components/planner/MonthlyReportModal";
import { openAiPromptDrawer } from "@/lib/ai/aiDrawerEvents";
import { useAppStore } from "@/lib/store";
import { patchLastView, usePersistView } from "@/lib/viewCache";
import { getSupabaseClient } from "@/lib/supabase/client";
import { ensureRealtimeAuth } from "@/lib/supabase/teamRealtime";
import { getIndustryPaletteTokens, getPaletteForIndustry } from "@/lib/types";
import { isMetaCampaignCompleted } from "@/lib/meta/campaignDeliveryFilters";
import { ClientAvatar } from "@/components/clients/ClientAvatar";
import { ClientBannerBackground } from "@/components/clients/ClientBannerBackground";
import { resolveClientBannerMedia } from "@/lib/clients/clientBannerMedia";
import { useClientBannerReels } from "@/lib/clients/useClientBannerReels";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import { useWorkspacePresence } from "@/lib/supabase/useWorkspacePresence";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";
import { ClientDossierSidebar } from "./ClientDossierSidebar";
import { ClientDossierSummaryTab } from "./ClientDossierSummaryTab";
import { ClientDossierMarketingTab } from "./ClientDossierMarketingTab";
import { ClientDossierWebTab } from "./ClientDossierWebTab";
import { ClientDossierCustomTab } from "./ClientDossierCustomTab";
import { ClientDossierActivityTab } from "./ClientDossierActivityTab";
import { ClientCustomTabsManagerModal } from "./ClientCustomTabsManagerModal";
import { ClientExportModal } from "./ClientExportModal";
import { ClientMessageTemplatesPanel } from "./ClientMessageTemplatesPanel";
import { MetaMessageTemplatesSection } from "./MetaMessageTemplatesSection";
import { ClientPrioritizeToggle } from "@/components/clients/ClientPrioritizeToggle";
import { DossierHeaderSelect } from "@/components/clients/DossierHeaderSelect";
import { edgeLightProps } from "@/components/ui/EdgeLight";

const makeId = (prefix: string) =>
  `${prefix}_${typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10)}`;

const MONTH_LABELS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

type CoreTabId = "summary" | "marketing" | "web" | "templates" | "activity";
type TabId = CoreTabId | string;

/** Mapea IDs de solapas legadas guardadas en viewCache a la nueva estructura simplificada. */
function normalizeSavedTab(raw: string | undefined, customTabIds: string[]): TabId {
  if (!raw) return "summary";
  if (
    raw === "summary" ||
    raw === "marketing" ||
    raw === "web" ||
    raw === "templates" ||
    raw === "activity"
  ) {
    return raw;
  }
  if (customTabIds.includes(raw)) return raw;
  if (raw === "contact" || raw === "services" || raw === "strategy") return "summary";
  if (raw === "ads") return "marketing";
  if (raw === "changelog" || raw === "monthly_history" || raw === "history" || raw === "local") {
    return "activity";
  }
  return "summary";
}

/**
 * Ficha 360° editorial de un cliente (/clients/[id]):
 * - Modo lectura limpio por defecto + botón único "Editar / Listo" arriba a la derecha.
 * - Solapas en 1 sola fila: Resumen & Protocolo, Marketing & Ads, Solapas libres y Historial & Archivos.
 * - Columna lateral derecha fija con Notas rápidas y Diff unificado estilo Git.
 */
export function ClientDossierPage({ clientId }: { clientId: string }) {
  const {
    clients,
    clientNotes,
    tasks,
    updateClientFields,
    updateClientDossier,
    industryCategories,
    recordDossierHistory,
    currentUser,
    loadClientNotes,
    archiveClient,
    restoreClient,
    deleteClient,
    previewClientDelete,
    selectedFlavorId,
  } = useAppStore();

  const router = useRouter();
  const client = clients.find((c) => c.id === clientId);
  const feedReelMap = useClientBannerReels(selectedFlavorId);
  useViewedClients(selectedFlavorId,currentUser?.id,client?.archivedAt ? undefined : client?.id);
  const activeClientsList = useMemo(
    () => clients.filter((c) => !c.archivedAt).sort((a, b) => a.name.localeCompare(b.name)),
    [clients]
  );

  const [activeTab, setActiveTab] = useState<TabId>("summary");
  const [isEditing, setIsEditing] = useState(false);

  // Presencia en vivo por WebSocket (0 queries a Postgres)
  const dossierPeers = useWorkspacePresence({
    flavorId: selectedFlavorId,
    room: `dossier:${clientId}`,
    currentUser,
    state: { clientId, editing: isEditing },
  });
  const editingPeer = dossierPeers.find((p) => p.editing) ?? null;
  const [historyVersion, setHistoryVersion] = useState(0);
  const [showNewTabInput, setShowNewTabInput] = useState(false);
  const [showTabsManager, setShowTabsManager] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [newTabTitle, setNewTabTitle] = useState("");
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  const [archiveOpen, setArchiveOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [pdfPeriod, setPdfPeriod] = useState<{ year: number; month: number } | null>(null);
  const [typedName, setTypedName] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [counts, setCounts] = useState<{
    chats: number;
    messages: number;
    tasks: number;
    notes: number;
    resources: number;
  } | null>(null);

  const customTabs = useMemo(
    () => client?.dossier?.customTabs ?? [],
    [client?.dossier?.customTabs],
  );
  const customTabIds = useMemo(() => customTabs.map((t) => t.id), [customTabs]);

  const dossierSnapshot = useMemo(() => ({ [clientId]: activeTab }), [clientId, activeTab]);
  usePersistView(
    selectedFlavorId,
    "dossierTab",
    dossierSnapshot,
    (saved) => {
      const normalized = normalizeSavedTab(saved.dossierTab?.[clientId], customTabIds);
      setActiveTab(normalized);
    },
    clientId
  );

  // Recuerda esta ficha 360° como activa para esta agencia
  useEffect(() => {
    if (!selectedFlavorId || !clientId) return;
    patchLastView(selectedFlavorId, "clients", { activeClientId: clientId });
  }, [selectedFlavorId, clientId]);

  // Realtime para notas del cliente
  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    let stop = () => {};
    let cancelled = false;
    void (async () => {
      await loadClientNotes(clientId);
      await ensureRealtimeAuth(supabase);
      if (cancelled) return;
      const topic = `notes:${clientId}`;
      for (const existing of supabase.getChannels()) {
        if (existing.topic === `realtime:${topic}`) supabase.removeChannel(existing);
      }
      const channel = supabase.channel(topic);
      channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "client_saved_messages",
          filter: `client_id=eq.${clientId}`,
        },
        () => {
          void loadClientNotes(clientId);
        }
      );
      channel.subscribe();
      stop = () => {
        void supabase.removeChannel(channel);
      };
    })();
    return () => {
      cancelled = true;
      stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId]);

  if (!client) {
    return (
      <div className="rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-8 text-center space-y-3">
        <p className="font-editorial text-xl font-bold text-[var(--text-primary)]">
          Cliente no encontrado
        </p>
        <Link
          href="/clients"
          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-primary)] text-white px-4 py-2 text-xs font-bold"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Volver a Clientes
        </Link>
      </div>
    );
  }

  const palette = getIndustryPaletteTokens(client.industryCategory);
  const bannerMedia = resolveClientBannerMedia(client, feedReelMap);
  const dossier = client.dossier;
  const clientTasks = tasks.filter((t) => t.clientId === client.id);
  const clientTasksCount = clientTasks.length;
  const activeServicesCount = (dossier.services ?? []).filter((s) => s.active !== false).length;
  const activeCampaignsCount = (dossier.activeCampaigns ?? []).filter(
    (c) => c.status === "activa" && !isMetaCampaignCompleted(c)
  ).length;
  const activeCustomTab = customTabs.find((t) => t.id === activeTab);

  const activeTabLabel =
    activeTab === "summary"
      ? "Resumen & Radar"
      : activeTab === "marketing"
        ? "Marketing & Ads"
        : activeTab === "templates"
          ? "Plantillas"
          : activeTab === "activity"
            ? "Historial & Archivos"
            : activeCustomTab?.title ?? "Solapa";

  const handleRecordDiff = (
    sectionLabel: string,
    prevText: string,
    nextText: string
  ) => {
    recordDossierHistory(client.id, sectionLabel, prevText, nextText);
    window.setTimeout(() => setHistoryVersion((v) => v + 1), 350);
  };

  const handleAddCustomTab = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTabTitle.trim()) return;
    const id = makeId("tab");
    updateClientDossier(client.id, {
      ...dossier,
      customTabs: [...customTabs, { id, title: newTabTitle.trim(), content: "" }],
    });
    setNewTabTitle("");
    setShowNewTabInput(false);
    setActiveTab(id);
    setIsEditing(true);
  };

  const handleOpenDelete = async () => {
    setMoreMenuOpen(false);
    setTypedName("");
    setDeleteError("");
    setDeleteOpen(true);
    const preview = await previewClientDelete(client.id);
    setCounts(preview);
  };

  const handleConfirmDelete = async () => {
    setDeleteError("");
    const err = await deleteClient(client.id);
    if (err) {
      setDeleteError(err);
      return;
    }
    if (selectedFlavorId) {
      patchLastView(selectedFlavorId, "clients", { activeClientId: null });
    }
    setDeleteOpen(false);
    router.push("/clients");
  };

  return (
    <div className="space-y-4">
      {/* Cabecera compacta editorial con motivo y gradiente de rubro */}
      <header
        className="pastel-surface relative rounded-[24px] px-5 py-4 border border-black/8 flex flex-wrap items-center justify-between gap-3 shadow-xs"
        style={{
          background: `linear-gradient(135deg, ${palette.bg} 0%, ${palette.motif} 100%)`,
          color: palette.textOnPastel,
        }}
      >
        <ClientBannerBackground
          media={bannerMedia}
          palette={palette}
          industryCategory={client.industryCategory}
          variant="dossier"
          roundedClass="rounded-[24px]"
          seed={client.id}
        />
        <div className="relative z-20 space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/clients"
              onClick={() => {
                if (selectedFlavorId) {
                  patchLastView(selectedFlavorId, "clients", { activeClientId: null });
                }
              }}
              className="inline-flex items-center gap-1 text-xs font-bold opacity-75 hover:opacity-100"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Clientes
            </Link>
            <span className="text-xs opacity-40">/</span>

            <DossierHeaderSelect
              ariaLabel="Cambiar de cliente"
              value={client.id}
              maxWidthClass="max-w-[11rem] sm:max-w-[13rem]"
              options={activeClientsList.map((c) => ({ value: c.id, label: c.name }))}
              onChange={(nextId) => {
                if (nextId && nextId !== client.id) router.push(`/clients/${nextId}`);
              }}
            />

            <ClientPrioritizeToggle clientId={client.id} variant="header" />

            <DossierHeaderSelect
              ariaLabel={`Cambiar rubro de ${client.name}`}
              value={client.industryCategory}
              maxWidthClass="max-w-[10rem] sm:max-w-[12rem]"
              options={[
                ...(!industryCategories.includes(client.industryCategory)
                  ? [{ value: client.industryCategory, label: client.industryCategory }]
                  : []),
                ...industryCategories.map((cat) => ({ value: cat, label: cat })),
              ]}
              onChange={(next) => {
                updateClientFields(client.id, {
                  industryCategory: next,
                  industry: next,
                  palette: getPaletteForIndustry(next),
                });
              }}
            />

            {client.archivedAt && (
              <span className="rounded-full bg-amber-900/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase">
                Archivado
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <ClientAvatar
              name={client.name}
              avatarUrl={dossier.avatarUrl}
              accent={palette.accent}
              textColor={palette.textOnPastel}
              size="lg"
            />
            <div className="min-w-0">
              <h1 className="font-editorial text-2xl md:text-3xl font-bold leading-tight truncate">
                {client.name}
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold opacity-85">
                <span>{clientTasksCount} tareas</span>
                <span>·</span>
                <span>{activeServicesCount} servicios</span>
                {activeCampaignsCount > 0 && (
                  <>
                    <span>·</span>
                    <span>{activeCampaignsCount} campañas activas</span>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Acciones principales (Editar único, PDF y menú secundario) */}
        <div className="relative z-10 flex items-center gap-2">
          {dossierPeers.length > 0 && (
            <span
              title={`En esta ficha ahora: ${dossierPeers.map((p) => (p.editing ? `${p.name} (editando)` : p.name)).join(", ")}`}
              className="keep-light inline-flex items-center gap-1.5 rounded-full bg-white/85 border border-black/10 px-2.5 py-1 text-[11px] font-bold text-[#141413]"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                  editingPeer ? "bg-amber-500" : "bg-emerald-500"
                }`}
              />
              <span className="flex -space-x-1.5">
                {dossierPeers.slice(0, 3).map((peer) => (
                  <ProfileAvatar
                    key={peer.userId}
                    icon={peer.icon}
                    color={peer.color}
                    avatarUrl={peer.avatarUrl}
                    size="xs"
                  />
                ))}
              </span>
              <span className="hidden md:inline">
                {editingPeer
                  ? `Editando: ${editingPeer.name}`
                  : dossierPeers.length === 1
                    ? dossierPeers[0].name
                    : `${dossierPeers.length} viendo`}
              </span>
            </span>
          )}
          <button
            type="button"
            onClick={() => setIsEditing((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold shadow-xs transition-all cursor-pointer ${
              isEditing
                ? "bg-emerald-600 text-white hover:bg-emerald-700"
                : "keep-light bg-[#141413] text-white hover:opacity-90"
            }`}
          >
            {isEditing ? (
              <>
                <Check className="w-3.5 h-3.5" /> Listo
              </>
            ) : (
              <>
                <Pencil className="w-3.5 h-3.5" /> Editar
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              openAiPromptDrawer({
                scope: "client",
                clientId: client.id,
                preset:
                  activeTab === "marketing"
                    ? "pauta_diagnostico"
                    : activeTab === "templates"
                      ? "resumen_cliente"
                      : undefined,
              })
            }
            {...edgeLightProps<HTMLButtonElement>({ edgeColor: palette.accent })}
            className="keep-light ui-edge-light inline-flex items-center gap-1.5 rounded-full bg-white/85 hover:bg-white border border-black/10 px-3.5 py-2 text-xs font-bold text-[#141413] cursor-pointer transition-colors"
            title="Abrir Estudio de Prompts IA con el contexto de este cliente"
          >
            <BrainCircuit
              className="w-3.5 h-3.5"
              style={{ color: palette.accent }}
            />
            <span className="hidden sm:inline">Analizar en tu IA</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const now = new Date();
              setPdfPeriod({ year: now.getFullYear(), month: now.getMonth() });
            }}
            className="keep-light inline-flex items-center gap-1.5 rounded-full bg-white/85 hover:bg-white border border-black/10 px-3.5 py-2 text-xs font-bold text-[#141413] cursor-pointer transition-colors"
            title="Generar Informe PDF del cliente"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Informe PDF</span>
          </button>

          {currentUser && (client.memberIds ?? []).includes(currentUser.id) && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setMoreMenuOpen((v) => !v)}
                aria-label="Más acciones del cliente"
                className="keep-light inline-flex items-center justify-center rounded-full bg-white/80 hover:bg-white border border-black/10 w-8 h-8 text-[#141413] cursor-pointer"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
              {moreMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-48 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-xl p-1.5 z-30 text-[var(--text-primary)]">
                  {client.archivedAt ? (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        void restoreClient(client.id);
                      }}
                      className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold hover:bg-[var(--bg-canvas)] cursor-pointer text-left"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Restaurar cliente
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        setArchiveOpen(true);
                      }}
                      className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold hover:bg-[var(--bg-canvas)] cursor-pointer text-left"
                    >
                      <Archive className="w-3.5 h-3.5" /> Archivar cliente
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleOpenDelete()}
                    className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-500/10 cursor-pointer text-left"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Eliminar cliente
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      {editingPeer && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-200">
          <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
          <span>
            {editingPeer.name} está editando esta ficha en este momento. Coordinen antes de guardar cambios en el mismo bloque.
          </span>
        </div>
      )}

      {/* Barra de solapas en 1 sola línea limpia (estilo editorial con subrayado activo) */}
      <nav className="flex items-center gap-1 border-b border-[var(--border-subtle)] overflow-x-auto pb-0.5">
        {[
          { id: "summary" as TabId, label: "Resumen & Radar", icon: FileText },
          { id: "marketing" as TabId, label: "Marketing & Ads", icon: TrendingUp },
          { id: "web" as TabId, label: "Sitio web", icon: Globe },
          {
            id: "templates" as TabId,
            label: `Plantillas${(dossier.messageTemplates?.length ?? 0) > 0 ? ` (${dossier.messageTemplates?.length})` : ""}`,
            icon: MessageSquareText,
          },
          ...customTabs.map((t) => ({ id: t.id as TabId, label: t.title, icon: null })),
          { id: "activity" as TabId, label: "Historial & Archivos", icon: History },
        ].map((tab) => {
          const active = activeTab === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`relative shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-bold transition-colors cursor-pointer ${
                active
                  ? "text-[var(--text-primary)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              {Icon && <Icon className="w-3.5 h-3.5" />}
              <span>{tab.label}</span>
              {active && (
                <motion.span
                  layoutId="dossier-active-tab-bar"
                  transition={MOTION_SPRINGS.snappy}
                  className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-[var(--accent-primary)]"
                />
              )}
            </button>
          );
        })}

        {showNewTabInput ? (
          <form onSubmit={handleAddCustomTab} className="inline-flex items-center gap-1.5 pl-2">
            <input
              type="text"
              autoFocus
              value={newTabTitle}
              onChange={(e) => setNewTabTitle(e.target.value)}
              placeholder="Ej. Google Ads, Propiedades..."
              className="w-44 rounded-lg border border-[var(--accent-primary)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-primary)] focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-[var(--accent-primary)] text-white px-2.5 py-1 text-xs font-bold cursor-pointer"
            >
              Crear
            </button>
            <button
              type="button"
              onClick={() => {
                setShowNewTabInput(false);
                setNewTabTitle("");
              }}
              className="text-xs font-bold text-[var(--text-muted)] px-1 cursor-pointer"
            >
              ×
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setShowNewTabInput(true)}
            className="shrink-0 ml-1 inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] cursor-pointer transition-colors"
          >
            <FolderPlus className="w-3.5 h-3.5" /> Nueva solapa
          </button>
        )}

        <button
          type="button"
          onClick={() => setShowTabsManager(true)}
          title="Configurar, renombrar, reordenar o eliminar solapas personalizadas"
          className="shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-bold text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] cursor-pointer transition-colors"
        >
          <Settings2 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Solapas</span>
        </button>

        <button
          type="button"
          onClick={() => setShowExportModal(true)}
          title="Exportación selectiva del dossier en Markdown"
          className="shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-bold text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] cursor-pointer transition-colors"
        >
          <FileDown className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Exportar</span>
        </button>
      </nav>

      <ClientCustomTabsManagerModal
        open={showTabsManager}
        onClose={() => setShowTabsManager(false)}
        tabs={customTabs}
        onSaveTabs={(nextTabs) => {
          updateClientDossier(client.id, {
            ...client.dossier,
            customTabs: nextTabs,
          });
        }}
      />

      <ClientExportModal
        open={showExportModal}
        onClose={() => setShowExportModal(false)}
        client={client}
        notes={clientNotes.filter((n) => n.clientId === client.id)}
      />

      {/* Workspace 2 columnas: 70% contenido principal + 30% Notas & Git Diff */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <main className="xl:col-span-8 min-w-0">
          {activeTab === "summary" && (
            <ClientDossierSummaryTab
              client={client}
              isEditing={isEditing}
              authorName={currentUser?.name}
              onUpdateClientWebsite={(websiteUrl) =>
                updateClientFields(client.id, { websiteUrl })
              }
              onUpdateDossier={(next) => updateClientDossier(client.id, next)}
              onRecordDiff={handleRecordDiff}
            />
          )}

          {activeTab === "marketing" && (
            <ClientDossierMarketingTab
              client={client}
              isEditing={isEditing}
              authorName={currentUser?.name}
              isAppAdmin={currentUser?.appRole === "admin"}
              onUpdateDossier={(next) => updateClientDossier(client.id, next)}
            />
          )}

          {activeTab === "web" && (
            <ClientDossierWebTab
              client={client}
              canConnect={currentUser?.appRole === "admin"}
            />
          )}

          {activeTab === "templates" && (
            <div className="space-y-4">
              <MetaMessageTemplatesSection
                clientId={client.id}
                adTemplates={(dossier.activeCampaigns ?? []).flatMap((c) =>
                  (c.adSets ?? [])
                    .flatMap((s) => s.ads ?? [])
                    .filter((ad) => Boolean(ad.messageTemplate))
                    .map((ad) => ({
                      adName: ad.name,
                      template: ad.messageTemplate!,
                    })),
                )}
              />
              <ClientMessageTemplatesPanel
                templates={dossier.messageTemplates ?? []}
                clientName={client.name}
                campaignSuggestions={(dossier.activeCampaigns ?? []).map((c) => c.name)}
                isEditing={isEditing}
                onChange={(messageTemplates) =>
                  updateClientDossier(client.id, { ...dossier, messageTemplates })
                }
              />
            </div>
          )}

          {activeTab === "activity" && (
            <ClientDossierActivityTab
              client={client}
              clientTasks={clientTasks}
              isEditing={isEditing}
              authorName={currentUser?.name}
              onOpenPdfForPeriod={(year, month) => setPdfPeriod({ year, month })}
              onUpdateDossier={(next) => updateClientDossier(client.id, next)}
            />
          )}

          {activeCustomTab && (
            <ClientDossierCustomTab
              tab={activeCustomTab}
              isEditing={isEditing}
              authorName={currentUser?.name}
              onUpdateContent={(content) =>
                updateClientDossier(client.id, {
                  ...dossier,
                  customTabs: customTabs.map((t) =>
                    t.id === activeCustomTab.id ? { ...t, content } : t
                  ),
                })
              }
              onUpdateStructured={(structured) =>
                updateClientDossier(client.id, {
                  ...dossier,
                  customTabs: customTabs.map((t) =>
                    t.id === activeCustomTab.id ? { ...t, structured } : t
                  ),
                })
              }
              onRenameTab={(nextTitle) =>
                updateClientDossier(client.id, {
                  ...dossier,
                  customTabs: customTabs.map((t) =>
                    t.id === activeCustomTab.id ? { ...t, title: nextTitle } : t
                  ),
                })
              }
              onDeleteTab={() => {
                updateClientDossier(client.id, {
                  ...dossier,
                  customTabs: customTabs.filter((t) => t.id !== activeCustomTab.id),
                });
                setActiveTab("summary");
              }}
              onRecordDiff={(prevText, nextText) =>
                handleRecordDiff(activeCustomTab.title, prevText, nextText)
              }
            />
          )}
        </main>

        <div className="xl:col-span-4 xl:sticky xl:top-20 xl:self-start xl:h-[calc(100vh-6rem)] flex flex-col min-h-0">
          <ClientDossierSidebar
            clientId={client.id}
            activeTabId={activeTab}
            activeTabLabel={activeTabLabel}
            historyVersion={historyVersion}
          />
        </div>
      </div>

      {/* Modal Informe PDF */}
      {pdfPeriod && (
        <MonthlyReportModal
          open={Boolean(pdfPeriod)}
          onClose={() => setPdfPeriod(null)}
          clients={clients}
          initialClientId={client.id}
          monthLabel={MONTH_LABELS[pdfPeriod.month] ?? "Mes"}
          year={pdfPeriod.year}
          allMonthTasks={tasks.filter(
            (t) =>
              t.clientId === client.id &&
              (t.planYear ?? pdfPeriod.year) === pdfPeriod.year &&
              (t.planMonth ?? pdfPeriod.month) === pdfPeriod.month
          )}
        />
      )}

      {/* Modal Archivar cliente */}
      {archiveOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-6 space-y-4 shadow-2xl">
            <h2 className="font-editorial text-xl font-bold text-[var(--text-primary)]">
              ¿Archivar {client.name}?
            </h2>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              El cliente dejará de aparecer en la lista activa, pero se conservan intactos sus
              datos, historial, tareas y chats para poder restaurarlo cuando quieras.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setArchiveOpen(false)}
                className="rounded-xl px-4 py-2 text-xs font-bold text-[var(--text-secondary)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  setArchiveOpen(false);
                  void archiveClient(client.id);
                }}
                className="rounded-xl bg-amber-600 text-white px-4 py-2 text-xs font-bold cursor-pointer"
              >
                Archivar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Eliminar cliente con confirmación */}
      {deleteOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-6 space-y-4 shadow-2xl">
            <h2 className="font-editorial text-xl font-bold text-rose-600">
              Eliminar {client.name}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Esta acción borra permanentemente el cliente y sus registros asociados.
              {counts && (
                <>
                  {" "}
                  Se eliminarán{" "}
                  <strong>
                    {counts.tasks} tareas, {counts.chats} chats ({counts.messages} mensajes),{" "}
                    {counts.notes} notas y {counts.resources} recursos
                  </strong>
                  .
                </>
              )}
            </p>
            <div>
              <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                Escribí <strong>{client.name}</strong> para confirmar:
              </label>
              <input
                type="text"
                value={typedName}
                onChange={(e) => setTypedName(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)]"
              />
            </div>
            {deleteError && <p className="text-xs font-bold text-rose-500">{deleteError}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteOpen(false)}
                className="rounded-xl px-4 py-2 text-xs font-bold text-[var(--text-secondary)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={typedName.trim() !== client.name.trim()}
                onClick={() => void handleConfirmDelete()}
                className="rounded-xl bg-rose-600 text-white px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                Eliminar definitivamente
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
