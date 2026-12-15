"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Briefcase,
  Check,
  Copy,
  ExternalLink,
  FileDown,
  Folder,
  FolderPlus,
  Globe,
  History,
  Image as ImageIcon,
  Link2,
  MapPin,
  Megaphone,
  MessageCircle,
  MessageSquareText,
  Pencil,
  Phone,
  Plus,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { ClientDossierHistoryPanel } from "./ClientDossierHistoryPanel";
import { ClientDigitalLinksPanel } from "./ClientDigitalLinksPanel";
import { ClientServicesPanel } from "./ClientServicesPanel";
import { ClientHistoryPanel } from "./ClientHistoryPanel";
import { ClientBudgetIntegrationsPanel } from "./ClientBudgetIntegrationsPanel";
import { ClientAudiencesPanel } from "./ClientAudiencesPanel";
import { ClientMetaCampaignsPanel } from "./ClientMetaCampaignsPanel";
import { ClientMessageTemplatesPanel } from "./ClientMessageTemplatesPanel";
import { MonthlyReportModal } from "@/components/planner/MonthlyReportModal";
import { computeLineDiff, DossierTextEditor } from "./DossierTextEditor";
import { useAppStore } from "@/lib/store";
import { patchLastView, usePersistView } from "@/lib/viewCache";
import { getSupabaseClient } from "@/lib/supabase/client";
import { ensureRealtimeAuth } from "@/lib/supabase/teamRealtime";
import {
  AdsTrackingEntry,
  ClientCampaign,
  getIndustryPaletteTokens,
  getPaletteForIndustry,
} from "@/lib/types";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import {
  LocalClientAsset,
  deleteLocalAsset,
  readLocalAssets,
  saveLocalAsset,
} from "@/lib/localIndex";

const makeId = (prefix: string) =>
  `${prefix}_${typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10)}`;

type TabId = "contact" | "strategy" | "ads" | "changelog" | string;

/**
 * Vista completa 360° de un cliente en página dedicada (/clients/[id]).
 * Permite editar contactos, locales, protocolo, brief, Ads, changelog web
 * y crear solapas personalizadas adicionales (+ Nueva solapa).
 */
export function ClientDossierPage({ clientId }: { clientId: string }) {
  const {
    clients,
    tasks,
    members,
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
    activeFlavor,
  } = useAppStore();
  const fieldSnapshotRef = useRef<Record<string, string>>({});
  const client = clients.find((c) => c.id === clientId);
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<TabId>("contact");
  const [adsSubTab, setAdsSubTab] = useState<"campaigns" | "budget" | "audiences" | "log">("campaigns");
  const dossierSnapshot = useMemo(() => ({ [clientId]: activeTab }), [clientId, activeTab]);
  usePersistView(
    selectedFlavorId,
    "dossierTab",
    dossierSnapshot,
    (saved) => {
      const tab = saved.dossierTab?.[clientId];
      if (tab) setActiveTab(tab);
    },
    clientId
  );

  // Recuerda esta ficha 360° como activa para esta agencia (al cambiar de sección y volver a Clientes retoma acá).
  useEffect(() => {
    if (!selectedFlavorId || !clientId) return;
    patchLastView(selectedFlavorId, "clients", { activeClientId: clientId });
  }, [selectedFlavorId, clientId]);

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
  const [newTabTitle, setNewTabTitle] = useState("");
  const [showNewTabInput, setShowNewTabInput] = useState(false);

  // Formularios rápidos
  const [newPhoneLabel, setNewPhoneLabel] = useState("");
  const [newPhoneVal, setNewPhoneVal] = useState("");
  const [newPhoneEmail, setNewPhoneEmail] = useState("");
  const [editingContactId, setEditingContactId] = useState<string | null>(null);
  const [editContactLabel, setEditContactLabel] = useState("");
  const [editContactPhone, setEditContactPhone] = useState("");
  const [editContactEmail, setEditContactEmail] = useState("");
  const [newLocation, setNewLocation] = useState("");
  const [editingLocationIdx, setEditingLocationIdx] = useState<number | null>(null);
  const [editLocationVal, setEditLocationVal] = useState("");

  const [adChannel, setAdChannel] =
    useState<AdsTrackingEntry["channel"]>("Meta Ads");
  const [adSpend, setAdSpend] = useState("");
  const [adNotes, setAdNotes] = useState("");

  const [webVersion, setWebVersion] = useState("");
  const [webSummary, setWebSummary] = useState("");
  const [copiedLogId, setCopiedLogId] = useState<string | null>(null);
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [editLogVersion, setEditLogVersion] = useState("");
  const [editLogSummary, setEditLogSummary] = useState("");
  const [editingAdId, setEditingAdId] = useState<string | null>(null);
  const [editAdSpend, setEditAdSpend] = useState("");
  const [editAdNotes, setEditAdNotes] = useState("");

  // Inversión mensual + Campañas activas + Historial numérico de cambios
  const [budgetDraft, setBudgetDraft] = useState<string | null>(null);
  const [serviceFeeDraft, setServiceFeeDraft] = useState<string | null>(null);
  const currentBudgetValue = budgetDraft ?? client?.dossier.marketingBudget ?? "";
  const currentServiceFee = serviceFeeDraft ?? client?.dossier.serviceFee ?? "";
  const [campName, setCampName] = useState("");
  const [campChannel, setCampChannel] =
    useState<ClientCampaign["channel"]>("Meta Ads");
  const [campBudget, setCampBudget] = useState("");
  const [editingCampId, setEditingCampId] = useState<string | null>(null);
  const [editingCampBudget, setEditingCampBudget] = useState("");

  // Local Index: rutas de carpetas, links y capturas de pantalla (sin saturar Supabase DB)
  const [localAssets, setLocalAssets] = useState<LocalClientAsset[]>(() =>
    readLocalAssets(clientId)
  );
  const [assetKind, setAssetKind] = useState<"folder_path" | "link">(
    "folder_path"
  );
  const [assetLabel, setAssetLabel] = useState("");
  const [assetValue, setAssetValue] = useState("");

  const handleAddLocalAsset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetLabel.trim() || !assetValue.trim()) return;
    const saved = saveLocalAsset({
      clientId,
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
          clientId,
          kind: "screenshot",
          label: file.name,
          value: reader.result,
        });
        setLocalAssets((prev) => [saved, ...prev]);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteLocalAsset = (id: string) => {
    deleteLocalAsset(id);
    setLocalAssets((prev) => prev.filter((a) => a.id !== id));
  };

  if (!client) {
    return (
      <div className="rounded-[24px] bg-white border border-[#E6E2D8] p-8 text-center space-y-3">
        <p className="font-editorial text-xl font-bold">Cliente no encontrado</p>
        <Link
          href="/clients"
          className="inline-flex items-center gap-1.5 rounded-full bg-[#141413] text-white px-4 py-2 text-xs font-bold"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Volver a Clientes
        </Link>
      </div>
    );
  }

  const palette = getIndustryPaletteTokens(client.industryCategory);
  const dossier = client.dossier;
  const customTabs = dossier.customTabs ?? [];
  const clientTasksCount = tasks.filter((t) => t.clientId === client.id).length;

  const handleAddCustomTab = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTabTitle.trim()) return;
    const id = makeId("tab");
    updateClientDossier(client.id, {
      ...dossier,
      customTabs: [
        ...customTabs,
        { id, title: newTabTitle.trim(), content: "" },
      ],
    });
    setNewTabTitle("");
    setShowNewTabInput(false);
    setActiveTab(id);
  };

  const handleUpdateCustomTabContent = (tabId: string, content: string) => {
    updateClientDossier(client.id, {
      ...dossier,
      customTabs: customTabs.map((t) =>
        t.id === tabId ? { ...t, content } : t
      ),
    });
  };

  const handleDeleteCustomTab = (tabId: string) => {
    updateClientDossier(client.id, {
      ...dossier,
      customTabs: customTabs.filter((t) => t.id !== tabId),
    });
    if (activeTab === tabId) setActiveTab("contact");
  };

  const handleAddContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPhoneLabel.trim() || !newPhoneVal.trim()) return;
    updateClientDossier(client.id, {
      ...dossier,
      contacts: [
        ...dossier.contacts,
        {
          id: makeId("ct"),
          label: newPhoneLabel.trim(),
          phone: newPhoneVal.trim(),
          email: newPhoneEmail.trim() || undefined,
        },
      ],
    });
    setNewPhoneLabel("");
    setNewPhoneVal("");
    setNewPhoneEmail("");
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
          id: makeId("ad"),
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
          id: makeId("wc"),
          date: today,
          version: webVersion.trim() || "v1.x",
          summary: webSummary.replace(/\s+$/, ""),
          author: currentUser?.name ?? "Ian",
        },
        ...dossier.webChangelog,
      ],
    });
    setWebVersion("");
    setWebSummary("");
  };

  const handleDeleteChangelog = (logId: string) => {
    if (editingLogId === logId) setEditingLogId(null);
    updateClientDossier(client.id, {
      ...dossier,
      webChangelog: dossier.webChangelog.filter((entry) => entry.id !== logId),
    });
  };

  const handleSaveEditedChangelog = (logId: string) => {
    const cleaned = editLogSummary.replace(/\s+$/, "");
    if (!cleaned.trim()) return;
    const prevEntry = dossier.webChangelog.find((entry) => entry.id === logId);
    const modStamp = new Date().toLocaleString("es-AR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    const nextVersion = editLogVersion.trim() || prevEntry?.version || "v1.x";
    updateClientDossier(client.id, {
      ...dossier,
      webChangelog: dossier.webChangelog.map((entry) =>
        entry.id === logId
          ? {
              ...entry,
              // Preserva fecha y autor originales; guarda diff y fecha/autor de modificación
              version: nextVersion,
              previousSummary: entry.summary,
              summary: cleaned,
              updatedAt: modStamp,
              updatedBy: currentUser?.name ?? "Equipo",
            }
          : entry
      ),
    });
    if (prevEntry && prevEntry.summary !== cleaned) {
      recordDossierHistory(
        client.id,
        `Changelog Web (${nextVersion})`,
        prevEntry.summary,
        cleaned
      );
    }
    setEditingLogId(null);
  };

  const handleSaveEditedAdEntry = (entryId: string) => {
    if (!editAdNotes.trim()) return;
    const modStamp = new Date().toLocaleString("es-AR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    updateClientDossier(client.id, {
      ...dossier,
      adsTracking: dossier.adsTracking.map((entry) =>
        entry.id === entryId
          ? {
              ...entry,
              spend: editAdSpend.trim() || entry.spend,
              notes: editAdNotes.replace(/\s+$/, ""),
              updatedAt: modStamp,
              updatedBy: currentUser?.name ?? "Equipo",
            }
          : entry
      ),
    });
    setEditingAdId(null);
  };

  const handleDeleteAdEntry = (entryId: string) => {
    if (editingAdId === entryId) setEditingAdId(null);
    updateClientDossier(client.id, {
      ...dossier,
      adsTracking: dossier.adsTracking.filter((entry) => entry.id !== entryId),
    });
  };

  const handleSaveServiceFee = () => {
    const next = currentServiceFee.trim();
    const prev = (dossier.serviceFee ?? "").trim();
    if (next === prev) return;
    setServiceFeeDraft(null);
    const nowStr = new Date().toLocaleString("es-AR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    updateClientDossier(client.id, {
      ...dossier,
      serviceFee: next,
      budgetChangelog: [
        {
          id: makeId("bc"),
          target: `Servicio ${activeFlavor.agencyName}`,
          previousValue: prev || "Sin definir",
          newValue: next || "Sin definir",
          changedBy: currentUser?.name ?? "Ian",
          changedAt: nowStr,
        },
        ...(dossier.budgetChangelog ?? []),
      ],
    });
  };

  const handleSaveMonthlyBudget = () => {
    const next = currentBudgetValue.trim();
    const prev = dossier.marketingBudget.trim();
    if (!next || next === prev) return;
    setBudgetDraft(null);
    const nowStr = new Date().toLocaleString("es-AR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    updateClientDossier(client.id, {
      ...dossier,
      marketingBudget: next,
      budgetChangelog: [
        {
          id: makeId("bc"),
          target: "Inversión Mensual Total",
          previousValue: prev || "Sin definir",
          newValue: next,
          changedBy: currentUser?.name ?? "Ian",
          changedAt: nowStr,
        },
        ...(dossier.budgetChangelog ?? []),
      ],
    });
  };

  const handleAddCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    if (!campName.trim()) return;
    const nowStr = new Date().toLocaleString("es-AR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    const newCamp: ClientCampaign = {
      id: makeId("cmp"),
      name: campName.trim(),
      channel: campChannel,
      monthlyBudget: campBudget.trim() || "$0",
      status: "activa",
    };
    updateClientDossier(client.id, {
      ...dossier,
      activeCampaigns: [newCamp, ...(dossier.activeCampaigns ?? [])],
      budgetChangelog: [
        {
          id: makeId("bc"),
          target: `Campaña "${newCamp.name}"`,
          previousValue: "Nueva campaña",
          newValue: `${newCamp.monthlyBudget} / mes`,
          changedBy: currentUser?.name ?? "Ian",
          changedAt: nowStr,
        },
        ...(dossier.budgetChangelog ?? []),
      ],
    });
    setCampName("");
    setCampBudget("");
  };

  const handleSaveCampaignBudget = (camp: ClientCampaign) => {
    const nextVal = editingCampBudget.trim();
    setEditingCampId(null);
    if (!nextVal || nextVal === camp.monthlyBudget) return;
    const nowStr = new Date().toLocaleString("es-AR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    updateClientDossier(client.id, {
      ...dossier,
      activeCampaigns: (dossier.activeCampaigns ?? []).map((c) =>
        c.id === camp.id ? { ...c, monthlyBudget: nextVal } : c
      ),
      budgetChangelog: [
        {
          id: makeId("bc"),
          target: `Campaña "${camp.name}"`,
          previousValue: camp.monthlyBudget,
          newValue: nextVal,
          changedBy: currentUser?.name ?? "Ian",
          changedAt: nowStr,
        },
        ...(dossier.budgetChangelog ?? []),
      ],
    });
  };

  const handleToggleCampaignStatus = (camp: ClientCampaign) => {
    const nextStatus = camp.status === "activa" ? "pausada" : "activa";
    updateClientDossier(client.id, {
      ...dossier,
      activeCampaigns: (dossier.activeCampaigns ?? []).map((c) =>
        c.id === camp.id ? { ...c, status: nextStatus } : c
      ),
    });
  };

  const handleDeleteCampaign = (camp: ClientCampaign) => {
    const nowStr = new Date().toLocaleString("es-AR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    updateClientDossier(client.id, {
      ...dossier,
      activeCampaigns: (dossier.activeCampaigns ?? []).filter(
        (c) => c.id !== camp.id
      ),
      budgetChangelog: [
        {
          id: makeId("bc"),
          target: `Campaña "${camp.name}"`,
          previousValue: camp.monthlyBudget,
          newValue: "Eliminada",
          changedBy: currentUser?.name ?? "Ian",
          changedAt: nowStr,
        },
        ...(dossier.budgetChangelog ?? []),
      ],
    });
  };

  const activeCustomTab = customTabs.find((t) => t.id === activeTab);

  return (
    <div className="space-y-5">
      {/* Breadcrumb + Header amplio */}
      <div
        className="pastel-surface rounded-[26px] p-5 md:p-6 border border-black/5 flex flex-wrap items-center justify-between gap-4"
        style={{ backgroundColor: palette.bg, color: palette.textOnPastel }}
      >
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <Link
              href="/clients"
              onClick={() => {
                if (selectedFlavorId) {
                  patchLastView(selectedFlavorId, "clients", { activeClientId: null });
                }
              }}
              className="inline-flex items-center gap-1.5 text-xs font-bold opacity-75 hover:opacity-100"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Clientes
            </Link>
            <span className="text-xs opacity-50">/</span>
            <select
              aria-label={`Cambiar rubro de ${client.name}`}
              title="Cambiar rubro del cliente"
              value={client.industryCategory}
              onChange={(e) => {
                const next = e.target.value;
                updateClientFields(client.id, {
                  industryCategory: next,
                  industry: next,
                  palette: getPaletteForIndustry(next),
                });
              }}
              className="keep-light rounded-full bg-white/80 hover:bg-white border border-black/10 px-2.5 py-0.5 text-[11px] font-bold text-[#141413] focus:outline-none focus:border-[#141413] cursor-pointer transition-colors"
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
          <h1 className="font-editorial text-2xl md:text-4xl font-bold leading-tight">
            {client.name}
          </h1>
          <p className="text-xs md:text-sm opacity-85 mt-1 max-w-2xl">
            {client.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {client.websiteUrl && (
            <a
              href={client.websiteUrl}
              target="_blank"
              rel="noreferrer"
              title={`Visitar ${client.websiteUrl}`}
              className="keep-light inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3.5 py-1.5 text-xs font-bold text-[#141413] hover:bg-white transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#3B82F6]" />
              <span>Sitio Web</span>
            </a>
          )}
          <button
            type="button"
            onClick={() =>
              setPdfPeriod({
                year: new Date().getFullYear(),
                month: new Date().getMonth(),
              })
            }
            className="keep-light inline-flex items-center gap-1.5 rounded-full bg-[#FCE694] hover:bg-[#EED06B] text-[#452E04] px-3.5 py-1.5 text-xs font-bold cursor-pointer transition-colors"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>Informe PDF</span>
          </button>
          <span className="keep-light rounded-full bg-white/85 px-3.5 py-1.5 text-xs font-bold text-[#141413]">
            {client.nextMilestone}
          </span>
          <span className="rounded-full bg-[#141413] text-white px-3.5 py-1.5 text-xs font-bold tabular-nums">
            {clientTasksCount} tareas
          </span>
          {client.archivedAt ? (
            <button
              type="button"
              onClick={() => void restoreClient(client.id)}
              className="keep-light rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-[#141413] cursor-pointer"
            >
              Reactivar
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setArchiveOpen(true)}
              className="keep-light rounded-full bg-white/90 px-3.5 py-1.5 text-xs font-bold text-[#141413] cursor-pointer"
            >
              Archivar
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setDeleteOpen(true);
              setTypedName("");
              setDeleteError("");
              setCounts(null);
              void previewClientDelete(client.id).then(setCounts);
            }}
            className="keep-light rounded-full bg-[#7C2D12] px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
          >
            Eliminar
          </button>
        </div>
      </div>

      <div className="rounded-[22px] bg-white border border-[#E6E2D8] p-4 space-y-2">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#9A968E]">
          Integrantes asignados
        </p>
        <div className="flex flex-wrap gap-2">
          {members.map((member) => {
            const checked = client.memberIds.includes(member.id) || member.id === currentUser?.id;
            return (
              <label key={member.id} className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF8F3] border border-[#E6E2D8] px-2.5 py-1 text-[11px] font-semibold">
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={member.id === currentUser?.id}
                  onChange={() => {
                    const next = new Set(client.memberIds);
                    if (currentUser?.id) next.add(currentUser.id);
                    if (next.has(member.id)) next.delete(member.id);
                    else next.add(member.id);
                    updateClientFields(client.id, { memberIds: [...next] });
                  }}
                />
                {member.name}
              </label>
            );
          })}
        </div>
      </div>

      {archiveOpen && (
        <div className="rounded-[22px] bg-white border border-[#E6E2D8] p-4 space-y-3">
          <p className="text-sm font-bold text-[#141413]">¿Archivar {client.name}?</p>
          <p className="text-xs text-[#5C5A55]">
            Se oculta de la lista, los menús, el tablero y el chat. Sus chats quedan archivados y las tareas abiertas dejan de verse. No se borra nada.
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setArchiveOpen(false)} className="rounded-full border border-[#E6E2D8] px-3 py-1.5 text-xs font-bold cursor-pointer">
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => {
                setArchiveOpen(false);
                void archiveClient(client.id);
              }}
              className="rounded-full bg-[#141413] text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
            >
              Archivar
            </button>
          </div>
        </div>
      )}

      {deleteOpen && (
        <div className="rounded-[22px] bg-white border border-[#F0C7B8] p-4 space-y-3">
          <p className="text-sm font-bold text-[#7C2D12]">Eliminar {client.name} para siempre</p>
          <p className="text-xs text-[#5C5A55]">
            Se borran {counts ? `${counts.chats} chats, ${counts.messages} mensajes, ${counts.tasks} tareas, ${counts.notes} notas y ${counts.resources} recursos` : "sus chats, mensajes, notas, tareas y recursos"}. No se puede deshacer.
          </p>
          <label className="block text-[11px] font-bold text-[#5C5A55]">
            Escribí el nombre del cliente para confirmar
            <input
              value={typedName}
              onChange={(event) => setTypedName(event.target.value)}
              className="mt-1 w-full rounded-xl border border-[#E6E2D8] px-3 py-2 text-sm"
            />
          </label>
          {deleteError && <p className="text-xs font-semibold text-[#7C2D12]">{deleteError}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => setDeleteOpen(false)} className="rounded-full border border-[#E6E2D8] px-3 py-1.5 text-xs font-bold cursor-pointer">
              Cancelar
            </button>
            <button
              type="button"
              disabled={typedName.trim() !== client.name}
              onClick={() => {
                void deleteClient(client.id).then((error) => {
                  if (error) {
                    setDeleteError(error);
                    return;
                  }
                  if (selectedFlavorId) {
                    patchLastView(selectedFlavorId, "clients", { activeClientId: null });
                  }
                  router.push("/clients");
                });
              }}
              className="rounded-full bg-[#7C2D12] text-white px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-40"
            >
              Sí, eliminar
            </button>
          </div>
        </div>
      )}

      {/* Barra de Solapas + "+ Nueva solapa" */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E6E2D8] pb-3">
        {[
          { id: "contact", label: "Contactos & Protocolo", Icon: Phone },
          {
            id: "services",
            label: `Servicios (${(dossier.services ?? []).filter((s) => s.active).length})`,
            Icon: Briefcase,
          },
          { id: "strategy", label: "Brief, Promos & Presupuesto", Icon: Megaphone },
          { id: "ads", label: "Meta Ads & Performance", Icon: TrendingUp },
          {
            id: "templates",
            label: `Plantillas (${(dossier.messageTemplates ?? []).filter((t) => t.active).length})`,
            Icon: MessageSquareText,
          },
          { id: "changelog", label: "Changelog Web", Icon: Globe },
          { id: "history", label: "Historial mensual", Icon: History },
          { id: "saved_notes", label: "Notas & Historial (Diff)", Icon: MessageCircle },
          { id: "local_assets", label: "Carpetas, Links & Capturas", Icon: Folder },
        ].map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`relative inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold cursor-pointer transition-colors ${
                active
                  ? "text-white"
                  : "bg-white border border-[#E6E2D8] text-[#5C5A55] hover:text-[#141413]"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="client-dossier-tab"
                  transition={MOTION_SPRINGS.snappy}
                  className="absolute inset-0 rounded-full bg-[#141413]"
                />
              )}
              <Icon className="w-3.5 h-3.5 relative z-10" />
              <span className="relative z-10">{label}</span>
            </button>
          );
        })}

        {/* Solapas personalizadas del cliente */}
        {customTabs.map((ct) => {
          const active = activeTab === ct.id;
          return (
            <button
              key={ct.id}
              type="button"
              onClick={() => setActiveTab(ct.id)}
              className={`relative inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold cursor-pointer transition-colors ${
                active
                  ? "text-white"
                  : "bg-white border border-[#E6E2D8] text-[#5C5A55] hover:text-[#141413]"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="client-dossier-tab"
                  transition={MOTION_SPRINGS.snappy}
                  className="absolute inset-0 rounded-full bg-[#141413]"
                />
              )}
              <span className="relative z-10">{ct.title}</span>
            </button>
          );
        })}

        {showNewTabInput ? (
          <form onSubmit={handleAddCustomTab} className="flex items-center gap-1.5">
            <input
              type="text"
              autoFocus
              value={newTabTitle}
              onChange={(e) => setNewTabTitle(e.target.value)}
              placeholder="Nombre solapa..."
              className="rounded-full bg-white border border-[#141413] px-3 py-1.5 text-xs focus:outline-none w-36"
            />
            <button
              type="submit"
              className="rounded-full bg-[#141413] text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
            >
              Crear
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setShowNewTabInput(true)}
            className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#9A968E] px-3.5 py-2 text-xs font-bold text-[#5C5A55] hover:border-[#141413] hover:text-[#141413] cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>Nueva solapa</span>
          </button>
        )}
      </div>

      {/* Contenido amplio */}
      {activeTab === "saved_notes" && (
        <ClientDossierHistoryPanel
          clientId={client.id}
          activeSection={activeTab}
        />
      )}

      {activeTab === "contact" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 rounded-[24px] bg-white border border-[#E6E2D8] p-5 space-y-4">
            <ClientDigitalLinksPanel
              client={client}
              dossier={dossier}
              onUpdateClientWebsite={(websiteUrl) =>
                updateClientFields(client.id, { websiteUrl })
              }
              onUpdateDossier={(next) => updateClientDossier(client.id, next)}
            />

            <div className="space-y-3 pt-3 border-t border-[#E6E2D8]">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#5C5A55]">
                Teléfonos y Contactos
              </h2>
            <div className="space-y-2">
              {dossier.contacts.map((ct) => {
                const isEditing = editingContactId === ct.id;
                return (
                  <div
                    key={ct.id}
                    className="rounded-2xl bg-[#FAF8F3] border border-[#E6E2D8] p-3 text-xs"
                  >
                    {isEditing ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          updateClientDossier(client.id, {
                            ...dossier,
                            contacts: dossier.contacts.map((item) =>
                              item.id === ct.id
                                ? {
                                    ...item,
                                    label: editContactLabel.trim() || "Contacto",
                                    phone: editContactPhone.trim(),
                                    email: editContactEmail.trim() || undefined,
                                  }
                                : item
                            ),
                          });
                          setEditingContactId(null);
                        }}
                        className="space-y-2"
                      >
                        <input
                          type="text"
                          value={editContactLabel}
                          onChange={(e) => setEditContactLabel(e.target.value)}
                          placeholder="Rol / Local"
                          className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="text"
                          value={editContactPhone}
                          onChange={(e) => setEditContactPhone(e.target.value)}
                          placeholder="Teléfono"
                          className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="email"
                          value={editContactEmail}
                          onChange={(e) => setEditContactEmail(e.target.value)}
                          placeholder="Email (opcional)"
                          className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-1.5 text-xs"
                        />
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingContactId(null)}
                            className="rounded-lg border border-[#E6E2D8] bg-white px-2.5 py-1 text-[11px] font-bold text-[#5C5A55] cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="submit"
                            className="rounded-lg bg-[#141413] text-white px-3 py-1 text-[11px] font-bold cursor-pointer"
                          >
                            Guardar
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-bold text-[#141413]">{ct.label}</p>
                          <p className="text-[#5C5A55] tabular-nums mt-0.5 break-words">{ct.phone}</p>
                          {ct.email && <p className="text-[#5C5A55] break-all">{ct.email}</p>}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            title="Editar contacto"
                            onClick={() => {
                              setEditingContactId(ct.id);
                              setEditContactLabel(ct.label);
                              setEditContactPhone(ct.phone);
                              setEditContactEmail(ct.email ?? "");
                            }}
                            className="p-1.5 rounded-lg bg-white border border-[#E6E2D8] hover:border-[#141413] text-[#5C5A55] hover:text-[#141413] cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            title="Eliminar contacto"
                            onClick={() =>
                              updateClientDossier(client.id, {
                                ...dossier,
                                contacts: dossier.contacts.filter((item) => item.id !== ct.id),
                              })
                            }
                            className="p-1.5 rounded-lg bg-white border border-[#E6E2D8] hover:border-[#EF4444] text-[#9A968E] hover:text-[#EF4444] cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <form onSubmit={handleAddContact} className="space-y-2 pt-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Rol / Local"
                  value={newPhoneLabel}
                  onChange={(e) => setNewPhoneLabel(e.target.value)}
                  className="w-1/3 rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="Teléfono"
                  value={newPhoneVal}
                  onChange={(e) => setNewPhoneVal(e.target.value)}
                  className="flex-1 rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs"
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="email"
                  placeholder="Email (opcional)"
                  value={newPhoneEmail}
                  onChange={(e) => setNewPhoneEmail(e.target.value)}
                  className="flex-1 rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="w-9 h-9 rounded-full bg-[#141413] text-white flex items-center justify-center cursor-pointer shrink-0"
                  title="Agregar contacto"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </form>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <div className="rounded-[24px] bg-white border border-[#E6E2D8] p-5 space-y-3">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#5C5A55] inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" /> Locales y Direcciones
              </h2>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {dossier.locations.map((loc, i) => {
                  const isEditing = editingLocationIdx === i;
                  return (
                    <li
                      key={i}
                      className="rounded-2xl bg-[#FAF8F3] border border-[#E6E2D8] px-3.5 py-2.5 font-medium"
                    >
                      {isEditing ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (!editLocationVal.trim()) return;
                            updateClientDossier(client.id, {
                              ...dossier,
                              locations: dossier.locations.map((item, idx) =>
                                idx === i ? editLocationVal.trim() : item
                              ),
                            });
                            setEditingLocationIdx(null);
                          }}
                          className="flex items-center gap-1.5"
                        >
                          <input
                            type="text"
                            autoFocus
                            value={editLocationVal}
                            onChange={(e) => setEditLocationVal(e.target.value)}
                            className="flex-1 min-w-0 rounded-lg bg-white border border-[#E6E2D8] px-2 py-1 text-xs"
                          />
                          <button
                            type="submit"
                            className="rounded-lg bg-[#141413] text-white px-2.5 py-1 text-[10px] font-bold cursor-pointer"
                          >
                            OK
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingLocationIdx(null)}
                            className="rounded-lg border border-[#E6E2D8] bg-white px-2 py-1 text-[10px] font-bold text-[#5C5A55] cursor-pointer"
                          >
                            ✕
                          </button>
                        </form>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <span className="min-w-0 break-words">{loc}</span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              title="Editar dirección"
                              onClick={() => {
                                setEditingLocationIdx(i);
                                setEditLocationVal(loc);
                              }}
                              className="p-1 rounded-md bg-white border border-[#E6E2D8] hover:border-[#141413] text-[#5C5A55] hover:text-[#141413] cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              title="Eliminar dirección"
                              onClick={() =>
                                updateClientDossier(client.id, {
                                  ...dossier,
                                  locations: dossier.locations.filter((_, idx) => idx !== i),
                                })
                              }
                              className="p-1 rounded-md bg-white border border-[#E6E2D8] hover:border-[#EF4444] text-[#9A968E] hover:text-[#EF4444] cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              <form onSubmit={handleAddLocation} className="flex gap-2">
                <input
                  type="text"
                  placeholder="Agregar nueva dirección de local..."
                  value={newLocation}
                  onChange={(e) => setNewLocation(e.target.value)}
                  className="flex-1 rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="rounded-full bg-[#141413] text-white px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  Agregar
                </button>
              </form>
            </div>

            <div className="rounded-[24px] bg-white border border-[#E6E2D8] p-5 space-y-2.5">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#5C5A55]">
                Protocolo de Respuestas
              </h2>
              <DossierTextEditor
                label="Protocolo de Respuestas"
                value={dossier.responseProtocol}
                minRows={5}
                authorName={currentUser?.name ?? "Equipo"}
                placeholder="Guía de respuestas frecuentes, tono de marca, derivaciones..."
                onFocus={() => {
                  fieldSnapshotRef.current.responseProtocol = dossier.responseProtocol;
                }}
                onBlur={() => {
                  const prev = fieldSnapshotRef.current.responseProtocol ?? "";
                  if (prev !== dossier.responseProtocol) {
                    recordDossierHistory(client.id, "Protocolo de Respuestas", prev, dossier.responseProtocol);
                  }
                }}
                onChange={(next) =>
                  updateClientDossier(client.id, {
                    ...dossier,
                    responseProtocol: next,
                  })
                }
              />
            </div>
          </div>
        </div>
      )}

      {activeTab === "strategy" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="rounded-[24px] bg-white border border-[#E6E2D8] p-5 space-y-2.5">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#5C5A55]">
              Brief Creativo
            </h2>
            <DossierTextEditor
              label="Brief Creativo"
              value={dossier.brief}
              minRows={6}
              authorName={currentUser?.name ?? "Equipo"}
              placeholder="Identidad, público objetivo, diferenciales y lineamientos creativos..."
              onFocus={() => {
                fieldSnapshotRef.current.brief = dossier.brief;
              }}
              onBlur={() => {
                const prev = fieldSnapshotRef.current.brief ?? "";
                if (prev !== dossier.brief) {
                  recordDossierHistory(client.id, "Brief Creativo", prev, dossier.brief);
                }
              }}
              onChange={(next) =>
                updateClientDossier(client.id, {
                  ...dossier,
                  brief: next,
                })
              }
            />
          </div>
          <div className="rounded-[24px] bg-white border border-[#E6E2D8] p-5 space-y-2.5">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#5C5A55]">
              Estrategia de Comunicación
            </h2>
            <DossierTextEditor
              label="Estrategia de Comunicación"
              value={dossier.communicationStrategy}
              minRows={6}
              authorName={currentUser?.name ?? "Equipo"}
              placeholder="Pilares de contenido, frecuencia, canales y objetivos trimestrales..."
              onFocus={() => {
                fieldSnapshotRef.current.communicationStrategy = dossier.communicationStrategy;
              }}
              onBlur={() => {
                const prev = fieldSnapshotRef.current.communicationStrategy ?? "";
                if (prev !== dossier.communicationStrategy) {
                  recordDossierHistory(
                    client.id,
                    "Estrategia de Comunicación",
                    prev,
                    dossier.communicationStrategy
                  );
                }
              }}
              onChange={(next) =>
                updateClientDossier(client.id, {
                  ...dossier,
                  communicationStrategy: next,
                })
              }
            />
          </div>
          <div className="rounded-[24px] bg-[#FCE694]/55 border border-[#EED06B] p-5 space-y-2.5">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#452E04]">
              Promociones Vigentes
            </h2>
            <DossierTextEditor
              label="Promociones Vigentes"
              value={dossier.activePromos}
              minRows={4}
              variant="pastel"
              authorName={currentUser?.name ?? "Equipo"}
              placeholder="Descuentos, cuotas sin interés, promos activas y vigencia..."
              onChange={(next) =>
                updateClientDossier(client.id, {
                  ...dossier,
                  activePromos: next,
                })
              }
            />
          </div>
          <div className="pastel-surface rounded-[24px] bg-[#C3D7F7]/65 border border-[#9FBCEB] p-5 space-y-4">
            <div className="space-y-2">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#102A54]">
                Inversión total del cliente
              </h2>
              <p className="text-[11px] text-[#102A54]/80">
                Lo que el cliente destina a pauta y producción. No es lo que cobra la agencia.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={currentBudgetValue}
                  onChange={(e) => setBudgetDraft(e.target.value)}
                  placeholder="Ej. $450.000 ARS / mes"
                  className="keep-light flex-1 rounded-xl bg-white/90 border border-black/10 px-3 py-2 text-sm font-bold text-[#141413]"
                />
                <button
                  type="button"
                  onClick={handleSaveMonthlyBudget}
                  className="rounded-xl bg-[#141413] text-white px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  Actualizar
                </button>
              </div>
            </div>
            <div className="space-y-2">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#102A54]">
                Valor del servicio · {activeFlavor.agencyName}
              </h2>
              <p className="text-[11px] text-[#102A54]/80">
                Lo que cobra la agencia a este cliente. Cada cuenta puede tener un fee distinto.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={currentServiceFee}
                  onChange={(e) => setServiceFeeDraft(e.target.value)}
                  placeholder="Ej. $180.000 ARS / mes"
                  className="keep-light flex-1 rounded-xl bg-white/90 border border-black/10 px-3 py-2 text-sm font-bold text-[#141413]"
                />
                <button
                  type="button"
                  onClick={handleSaveServiceFee}
                  className="rounded-xl bg-[#141413] text-white px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  Actualizar
                </button>
              </div>
            </div>
            <p className="text-[11px] text-[#102A54]/80">
              Cada cambio queda en el historial de la solapa Ads & Campañas y sale en el informe PDF.
            </p>
          </div>
        </div>
      )}

      {activeTab === "ads" && (
        <div className="space-y-4">
          {/* Sub-navegación limpia de Meta Ads & Performance */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-white border border-[#E6E2D8] p-1.5">
            {(
              [
                { id: "campaigns", label: `Campañas & Anuncios (${(dossier.activeCampaigns ?? []).length})` },
                { id: "budget", label: "Presupuesto, Integraciones & UTM" },
                { id: "audiences", label: `Públicos (${(dossier.audiences ?? []).length})` },
                { id: "log", label: `Registro & Cambios (${(dossier.adsTracking ?? []).length})` },
              ] as const
            ).map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => setAdsSubTab(sub.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                  adsSubTab === sub.id
                    ? "bg-[#141413] text-white"
                    : "text-[#5C5A55] hover:bg-[#FAF8F3] hover:text-[#141413]"
                }`}
              >
                {sub.label}
              </button>
            ))}
          </div>

          {adsSubTab === "campaigns" && (
            <ClientMetaCampaignsPanel
              campaigns={dossier.activeCampaigns ?? []}
              audiences={dossier.audiences ?? []}
              onChange={(nextCampaigns) => {
                updateClientDossier(client.id, {
                  ...dossier,
                  activeCampaigns: nextCampaigns,
                });
              }}
            />
          )}

          {adsSubTab === "budget" && (
            <ClientBudgetIntegrationsPanel
              budget={dossier.budget}
              legacyMarketingBudget={dossier.marketingBudget}
              integrations={dossier.integrations}
              trackingLinks={dossier.trackingLinks ?? []}
              onChangeBudget={(nextBudget) => {
                const formatted =
                  nextBudget.totalAmount != null && nextBudget.totalAmount > 0
                    ? `${nextBudget.currency} ${nextBudget.totalAmount.toLocaleString("es-AR")}`
                    : dossier.marketingBudget;
                updateClientDossier(client.id, {
                  ...dossier,
                  budget: nextBudget,
                  marketingBudget: formatted,
                });
              }}
              onChangeIntegrations={(nextIntegrations) => {
                updateClientDossier(client.id, {
                  ...dossier,
                  integrations: nextIntegrations,
                });
              }}
              onChangeTrackingLinks={(nextLinks) => {
                updateClientDossier(client.id, {
                  ...dossier,
                  trackingLinks: nextLinks,
                });
              }}
            />
          )}

          {adsSubTab === "audiences" && (
            <ClientAudiencesPanel
              audiences={dossier.audiences ?? []}
              onChange={(nextAudiences) => {
                updateClientDossier(client.id, {
                  ...dossier,
                  audiences: nextAudiences,
                });
              }}
            />
          )}

          {adsSubTab === "log" && (
          <div className="space-y-5">
          {/* Campañas Activas (Agregar, Editar presupuesto con diff histórico, Pausar, Eliminar) */}
          <div className="rounded-[24px] bg-white border border-[#E6E2D8] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#5C5A55]">
                Campañas Activas y Presupuesto Mensual
              </h2>
              <span className="text-xs font-bold text-[#141413]">
                Inversión: {dossier.marketingBudget || "Sin definir"} · Servicio: {dossier.serviceFee || "Sin definir"}
              </span>
            </div>

            <form
              onSubmit={handleAddCampaign}
              className="grid grid-cols-1 md:grid-cols-4 gap-2.5 items-end"
            >
              <input
                type="text"
                required
                placeholder="Nombre de campaña"
                value={campName}
                onChange={(e) => setCampName(e.target.value)}
                className="rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs"
              />
              <select
                value={campChannel}
                onChange={(e) =>
                  setCampChannel(e.target.value as ClientCampaign["channel"])
                }
                className="rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs"
              >
                <option value="Meta Ads">Meta Ads</option>
                <option value="Google Ads">Google Ads</option>
                <option value="Mailing">Mailing</option>
                <option value="YouTube">YouTube</option>
                <option value="TikTok Ads">TikTok Ads</option>
              </select>
              <input
                type="text"
                required
                placeholder="Presupuesto mensual (ej. $120.000)"
                value={campBudget}
                onChange={(e) => setCampBudget(e.target.value)}
                className="rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs font-mono"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#141413] text-white py-2 px-4 text-xs font-bold cursor-pointer"
              >
                + Añadir campaña
              </button>
            </form>

            <div className="space-y-2">
              {(dossier.activeCampaigns ?? []).map((camp) => (
                <div
                  key={camp.id}
                  className="rounded-xl bg-[var(--bg-canvas)] border border-[#E6E2D8] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleToggleCampaignStatus(camp)}
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase cursor-pointer ${
                        camp.status === "activa"
                          ? "bg-[#DCFCE7] text-[#14532D]"
                          : "bg-[#F2EFE9] text-[#5C5A55]"
                      }`}
                    >
                      {camp.status}
                    </button>
                    <span className="text-xs font-bold">{camp.name}</span>
                    <span className="rounded-md bg-white border border-[#E6E2D8] px-2 py-0.5 text-[10px] font-semibold text-[#5C5A55]">
                      {camp.channel}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {editingCampId === camp.id ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          autoFocus
                          value={editingCampBudget}
                          onChange={(e) => setEditingCampBudget(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") handleSaveCampaignBudget(camp);
                          }}
                          className="w-28 rounded-lg border border-[#141413] bg-white px-2 py-1 text-xs font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveCampaignBudget(camp)}
                          className="rounded-lg bg-[#141413] text-white px-2.5 py-1 text-[10px] font-bold cursor-pointer"
                        >
                          Guardar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCampId(camp.id);
                          setEditingCampBudget(camp.monthlyBudget);
                        }}
                        title="Clic para editar presupuesto (registra historial)"
                        className="rounded-lg bg-white border border-[#E6E2D8] hover:border-[#141413] px-2.5 py-1 text-xs font-extrabold font-mono cursor-pointer"
                      >
                        {camp.monthlyBudget} / mes
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDeleteCampaign(camp)}
                      title="Eliminar campaña"
                      className="text-[#9A968E] hover:text-[#EF4444] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Historial numérico de cambios de presupuesto */}
          <div className="rounded-[24px] bg-white border border-[#E6E2D8] p-5 space-y-3">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#5C5A55]">
              Histórico de Cambios de Presupuesto e Inversión
            </h2>
            {(dossier.budgetChangelog ?? []).length === 0 ? (
              <p className="text-xs text-[#9A968E]">
                Aún no se registraron modificaciones numéricas.
              </p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {(dossier.budgetChangelog ?? []).map((bc) => (
                  <div
                    key={bc.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--bg-canvas)] border border-[#E6E2D8] px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-bold">{bc.target}:</span>{" "}
                      <span className="line-through text-[#9A968E] font-mono">
                        {bc.previousValue}
                      </span>{" "}
                      <span className="font-bold text-[#22C55E]">→</span>{" "}
                      <span className="font-extrabold font-mono">
                        {bc.newValue}
                      </span>
                    </div>
                    <span className="text-[10px] text-[#5C5A55] font-mono">
                      {bc.changedBy} · {bc.changedAt}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={handleAddAd}
            className="rounded-[24px] bg-white border border-[#E6E2D8] p-4 grid grid-cols-1 md:grid-cols-5 gap-3 items-end"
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
                className="w-full rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs"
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
                className="w-full rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-[10px] font-bold text-[#5C5A55] mb-1">
                Notas / Resultados
              </label>
              <input
                type="text"
                required
                placeholder="CPL, ROAS, observaciones..."
                value={adNotes}
                onChange={(e) => setAdNotes(e.target.value)}
                className="w-full rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              className="rounded-full bg-[#141413] text-white py-2.5 px-4 text-xs font-bold cursor-pointer"
            >
              Anotar reporte
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {dossier.adsTracking.map((entry) => {
              const isEditing = editingAdId === entry.id;
              return (
                <div
                  key={entry.id}
                  className="rounded-[20px] bg-white border border-[#E6E2D8] p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#141413] text-white px-2.5 py-0.5 text-[10px] font-bold">
                        {entry.channel}
                      </span>
                      <span className="text-xs font-bold text-[#5C5A55]">
                        {entry.period}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {!isEditing && (
                        <span className="rounded-full bg-[#FAF8F3] px-2.5 py-0.5 text-xs font-extrabold tabular-nums">
                          {entry.spend}
                        </span>
                      )}
                      {!isEditing && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAdId(entry.id);
                            setEditAdSpend(entry.spend);
                            setEditAdNotes(entry.notes);
                          }}
                          title="Editar reporte"
                          className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] hover:border-[var(--text-primary)] px-2 py-1 text-[10px] font-bold text-[var(--text-primary)] cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Editar</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteAdEntry(entry.id)}
                        title="Eliminar reporte"
                        className="w-6 h-6 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] hover:bg-[#EF4444]/15 text-[#EF4444] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="space-y-2.5 pt-1">
                      <input
                        type="text"
                        value={editAdSpend}
                        onChange={(e) => setEditAdSpend(e.target.value)}
                        placeholder="Inversión (ej. $180.000)"
                        className="w-full rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-bold focus:outline-none focus:border-[var(--text-primary)]"
                      />
                      <DossierTextEditor
                        label={`Editar reporte ${entry.channel} (${entry.period})`}
                        value={editAdNotes}
                        originalValue={entry.notes}
                        onChange={setEditAdNotes}
                        minRows={3}
                        authorName={currentUser?.name ?? "Equipo"}
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingAdId(null)}
                          className="rounded-full border border-[var(--border-subtle)] px-3 py-1 text-xs font-bold text-[var(--text-secondary)] cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveEditedAdEntry(entry.id)}
                          disabled={!editAdNotes.trim()}
                          className="rounded-full bg-[#141413] text-white px-4 py-1 text-xs font-bold cursor-pointer disabled:opacity-40"
                        >
                          Guardar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <p className="text-sm text-[#141413] whitespace-pre-wrap break-words">
                        {entry.notes}
                      </p>
                      {entry.updatedAt && (
                        <p className="text-[10px] font-semibold text-[#9A968E] tabular-nums">
                          Modificado {entry.updatedAt}
                          {entry.updatedBy ? ` · por ${entry.updatedBy}` : ""}
                        </p>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
          </div>
          )}
        </div>
      )}

      {activeTab === "templates" && (
        <ClientMessageTemplatesPanel
          templates={dossier.messageTemplates ?? []}
          onChange={(nextTemplates) => {
            updateClientDossier(client.id, {
              ...dossier,
              messageTemplates: nextTemplates,
            });
          }}
        />
      )}

      {activeTab === "changelog" && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddChangelog}
            className="rounded-[24px] bg-white border border-[#E6E2D8] p-5 space-y-3"
          >
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="w-full sm:w-48">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#5C5A55] mb-1">
                  Versión
                </label>
                <input
                  type="text"
                  placeholder="Ej. v1.5.0"
                  value={webVersion}
                  onChange={(e) => setWebVersion(e.target.value)}
                  className="w-full rounded-xl bg-[var(--bg-canvas)] border border-[#E6E2D8] px-3 py-2 text-xs font-mono font-bold focus:outline-none focus:border-[#141413]"
                />
              </div>
              <button
                type="submit"
                disabled={!webSummary.trim()}
                className="rounded-full bg-[#141413] text-white py-2 px-5 text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                Registrar cambio
              </button>
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#5C5A55] mb-1.5">
                Cambio / Deploy / Mantenimiento (respeta sangrías, código y saltos de línea)
              </label>
              <DossierTextEditor
                label="Nuevo registro de Changelog Web"
                value={webSummary}
                onChange={setWebSummary}
                minRows={5}
                defaultMonospace
                authorName={currentUser?.name ?? "Equipo"}
                placeholder={"Pegá acá tu changelog o snippet con su formato original...\n  - Actualización de pasarela de pago\n  - Fix de SSL y caché"}
              />
            </div>
          </form>

          <div className="space-y-2.5">
            {dossier.webChangelog.map((log) => {
              const isEditing = editingLogId === log.id;
              return (
                <div
                  key={log.id}
                  className="rounded-[20px] bg-white border border-[#E6E2D8] p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {isEditing ? (
                        <input
                          type="text"
                          value={editLogVersion}
                          onChange={(e) => setEditLogVersion(e.target.value)}
                          placeholder="Versión"
                          className="w-28 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-2 py-0.5 text-[11px] font-mono font-bold focus:outline-none focus:border-[var(--text-primary)]"
                        />
                      ) : (
                        <span className="keep-light rounded-full bg-[#E5DEFF] text-[#4C1D95] px-2.5 py-0.5 text-[10px] font-extrabold font-mono">
                          {log.version}
                        </span>
                      )}
                      <span className="text-xs font-semibold text-[#5C5A55]">
                        por {log.author}
                      </span>
                      <span className="text-[11px] font-semibold text-[#9A968E] tabular-nums">
                        · {log.date}
                      </span>
                      {log.updatedAt && (
                        <span
                          title={`Última modificación por ${log.updatedBy ?? "Equipo"}`}
                          className="rounded-md bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)] tabular-nums"
                        >
                          Modificado {log.updatedAt}
                          {log.updatedBy ? ` · ${log.updatedBy}` : ""}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {!isEditing && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingLogId(log.id);
                            setEditLogVersion(log.version);
                            setEditLogSummary(log.summary);
                          }}
                          title="Editar registro (mantiene fecha original y guarda fecha de modificación)"
                          className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] hover:border-[var(--text-primary)] px-2 py-1 text-[10px] font-bold text-[var(--text-primary)] cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Editar</span>
                        </button>
                      )}
                      {!isEditing && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(log.summary);
                              setCopiedLogId(log.id);
                              window.setTimeout(() => {
                                setCopiedLogId((prev) => (prev === log.id ? null : prev));
                              }, 1600);
                            } catch {
                              // Ignorar
                            }
                          }}
                          title="Copiar changelog"
                          className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] hover:border-[var(--text-primary)] px-2 py-1 text-[10px] font-bold text-[var(--text-primary)] cursor-pointer"
                        >
                          {copiedLogId === log.id ? (
                            <>
                              <Check className="w-3 h-3 text-[#16A34A]" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copiar</span>
                            </>
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteChangelog(log.id)}
                        title="Eliminar registro"
                        className="w-6 h-6 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] hover:bg-[#EF4444]/15 text-[#EF4444] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="space-y-2.5 pt-1">
                      <DossierTextEditor
                        label={`Editar ${log.version} (${log.date})`}
                        value={editLogSummary}
                        originalValue={log.summary}
                        onChange={setEditLogSummary}
                        minRows={6}
                        defaultMonospace
                        authorName={currentUser?.name ?? "Equipo"}
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingLogId(null)}
                          className="rounded-full border border-[var(--border-subtle)] px-3.5 py-1.5 text-xs font-bold text-[var(--text-secondary)] cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleSaveEditedChangelog(log.id);
                          }}
                          disabled={!editLogSummary.trim()}
                          className="rounded-full bg-[#141413] text-white px-4 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-40"
                        >
                          Guardar cambios
                        </button>
                      </div>
                    </div>
                  ) : log.previousSummary && log.previousSummary !== log.summary ? (
                    <div
                      style={{ tabSize: 2 }}
                      className="font-mono text-[12.5px] leading-relaxed text-[var(--text-primary)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-xl p-3 overflow-x-auto space-y-0.5"
                    >
                      {computeLineDiff(log.previousSummary, log.summary).map((line, idx) => (
                        <div
                          key={`${log.id}-diff-${idx}`}
                          className={`whitespace-pre-wrap break-words rounded px-2 py-0.5 ${
                            line.kind === "added"
                              ? "bg-[#22C55E]/12 border-l-2 border-[#22C55E]"
                              : line.kind === "removed"
                                ? "bg-[#EF4444]/12 border-l-2 border-[#EF4444] opacity-80"
                                : ""
                          }`}
                        >
                          {line.kind !== "same" && (
                            <span
                              className={`select-none font-extrabold mr-1.5 ${
                                line.kind === "added" ? "text-[#16A34A]" : "text-[#EF4444]"
                              }`}
                            >
                              {line.kind === "added" ? "+" : "−"}
                            </span>
                          )}
                          {line.text || " "}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <pre
                      style={{ tabSize: 2 }}
                      className="whitespace-pre-wrap break-words font-mono text-[12.5px] leading-relaxed text-[var(--text-primary)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-xl p-3.5 overflow-x-auto m-0"
                    >
                      {log.summary}
                    </pre>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === "local_assets" && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#FCE694]/40 border border-[#EED06B] px-4 py-2.5 text-xs font-semibold text-[#452E04]">
            Índice Local: estas rutas de carpetas, links rápidos y capturas se almacenan en tu navegador/dispositivo para no saturar la cuota de Supabase.
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <form
              onSubmit={handleAddLocalAsset}
              className="lg:col-span-8 rounded-2xl bg-white border border-[#E6E2D8] p-4 grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end"
            >
              <div>
                <label className="block text-[10px] font-bold text-[#5C5A55] mb-1">
                  Tipo
                </label>
                <select
                  value={assetKind}
                  onChange={(e) =>
                    setAssetKind(e.target.value as "folder_path" | "link")
                  }
                  className="w-full rounded-xl border border-[#E6E2D8] px-2.5 py-2 text-xs"
                >
                  <option value="folder_path">Ruta de carpeta</option>
                  <option value="link">Link útil</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[#5C5A55] mb-1">
                  Nombre
                </label>
                <input
                  type="text"
                  required
                  value={assetLabel}
                  onChange={(e) => setAssetLabel(e.target.value)}
                  placeholder="Ej. Crudos Diciembre"
                  className="w-full rounded-xl border border-[#E6E2D8] px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[#5C5A55] mb-1">
                  Ruta o URL
                </label>
                <input
                  type="text"
                  required
                  value={assetValue}
                  onChange={(e) => setAssetValue(e.target.value)}
                  placeholder="D:\Clientes\... o https://..."
                  className="w-full rounded-xl border border-[#E6E2D8] px-2.5 py-2 text-xs font-mono"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl bg-[#141413] text-white py-2 px-4 text-xs font-bold cursor-pointer"
              >
                Guardar
              </button>
            </form>

            <label className="lg:col-span-4 rounded-2xl bg-white border border-dashed border-[#9A968E] hover:border-[#141413] p-4 flex flex-col items-center justify-center gap-1.5 cursor-pointer text-center">
              <ImageIcon className="w-5 h-5 text-[#5C5A55]" />
              <span className="text-xs font-bold text-[#141413]">
                Subir captura o imagen local
              </span>
              <span className="text-[10px] text-[#9A968E]">
                Se indexa localmente sin pesar en la DB
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={handleScreenshotUpload}
                className="hidden"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {localAssets.map((asset) => (
              <div
                key={asset.id}
                className="rounded-2xl bg-white border border-[#E6E2D8] p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#141413]">
                    {asset.kind === "folder_path" ? (
                      <Folder className="w-3.5 h-3.5 text-[#F59E0B]" />
                    ) : asset.kind === "link" ? (
                      <Link2 className="w-3.5 h-3.5 text-[#3B82F6]" />
                    ) : (
                      <ImageIcon className="w-3.5 h-3.5 text-[#EC4899]" />
                    )}
                    {asset.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteLocalAsset(asset.id)}
                    className="text-[#9A968E] hover:text-[#EF4444] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {asset.kind === "screenshot" ? (
                  <img
                    src={asset.value}
                    alt={asset.label}
                    className="w-full h-36 object-cover rounded-xl border border-[#E6E2D8]"
                  />
                ) : asset.kind === "link" ? (
                  <a
                    href={asset.value}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-mono text-[#3B82F6] hover:underline break-all"
                  >
                    {asset.value} <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ) : (
                  <p className="text-xs font-mono bg-[var(--bg-canvas)] rounded-lg px-2.5 py-1.5 break-all text-[#5C5A55]">
                    {asset.value}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === "services" && (
        <ClientServicesPanel
          services={dossier.services ?? []}
          showCommissionAmount={activeFlavor.features.commissions}
          onChange={(nextServices) => {
            updateClientDossier(client.id, {
              ...dossier,
              services: nextServices,
            });
          }}
        />
      )}

      {activeTab === "history" && (
        <ClientHistoryPanel
          client={client}
          clientTasks={tasks.filter((t) => t.clientId === client.id)}
          onOpenPdfForPeriod={(y, m) => setPdfPeriod({ year: y, month: m })}
        />
      )}

      {activeCustomTab && (
        <div className="rounded-[24px] bg-white border border-[#E6E2D8] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-editorial text-xl font-bold text-[#141413]">
              {activeCustomTab.title}
            </h2>
            <button
              type="button"
              onClick={() => handleDeleteCustomTab(activeCustomTab.id)}
              className="keep-light inline-flex items-center gap-1 rounded-full bg-[#FAD4C0] px-3 py-1 text-xs font-bold text-[#7C2D12] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> Eliminar solapa
            </button>
          </div>
          <DossierTextEditor
            label={activeCustomTab.title}
            value={activeCustomTab.content}
            minRows={10}
            authorName={currentUser?.name ?? "Equipo"}
            placeholder="Escribí o pegá notas, credenciales, snippets o información operativa de esta solapa..."
            onFocus={() => {
              fieldSnapshotRef.current[activeCustomTab.id] = activeCustomTab.content;
            }}
            onBlur={() => {
              const prev = fieldSnapshotRef.current[activeCustomTab.id] ?? "";
              if (prev !== activeCustomTab.content) {
                recordDossierHistory(
                  client.id,
                  `Solapa: ${activeCustomTab.title}`,
                  prev,
                  activeCustomTab.content
                );
              }
            }}
            onChange={(next) =>
              handleUpdateCustomTabContent(activeCustomTab.id, next)
            }
          />
        </div>
      )}
      <MonthlyReportModal
        open={Boolean(pdfPeriod)}
        onClose={() => setPdfPeriod(null)}
        initialClientId={client.id}
        clients={clients.filter((c) => !c.archivedAt || c.id === client.id)}
        monthLabel={
          [
            "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
            "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
          ][pdfPeriod?.month ?? new Date().getMonth()]
        }
        year={pdfPeriod?.year ?? new Date().getFullYear()}
        allMonthTasks={tasks}
      />
    </div>
  );
}
