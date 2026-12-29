"use client";

import { patchDossierFields } from "@/lib/dossierNormalize";
import { recordChanges } from "@/lib/taskWorkflow";
import { revealTheme } from "@/lib/revealTheme";
import { enqueueClientActivity } from "@/lib/activity/clientTracker";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import {
  AppSection,
  AuditEntry,
  ChannelReadMap,
  ChatChannel,
  Client,
  ClientDossier,
  ClientSavedNote,
  CommissionRates,
  INDUSTRY_CATEGORIES,
  NotificationItem,
  RESOURCE_CATEGORIES,
  ResourceItem,
  normalizeTaskPriority,
  TaskItem,
  TaskStatus,
  TeamMember,
  TeamMessage,
} from "./types";
import {
  SEED_CLIENTS,
  SEED_MEMBERS,
  SEED_MESSAGES,
  SEED_NOTIFICATIONS,
  SEED_RESOURCES,
  SEED_TASKS,
} from "./seedData";
import { ProfileIconId } from "@/components/ui/ProfileIcon";
import { formatMessageForClientNote, formatMessagePreview } from "./chatMedia";
import { INVALID_LOGIN_MESSAGE } from "@/lib/auth/loginCredentials";
import { signInViaLoginApi } from "@/lib/auth/passwordSignIn";
import { changePasswordPayloadErrors } from "@/lib/auth/changePassword";
import {
  isValidUsername,
  normalizeUsernameInput,
  usernameValidationMessage,
} from "@/lib/auth/username";
import { ENV_CONFIG, isSupabaseConfigured, shouldUseMockData } from "./supabase/config";
import { getSupabaseClient } from "./supabase/client";
import { ensureRealtimeAuth, openTeamRealtime, type PresenceMode, type TeamRealtime } from "./supabase/teamRealtime";
import { registerDevicePush, syncPushSubscriptionIfGranted } from "./push/register";
import { patchLastView, readLastViews } from "./viewCache";
import {
  createClientChat as createClientChatRemote,
  fetchChannelPage,
  fetchClientNotes,
  insertClientNote,
  createId,
  deleteClientChat as deleteClientChatRemote,
  deleteClientNote,
  ensureOwnProfile,
  loadFlavorCategories,
  loadWorkspace,
  insertFlavorCategory,
  deleteFlavorCategory,
  migrateLocalFlavorCategories,
  markAllNotificationsReadRemote,
  markNotificationReadRemote,
  openDirectMessage as openDirectMessageRemote,
  removeResource,
  removeTask,
  saveAudit,
  saveClient,
  saveMessage,
  saveNotification,
  saveOwnProfile,
  saveResource,
  saveTask,
  loadUserClientPriorities,
  setUserClientPriority,
  setChatArchived as setChatArchivedRemote,
  updateClientChatMembers as updateClientChatMembersRemote,
  subscribeOpenMessages,
  subscribeWorkspace,
  type FlavorCategoriesData,
  type WorkspaceData,
} from "./supabase/workspace";
import {
  fetchChannelReads,
  fetchTaskReads,
  insertClientDossierHistory,
  markChannelReadRemote,
  markTaskReadRemote,
  saveOwnCommissionRates,
  toggleClientNotePinnedRemote,
  touchLastSeenRemote,
} from "./supabase/roadmapSync";
import {
  approvalBlockMessage,
  approvalGateFromStatus,
  fetchOwnApprovalStatus,
  requestFlavorAccessNotify,
  requestSignupApprovalNotify,
} from "./supabase/signupApproval";
import { AgencyFlavor, getFlavorById } from "./flavors";
import {
  reconcileFailedTaskCreate,
  reconcileFailedTaskSave,
} from "@/lib/taskOptimisticRollback";

export interface FloatingVideoItem {
  videoId: string;
  url: string;
  title: string;
}

export interface NewTaskDatePreset {
  year: number;
  month: number; // 0..11
  day: number; // 1..31
}

type TaskUndoEntry =
  | { kind: "create"; taskId: string; label: string; timestamp: number }
  | { kind: "delete"; previous: TaskItem; label: string; timestamp: number }
  | {
      kind: "update";
      previous: TaskItem;
      label: string;
      timestamp: number;
      coalesceKey?: string;
    };

const MAX_TASK_UNDO = 30;

function detectCurrentSection(fallback: AppSection = "general"): AppSection {
  if (typeof window === "undefined") return fallback;
  const p = window.location.pathname || "/";
  if (p.startsWith("/planner")) return "planner";
  if (p.startsWith("/clients")) return "clients";
  if (p.startsWith("/tasks")) return "tasks";
  if (p.startsWith("/resources")) return "resources";
  if (p.startsWith("/team")) return "team";
  if (p.startsWith("/commissions")) return "commissions";
  if (p === "/") return "general";
  return fallback;
}

function readStoredStringList(key: string, defaults: readonly string[]): string[] {
  if (typeof window === "undefined") return [...defaults];
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [...defaults];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
    }
  } catch {
    // Ignorar localStorage corrupto
  }
  return [...defaults];
}

function writeStoredStringList(key: string, list: string[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // Ignorar error de cuota
  }
}

function mergeServerMessages(prev: TeamMessage[], server: TeamMessage[]): TeamMessage[] {
  const serverIds = new Set(server.map((message) => message.id));
  const pending = prev.filter((message) => !serverIds.has(message.id));
  return [...server, ...pending];
}

function mergeTaskRow(
  prev: TaskItem[],
  event: "INSERT" | "UPDATE" | "DELETE",
  row: TaskItem | null,
  id: string,
  prepend = false
): TaskItem[] {
  if (event === "DELETE") return prev.filter((item) => item.id !== id);
  if (!row) return prev;
  const index = prev.findIndex((item) => item.id === id);
  if (index === -1) return prepend ? [row, ...prev] : [...prev, row];
  const prior = prev[index];
  const merged: TaskItem = { ...prior, ...row };
  if (!row.itemType && prior.itemType) merged.itemType = prior.itemType;
  if (!row.contentType && prior.contentType) merged.contentType = prior.contentType;
  const next = prev.slice();
  next[index] = merged;
  return next;
}

function sanitizeOutboundMessages(messages: TeamMessage[], currentUserId: string | null): TeamMessage[] {
  return messages.map((message) => {
    const outbound =
      message.sendState === "sending" || message.sendState === "failed" || message.pendingSync;
    if (!outbound) return message;
    if (!currentUserId || message.authorId !== currentUserId) {
      const { sendState: _s, sendError: _e, pendingSync: _p, ...rest } = message;
      return rest;
    }
    if (message.sendState === "sending") {
      return {
        ...message,
        sendState: "failed" as const,
        pendingSync: false,
        sendError: message.sendError ?? "Envío interrumpido — tocá Reintentar si corresponde.",
      };
    }
    if (message.sendState === "failed") {
      const { pendingSync: _p, sendError, ...rest } = message;
      return {
        ...rest,
        sendState: "failed" as const,
        pendingSync: false,
        sendError: sendError ?? "Envío no completado — usá Reintentar si querés subirlo.",
      };
    }
    return message;
  });
}

function messagesForLocalPersistence(messages: TeamMessage[], currentUserId: string | null): TeamMessage[] {
  return messages.slice(-200).map((message) => {
    const outbound =
      message.sendState === "sending" || message.sendState === "failed" || message.pendingSync;
    if (!outbound) return message;
    if (!currentUserId || message.authorId !== currentUserId) {
      const { sendState: _s, sendError: _e, pendingSync: _p, ...rest } = message;
      return rest;
    }
    return { ...message, pendingSync: false };
  });
}

function applyRow<T extends { id: string }>(
  prev: T[],
  event: "INSERT" | "UPDATE" | "DELETE",
  row: T | null,
  id: string,
  prepend = false
): T[] {
  if (event === "DELETE") return prev.filter((item) => item.id !== id);
  if (!row) return prev;
  const index = prev.findIndex((item) => item.id === id);
  if (index === -1) return prepend ? [row, ...prev] : [...prev, row];
  const next = prev.slice();
  next[index] = row;
  return next;
}

export type SearchScope = "all" | "clients" | "tasks" | "resources" | "messages";
export type TimeTheme = "morning" | "afternoon" | "night";
export type ThemePreference = "auto" | TimeTheme;

export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION || "v0.6.0";
export const APP_BUILD_REF = process.env.NEXT_PUBLIC_APP_BUILD_REF || "";

function detectTimeTheme(): TimeTheme {
  const h = new Date().getHours();
  if (h >= 6 && h < 13) return "morning";
  if (h >= 13 && h < 20) return "afternoon";
  return "night";
}

interface AppState {
  selectedFlavorId: string | null;
  activeFlavor: AgencyFlavor;
  members: TeamMember[];
  currentUserId: string | null;
  currentUser: TeamMember | null;
  clients: Client[];
  tasks: TaskItem[];
  resources: ResourceItem[];
  messages: TeamMessage[];
  notifications: NotificationItem[];
  auditLog: AuditEntry[];
  activeClientFilter: string | "all";
  onlyMyTasks: boolean;
  searchQuery: string;
  searchScope: SearchScope;
  themePreference: ThemePreference;
  resolvedTheme: TimeTheme;
  isOffline: boolean;
  /** Modo ocupado / en llamada (silencia avisos y muestra estado al equipo) */
  isBusy: boolean;
  pendingMutations: number;
  isNewModalOpen: boolean;
  newModalInitialDate: NewTaskDatePreset | null;
  floatingVideo: FloatingVideoItem | null;
  resourceCategories: string[];
  industryCategories: string[];
  recentClientIds: string[];
  /** Clientes que el usuario marcó como prioridad (avisos push). */
  prioritizedClientIds: string[];
  pushPermission: NotificationPermission | "unsupported";
  syncError: string | null;
  /** True una vez leída la caché local (incluye flavor guardado) */
  hydrated: boolean;
  /** True cuando Supabase terminó de restaurar la sesión persistida (o no aplica modo mock/local) */
  authReady: boolean;
  /** Mapa taskId -> userIds que ya leyeron la tarea */
  taskReads: Record<string, string[]>;
  /** Mapa channelId -> { userId: lastReadAtIso } */
  channelReads: ChannelReadMap;
  /** Flavors/agencias a los que tiene acceso la cuenta autenticada */
  allowedFlavorIds: string[];
  /** Bloqueo por aprobación manual de registro */
  accountApprovalGate: "pending" | "rejected" | null;
}

interface AppContextValue extends AppState {
  selectFlavor: (flavorId: string) => void;
  switchAgency: (flavorId: string) => Promise<{ ok: boolean; error?: string }>;
  clearFlavor: () => void;
  loginAs: (memberId: string) => void;
  loginWithEmail: (
    identifier: string,
    password: string
  ) => Promise<{
    ok: boolean;
    error?: string;
    canRequestFlavorAccess?: boolean;
    targetFlavorId?: string;
  }>;
  requestFlavorAccessWithCredentials: (
    identifier: string,
    password: string,
    targetFlavorId: string
  ) => Promise<{ ok: boolean; error?: string; notice?: string }>;
  registerMember: (input: {
    name: string;
    email: string;
    password?: string;
    role: string;
    icon: ProfileIconId;
    color: string;
    avatarUrl?: string;
    anydeskId?: string;
  }) => Promise<{ ok: boolean; error?: string; notice?: string }>;
  updateOwnProfile: (icon: ProfileIconId, color: string) => { ok: boolean; error?: string };
  updateOwnAvatar: (avatarUrl: string) => Promise<void>;
  updateAnydeskId: (anydeskId: string) => void;
  updateMeetEmail: (meetEmail: string) => void;
  updateOwnUsername: (username: string) => Promise<{ ok: boolean; error?: string }>;
  changeOwnPassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  notifyIncomingEmail: (fromName: string, subject: string) => void;
  logout: () => void;
  setActiveClientFilter: (clientId: string | "all") => void;
  touchRecentClient: (clientId?: string | null) => void;
  isClientPrioritized: (clientId: string) => boolean;
  toggleClientPriority: (clientId: string) => Promise<void>;
  setOnlyMyTasks: (val: boolean) => void;
  setSearchQuery: (q: string) => void;
  setSearchScope: (scope: SearchScope) => void;
  setThemePreference: (pref: ThemePreference) => void;
  toggleBusy: () => void;
  setNewModalOpen: (open: boolean) => void;
  openNewTaskModal: (date?: NewTaskDatePreset) => void;
  openFloatingVideo: (video: FloatingVideoItem) => void;
  closeFloatingVideo: () => void;
  toggleSubtask: (taskId: string, subtaskId: string) => void;
  updateTaskStatus: (taskId: string, status: TaskStatus) => void;
  assignTaskTo: (taskId: string, memberId: string) => void;
  moveTaskDay: (taskId: string, dayIndex: number) => void;
  moveTaskToDayOfMonth: (taskId: string, planDay: number) => void;
  moveTaskToDate: (taskId: string, year: number, month: number, day: number) => void;
  updateTaskFields: (taskId: string, patch: Partial<TaskItem>) => void;
  duplicateTask: (taskId: string) => void;
  deleteTask: (taskId: string) => void;
  addTask: (task: Omit<TaskItem, "id" | "createdBy">) => string;
  canUndoTask: boolean;
  undoTaskCount: number;
  lastUndoTaskLabel: string | null;
  undoLastTaskAction: () => string | null;
  addClient: (client: Omit<Client, "id">) => void;
  archiveClient: (clientId: string) => Promise<string | null>;
  restoreClient: (clientId: string) => Promise<string | null>;
  deleteClient: (clientId: string) => Promise<string | null>;
  previewClientDelete: (
    clientId: string
  ) => Promise<{ chats: number; messages: number; tasks: number; notes: number; resources: number } | null>;
  updateClientFields: (clientId: string, patch: Partial<Client>) => void;
  updateClientDossier: (clientId: string, dossier: ClientDossier) => void;
  patchClientDossier: (
    clientId: string,
    updater: (dossier: ClientDossier) => ClientDossier
  ) => void;
  recordDossierHistory: (clientId: string, sectionLabel: string, previousText: string, newText: string) => void;
  addDirectClientNote: (clientId: string, body: string, sectionKey?: string, pinned?: boolean) => Promise<boolean>;
  toggleClientNotePinned: (noteId: string, pinned: boolean) => Promise<void>;
  addResource: (resource: Omit<ResourceItem, "id" | "updatedAt">) => void;
  updateResource: (resourceId: string, patch: Partial<ResourceItem>) => void;
  deleteResource: (resourceId: string) => void;
  addResourceCategory: (name: string) => void;
  removeResourceCategory: (name: string) => void;
  addIndustryCategory: (name: string) => void;
  removeIndustryCategory: (name: string) => void;
  markTaskRead: (taskId: string) => void;
  updateOwnCommissionRates: (rates: CommissionRates) => Promise<string | null>;
  sendMessage: (
    channelId: string,
    content: string,
    options?: { linkedTaskId?: string; isMeetingInvite?: boolean; replyToId?: string }
  ) => void;
  markChannelRead: (channelId: string) => void;
  chatChannels: ChatChannel[];
  openDirectMessage: (otherId: string) => Promise<string | null>;
  createClientChat: (input: { clientId?: string; name?: string; memberIds?: string[] | null }) => Promise<string | null>;
  updateChatMembers: (channelId: string, memberIds: string[] | null) => Promise<boolean>;
  setChannelArchived: (channelId: string, archived: boolean) => Promise<boolean>;
  deleteChatChannel: (channelId: string) => Promise<boolean>;
  focusChannel: (channelId: string) => Promise<void>;
  loadOlderMessages: (channelId: string) => Promise<void>;
  revealMessage: (channelId: string, messageId: string) => Promise<boolean>;
  addTaskComment: (taskId: string, body: string) => Promise<string | null>;
  markNotificationsMatching: (needle: string) => void;
  retryMessage: (messageId: string) => Promise<void>;
  clientNotes: ClientSavedNote[];
  loadClientNotes: (clientId: string) => Promise<void>;
  saveMessageToClient: (messageId: string, clientId: string) => Promise<boolean>;
  removeClientNote: (noteId: string) => Promise<void>;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  requestPushPermission: () => Promise<string | null>;
  clearSyncError: () => void;
  syncNow: () => void;
}

const STORAGE_KEY_PREFIX = "companion_gest_state_v3_";
const storageKeyFor = (flavorId: string) => `${STORAGE_KEY_PREFIX}${flavorId || "palo-alto"}`;
const AUTH_STORAGE_KEY_PREFIX = "companion_workspace_v4_";
const accountStorageKey = (userId: string, flavorId: string) =>
  `${AUTH_STORAGE_KEY_PREFIX}${userId}_${flavorId}`;

function removeLocalEntries(prefixes: string[]) {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key && prefixes.some((prefix) => key.startsWith(prefix))) localStorage.removeItem(key);
    }
  } catch {
    // Storage is unavailable in some browser modes.
  }
}

const FLAVOR_STORAGE_KEY = "companion_selected_flavor_v1";
const FLAVOR_COOKIE_NAME = "companion_flavor";
const DELETED_CLIENTS_KEY = "companion_deleted_client_ids";

function readCachedFlavor(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const fromStorage = localStorage.getItem(FLAVOR_STORAGE_KEY);
    if (fromStorage) return fromStorage;
  } catch {
    // Ignorar error de acceso a localStorage
  }
  try {
    const match = document.cookie
      .split("; ")
      .find((entry) => entry.startsWith(`${FLAVOR_COOKIE_NAME}=`));
    if (match) {
      const value = decodeURIComponent(match.split("=").slice(1).join("="));
      if (value) {
        try {
          localStorage.setItem(FLAVOR_STORAGE_KEY, value);
        } catch {
          // Ignorar
        }
        return value;
      }
    }
  } catch {
    // Ignorar
  }
  return null;
}

function writeCachedFlavor(flavorId: string) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(FLAVOR_STORAGE_KEY, flavorId);
  } catch {
    // Ignorar cuota excedida
  }
  try {
    document.cookie = `${FLAVOR_COOKIE_NAME}=${encodeURIComponent(flavorId)}; path=/; max-age=31536000; SameSite=Lax`;
  } catch {
    // Ignorar
  }
}

function clearCachedFlavor() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(FLAVOR_STORAGE_KEY);
  } catch {
    // Ignorar
  }
  try {
    document.cookie = `${FLAVOR_COOKIE_NAME}=; path=/; max-age=0; SameSite=Lax`;
  } catch {
    // Ignorar
  }
}

function readDeletedClientIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = JSON.parse(localStorage.getItem(DELETED_CLIENTS_KEY) || "[]");
    return new Set(Array.isArray(raw) ? raw.map(String) : []);
  } catch {
    return new Set();
  }
}

function rememberDeletedClient(id: string) {
  const ids = readDeletedClientIds();
  ids.add(id);
  localStorage.setItem(DELETED_CLIENTS_KEY, JSON.stringify([...ids]));
}
const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  // Seed data is only for a local demo without Supabase. A configured project
  // always shares the flavor workspace, even if the mock flag was left on.
  const useMocks = shouldUseMockData();
  const [taskUndoStack, setTaskUndoStack] = useState<TaskUndoEntry[]>([]);

  const [selectedFlavorId, setSelectedFlavorId] = useState<string | null>(
    useMocks ? ENV_CONFIG.activeFlavor : null
  );
  const [members, setMembers] = useState<TeamMember[]>(
    useMocks ? SEED_MEMBERS : []
  );
  const [currentUserId, setCurrentUserId] = useState<string | null>(
    useMocks ? "m1" : null
  );
  const [clients, setClients] = useState<Client[]>(
    useMocks ? SEED_CLIENTS : []
  );
  const [tasks, setTasks] = useState<TaskItem[]>(useMocks ? SEED_TASKS : []);
  const [resources, setResources] = useState<ResourceItem[]>(
    useMocks ? SEED_RESOURCES : []
  );
  const [messages, setMessages] = useState<TeamMessage[]>(
    useMocks ? SEED_MESSAGES : []
  );
  const [chatChannels, setChatChannels] = useState<ChatChannel[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>(
    useMocks ? SEED_NOTIFICATIONS : []
  );
  const [auditLog, setAuditLog] = useState<AuditEntry[]>(
    useMocks
      ? [
          {
            id: "aud_1",
            section: "planner",
            actorName: "Ian",
            action: "creó",
            target: "Landing Proyectos + Meta Pixel",
            detail: "Estado inicial: En progreso · Studio Nómada",
            timestamp: "Hoy 09:15",
          },
          {
            id: "aud_2",
            section: "planner",
            actorName: "Camila",
            action: "completó",
            target: "Reel Obra Palermo — Cocina Minimalista",
            detail: "Marcado como Completada (IG, IH, TT)",
            timestamp: "Hoy 09:40",
          },
          {
            id: "aud_3",
            section: "clients",
            actorName: "Ian",
            action: "actualizó",
            target: "Studio Nómada · Inversión Mensual",
            detail: "De $380.000 ARS / mes a $450.000 ARS / mes",
            timestamp: "05/12 11:20",
          },
        ]
      : []
  );

  const [activeClientFilter, setActiveClientFilterRaw] = useState<string | "all">("all");
  const [recentClientIds, setRecentClientIds] = useState<string[]>([]);
  const [prioritizedClientIds, setPrioritizedClientIds] = useState<string[]>([]);
  const [onlyMyTasks, setOnlyMyTasksRaw] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchScope, setSearchScope] = useState<SearchScope>("all");
  const [themePreference, setThemePreference] = useState<ThemePreference>("auto");
  const [resolvedTheme, setResolvedTheme] = useState<TimeTheme>("morning");
  const [isOffline, setIsOffline] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const isBusyRef = useRef(false);
  const [pendingMutations, setPendingMutations] = useState(0);
  const [isNewModalOpen, setNewModalOpenRaw] = useState(false);
  const [newModalInitialDate, setNewModalInitialDate] = useState<NewTaskDatePreset | null>(null);
  const [floatingVideo, setFloatingVideo] = useState<FloatingVideoItem | null>(null);
  const [customResourceCategories, setCustomResourceCategories] = useState<string[]>([
    ...RESOURCE_CATEGORIES,
  ]);
  const [customIndustryCategories, setCustomIndustryCategories] = useState<string[]>([
    ...INDUSTRY_CATEGORIES,
  ]);
  const [pushPermission, setPushPermission] = useState<NotificationPermission | "unsupported">("default");
  const [syncError, setSyncError] = useState<string | null>(null);
  const [taskReads, setTaskReads] = useState<Record<string, string[]>>({});
  const [channelReads, setChannelReads] = useState<ChannelReadMap>({});
  const [allowedFlavorIds, setAllowedFlavorIds] = useState<string[]>([]);
  const [flavorEpoch, setFlavorEpoch] = useState(0);
  const [hydrated, setHydrated] = useState(false);
  const [authReady, setAuthReady] = useState(
    () => shouldUseMockData() || !isSupabaseConfigured()
  );
  const [accountApprovalGate, setAccountApprovalGate] = useState<
    "pending" | "rejected" | null
  >(null);
  const remoteAuthoritative = useRef(false);
  const cacheIdentity = useRef<{ userId: string; flavorId: string } | null>(null);
  const signingOut = useRef(false);
  const signingIn = useRef(false);
  const flavorIdRef = useRef(ENV_CONFIG.activeFlavor);
  const loadedFlavorRef = useRef<string | null>(null);
  const lastVisibleSyncRef = useRef<number>(0);
  const clientSaveTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const taskSaveTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const clientAuditTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const teamRealtimeRef = useRef<TeamRealtime | null>(null);
  const openChannelRef = useRef("general");
  const backfillRef = useRef<(channelId: string) => Promise<void>>(async () => {});
  const channelPages = useRef<Record<string, { oldest?: string; hasMore: boolean }>>({});
  const messageUnsubRef = useRef<() => void>(() => {});
  const sawMessageDrop = useRef(false);
  const latestByChannel = useRef<Record<string, string>>({});
  const [clientNotes, setClientNotes] = useState<ClientSavedNote[]>([]);
  const [presenceMap, setPresenceMap] = useState<Record<string, PresenceMode>>({});
  const deletedClientIds = useRef<Set<string>>(new Set());
  const chatChannelsRef = useRef<ChatChannel[]>([]);

  useEffect(() => {
    chatChannelsRef.current = chatChannels;
  }, [chatChannels]);

  const prunePrivateContent = useCallback((snap: WorkspaceData) => {
    if (!snap.clients || !snap.chatChannels) return;
    const accessible = new Set(snap.clients.map((c) => c.id));
    const channels = new Set(["general", ...accessible, ...snap.chatChannels.map((c) => c.id)]);
    setMessages((prev) => prev.filter((m) => channels.has(m.channelId)));
    setClientNotes((prev) => prev.filter((n) => accessible.has(n.clientId)));
  }, []);

  const purgeClient = (id: string) => {
    deletedClientIds.current.add(id);
    rememberDeletedClient(id);
    const gone = new Set(
      chatChannelsRef.current
        .filter((channel) => channel.clientId === id || channel.id === id)
        .map((channel) => channel.id)
    );
    gone.add(id);
    setClients((prev) => prev.filter((client) => client.id !== id));
    setTasks((prev) => prev.filter((task) => task.clientId !== id));
    setResources((prev) => prev.filter((resource) => resource.clientId !== id));
    setChatChannels((prev) => prev.filter((channel) => !gone.has(channel.id)));
    setMessages((prev) => prev.filter((message) => !gone.has(message.channelId)));
    setClientNotes((prev) => prev.filter((note) => note.clientId !== id));
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        if (typeof window !== "undefined" && "Notification" in window) {
          setPushPermission(Notification.permission);
        } else {
          setPushPermission("unsupported");
        }
        const savedFlavor = readCachedFlavor();
        if (savedFlavor) {
          setSelectedFlavorId(savedFlavor);
          flavorIdRef.current = savedFlavor;
        }
        if (localStorage.getItem("companion_busy_mode_v1") === "1") {
          setIsBusy(true);
          isBusyRef.current = true;
        }
        if (typeof navigator !== "undefined") {
          setIsOffline(!navigator.onLine);
        }
        removeLocalEntries(["companion_saved_login_"]);
        if (isSupabaseConfigured() || remoteAuthoritative.current) return;
        const raw = localStorage.getItem(storageKeyFor(savedFlavor || ENV_CONFIG.activeFlavor));
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed.members)) setMembers(parsed.members);
          if ("currentUserId" in parsed) setCurrentUserId(parsed.currentUserId);
          const gone = readDeletedClientIds();
          if (Array.isArray(parsed.clients)) {
            setClients(parsed.clients.filter((client: Client) => !gone.has(client.id)));
          }
          if (Array.isArray(parsed.tasks)) {
            setTasks(parsed.tasks.filter((task: TaskItem) => !gone.has(task.clientId)));
          }
          if (Array.isArray(parsed.resources)) {
            setResources(
              parsed.resources.filter((resource: ResourceItem) => !resource.clientId || !gone.has(resource.clientId))
            );
          }
          if (Array.isArray(parsed.messages)) {
            const uid = typeof parsed.currentUserId === "string"
              ? parsed.currentUserId : useMocks ? "m1" : null;
            setMessages(sanitizeOutboundMessages(parsed.messages, uid));
          }
          if (Array.isArray(parsed.chatChannels)) setChatChannels(parsed.chatChannels);
          if (parsed.channelReads && typeof parsed.channelReads === "object") {
            setChannelReads(parsed.channelReads);
          }
          if (Array.isArray(parsed.notifications)) setNotifications(parsed.notifications);
          if (Array.isArray(parsed.auditLog)) setAuditLog(parsed.auditLog);
          loadedFlavorRef.current = savedFlavor || ENV_CONFIG.activeFlavor;
        }
      } catch {
        // Ignorar errores de lectura local
      } finally {
        if (!isSupabaseConfigured() || useMocks) {
          setAuthReady(true);
        }
        setHydrated(true);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [useMocks]);

  const clearAuthenticatedWorkspace = useCallback(() => {
    cacheIdentity.current = null;
    remoteAuthoritative.current = false;
    loadedFlavorRef.current = null;
    setCurrentUserId(null);
    setAccountApprovalGate(null);
    setAllowedFlavorIds([]);
    setMembers([]);
    setClients([]);
    setTasks([]);
    setResources([]);
    setMessages([]);
    setChatChannels([]);
    setNotifications([]);
    setAuditLog([]);
    setClientNotes([]);
    setChannelReads({});
    setTaskReads({});
    setTaskUndoStack([]);
    channelPages.current = {};
    latestByChannel.current = {};
    removeLocalEntries([AUTH_STORAGE_KEY_PREFIX, STORAGE_KEY_PREFIX]);
  }, []);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase || useMocks || signingOut.current) return;
    setAuthReady(false);
    let cancelled = false;
    let unsubscribeRealtime = () => {};
    let requestSeq = 0;
    let initialDone = false;
    let subscribed = false;

    const applyRemote = (snap: WorkspaceData) => {
      if (snap.flavorId !== flavorIdRef.current) return;
      if (cancelled) return;
      remoteAuthoritative.current = true;
      flavorIdRef.current = snap.flavorId;
      setSelectedFlavorId(snap.flavorId);
      writeCachedFlavor(snap.flavorId);
      if (snap.members.length > 0) setMembers(snap.members);
      if (snap.clients) {
        setClients(snap.clients.filter((client) => !deletedClientIds.current.has(client.id)));
      }
      if (snap.tasks) {
        const serverTasks = snap.tasks.filter(
          (task) => !deletedClientIds.current.has(task.clientId)
        );
        setTasks(serverTasks);
      }
      if (snap.resources) {
        setResources(
          snap.resources.filter((resource) => !resource.clientId || !deletedClientIds.current.has(resource.clientId))
        );
      }
      if (snap.messages) setMessages((prev) => mergeServerMessages(prev, snap.messages!));
      prunePrivateContent(snap);
      if (snap.notifications) setNotifications(snap.notifications);
      if (snap.auditLog) setAuditLog(snap.auditLog);
      if (snap.chatChannels) setChatChannels(snap.chatChannels);
      if (snap.flavorCategories) {
        const flavor = snap.flavorId;
        setCustomIndustryCategories(snap.flavorCategories.industry);
        setCustomResourceCategories(snap.flavorCategories.resource);
        writeStoredStringList(
          `companion_industry_cats_v1_${flavor}`,
          snap.flavorCategories.industry
        );
        writeStoredStringList(
          `companion_resource_cats_v1_${flavor}`,
          snap.flavorCategories.resource
        );
      }
    };

    const syncFlavorCategoriesAfterLoad = async (
      flavor: string,
      userId: string,
      remoteCats: FlavorCategoriesData
    ) => {
      const localIndustry = readStoredStringList(
        `companion_industry_cats_v1_${flavor}`,
        INDUSTRY_CATEGORIES
      );
      const localResource = readStoredStringList(
        `companion_resource_cats_v1_${flavor}`,
        RESOURCE_CATEGORIES
      );
      const err = await migrateLocalFlavorCategories(
        supabase,
        flavor,
        userId,
        localIndustry,
        localResource,
        remoteCats
      );
      if (err) {
        setSyncError(`Error al sincronizar categorías locales: ${err}`);
        return;
      }
      const merged = await loadFlavorCategories(supabase, flavor);
      if (!merged || cancelled) return;
      setCustomIndustryCategories(merged.industry);
      setCustomResourceCategories(merged.resource);
      writeStoredStringList(`companion_industry_cats_v1_${flavor}`, merged.industry);
      writeStoredStringList(`companion_resource_cats_v1_${flavor}`, merged.resource);
    };

    const readLocalMessages = (userId: string, flavorId: string): TeamMessage[] => {
      try {
        const raw = localStorage.getItem(accountStorageKey(userId, flavorId))
          ?? localStorage.getItem(storageKeyFor(flavorId));
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return parsed.currentUserId === userId && Array.isArray(parsed.messages) ? parsed.messages : [];
      } catch {
        return [];
      }
    };

    const boot = async (mode: "full" | "refresh") => {
      if (mode === "refresh" && !initialDone) return;
      const token = ++requestSeq;
      const {
        data: { session },
      } = await supabase.auth.getSession();
      let user = session?.user ?? null;
      if (!user) {
        const { data: authData } = await supabase.auth.getUser();
        user = authData.user;
      }
      if (cancelled || token !== requestSeq || signingOut.current) return;
      if (!user) {
        setCurrentUserId(null);
        setAllowedFlavorIds([]);
        setMessages([]);
        initialDone = true;
        return;
      }

      const desiredFlavor =
        readCachedFlavor() ?? flavorIdRef.current ?? ENV_CONFIG.activeFlavor;

      const denyUnauthenticatedFlavor = () => {
        if (cancelled || token !== requestSeq || signingOut.current) return;
        setCurrentUserId(null);
        setAllowedFlavorIds([]);
        setMembers([]);
        setClients([]);
        setTasks([]);
        setResources([]);
        setMessages([]);
        setChatChannels([]);
        setNotifications([]);
        setAuditLog([]);
        initialDone = true;
      };

      if (mode === "full") {
        if (!await ensureOwnProfile(supabase, user, desiredFlavor, { create: false })) {
          if (!cancelled && token === requestSeq) {
            setCurrentUserId(null);
            setMessages([]);
            initialDone = true;
          }
          return;
        }
        const approvalStatus = await fetchOwnApprovalStatus(supabase, user.id);
        const approvalGate = approvalGateFromStatus(approvalStatus);
        if (approvalGate) {
          if (!cancelled && token === requestSeq) {
            setAccountApprovalGate(approvalGate);
            setCurrentUserId(user.id);
            initialDone = true;
          }
          return;
        }
        if (!cancelled && token === requestSeq) setAccountApprovalGate(null);
        if (cancelled || token !== requestSeq) return;

        // Intentar activar el flavor elegido por el usuario (validado en Postgres contra user_flavors)
        const { data: switched, error: switchError } = await supabase.rpc(
          "switch_active_flavor",
          { target_flavor: desiredFlavor }
        );
        let activeFlavorId = desiredFlavor;
        if (!switchError && typeof switched === "string" && switched) {
          activeFlavorId = switched;
        } else {
          // Si la cuenta no tiene acceso al flavor cacheado, usar el flavor autorizado del perfil
          const { data: self, error: profileError } = await supabase
            .from("profiles")
            .select("flavor_id, active_flavor_id")
            .eq("id", user.id)
            .maybeSingle();
          if (profileError) console.warn("[Supabase profiles]", profileError.message);
          const authorizedFlavor = self?.active_flavor_id || self?.flavor_id;
          if (!authorizedFlavor) {
            denyUnauthenticatedFlavor();
            return;
          }
          activeFlavorId = authorizedFlavor;
        }

        // Cargar agencias autorizadas para mostrar selector solo si pertenece a más de una
        const { data: memberships } = await supabase
          .from("user_flavors")
          .select("flavor_id")
          .eq("user_id", user.id);
        if (cancelled || token !== requestSeq || signingOut.current) return;
        const authorizedFlavors = (memberships ?? []).map((row) => String(row.flavor_id));
        if (!authorizedFlavors.includes(activeFlavorId)) {
          denyUnauthenticatedFlavor();
          return;
        }
        setAllowedFlavorIds(authorizedFlavors);
        cacheIdentity.current = { userId: user.id, flavorId: activeFlavorId };

        flavorIdRef.current = activeFlavorId;
        setSelectedFlavorId(activeFlavorId);
        writeCachedFlavor(activeFlavorId);

        // Solo limpiamos memoria cuando cambiamos a OTRA agencia; al refrescar la misma,
        // conservamos el caché local visible (stale-while-revalidate) mientras sincroniza.
        const switchedAgency =
          loadedFlavorRef.current !== null && loadedFlavorRef.current !== activeFlavorId;
        loadedFlavorRef.current = activeFlavorId;
        if (switchedAgency) {
          setClients([]);
          setTasks([]);
          setTaskUndoStack([]);
          setResources([]);
          setMessages([]);
          setChatChannels([]);
          setNotifications([]);
          setAuditLog([]);
          setClientNotes([]);
          setTaskReads({});
          setChannelReads({});
          setActiveClientFilterRaw("all");
          setPrioritizedClientIds([]);
          channelPages.current = {};
          latestByChannel.current = {};
        }
      }

      if (mode === "refresh") {
        const { data: stillMember } = await supabase
          .from("user_flavors")
          .select("flavor_id")
          .eq("user_id", user.id)
          .eq("flavor_id", flavorIdRef.current)
          .maybeSingle();
        if (cancelled || token !== requestSeq || signingOut.current) return;
        if (!stillMember) {
          denyUnauthenticatedFlavor();
          return;
        }
      }

      const { data: deletions } = await supabase
        .from("client_deletions")
        .select("id")
        .eq("flavor_id", flavorIdRef.current);
      deletedClientIds.current = new Set();
      for (const row of deletions ?? []) {
        deletedClientIds.current.add(String(row.id));
      }

      // Empty RLS results are authoritative. Never re-import previously visible rows.
      const snap = await loadWorkspace(supabase, flavorIdRef.current);
      if (!snap || cancelled || token !== requestSeq || signingOut.current) return;
      const drafts = sanitizeOutboundMessages(
        readLocalMessages(user.id, snap.flavorId).filter((message) => message.authorId === user.id &&
          (message.sendState === "sending" || message.sendState === "failed")),
        user.id
      );
      if (drafts.length) {
        setMessages((previous) => mergeServerMessages(previous, drafts));
      }
      applyRemote(snap);
      setCurrentUserId(user.id);
      void fetchTaskReads(supabase).then((reads) => {
        if (!cancelled) setTaskReads(reads);
      });
      void fetchChannelReads(supabase).then((reads) => {
        if (!cancelled) setChannelReads(reads);
      });
      void touchLastSeenRemote(supabase, user.id, isBusyRef.current ? "meeting" : "online");
      void syncPushSubscriptionIfGranted(supabase, user.id);
      void loadUserClientPriorities(supabase, snap.flavorId, user.id).then((ids) => {
        if (!cancelled && ids) setPrioritizedClientIds(ids);
      });
      if (snap.flavorCategories) {
        void syncFlavorCategoriesAfterLoad(snap.flavorId, user.id, snap.flavorCategories);
      }
      initialDone = true;

      if (subscribed) return;
      subscribed = true;

      await ensureRealtimeAuth(supabase);
      if (cancelled || token !== requestSeq) return;

      if (!teamRealtimeRef.current) {
        teamRealtimeRef.current = openTeamRealtime(
          supabase,
          snap.flavorId,
          user.id,
          {
            onMessage: (message) => {
              setMessages((prev) =>
                prev.some((item) => item.id === message.id) ? prev : [...prev, message]
              );
              if (message.channelId === openChannelRef.current) {
                void markChannelReadRemote(supabase, snap.flavorId, message.channelId, user.id);
              }
            },
            onPresence: setPresenceMap,
            onTouchLastSeen: () => {
              void touchLastSeenRemote(supabase, user.id, isBusyRef.current ? "meeting" : "online");
            },
          },
          isBusyRef.current ? "meeting" : "online"
        );
        for (const channel of snap.chatChannels ?? []) {
          if (channel.kind === "dm") teamRealtimeRef.current.watchDirect(channel.id);
        }
      }

      {
        const stopRows = subscribeWorkspace(supabase, snap.flavorId, {
          onMember: (event, member, id) => {
            setMembers((prev) => {
              const appRole = prev.find((entry) => entry.id === id)?.appRole ?? "member";
              return applyRow(prev, event, member ? { ...member, appRole } : null, id);
            });
          },
          onClient: (event, client, id) => {
            if (event === "DELETE") {
              purgeClient(id);
              return;
            }
            if (client && deletedClientIds.current.has(client.id)) return;
            setClients((prev) => applyRow(prev, event, client, id));
          },
          onTask: (event, task, id) => {
            setTasks((prev) => mergeTaskRow(prev, event, task, id, true));
          },
          onResource: (event, resource, id) => {
            setResources((prev) => applyRow(prev, event, resource, id, true));
          },
          onMessage: (event, message, id) => {
            setMessages((prev) => applyRow(prev, event, message, id));
          },
          onChatChannel: (event, channel, id) => {
            setChatChannels((prev) => applyRow(prev, event, channel, id));
            if (channel?.kind === "dm") teamRealtimeRef.current?.watchDirect(channel.id);
            if (event === "DELETE") {
              setMessages((prev) => prev.filter((message) => message.channelId !== id));
            }
          },
          onNotification: (event, item, id) => {
            setNotifications((prev) => applyRow(prev, event, item, id, true));
          },
          onAudit: (event, entry, id) => {
            setAuditLog((prev) => applyRow(prev, event, entry, id, true).slice(0, 120));
          },
        });
        const readsChannel = supabase
          .channel(`db:${snap.flavorId}:task_reads`)
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "task_reads",
              filter: `flavor_id=eq.${snap.flavorId}`,
            },
            () => {
              void fetchTaskReads(supabase).then((reads) => {
                if (!cancelled) setTaskReads(reads);
              });
            }
          )
          .subscribe();
        const channelReadsSub = supabase
          .channel(`db:${snap.flavorId}:channel_reads`)
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "channel_reads",
              filter: `flavor_id=eq.${snap.flavorId}`,
            },
            () => {
              void fetchChannelReads(supabase).then((reads) => {
                if (!cancelled) setChannelReads(reads);
              });
            }
          )
          .subscribe();
        const heartbeat = window.setInterval(() => {
          if (document.visibilityState === "visible") {
            void touchLastSeenRemote(supabase, user.id, isBusyRef.current ? "meeting" : "online");
          }
        }, 120_000);
        unsubscribeRealtime = () => {
          window.clearInterval(heartbeat);
          stopRows();
          void supabase.removeChannel(readsChannel);
          void supabase.removeChannel(channelReadsSub);
        };
      }
    };

    let initialAuthHandled = false;

    const markAuthReady = () => {
      if (!cancelled) setAuthReady(true);
    };

    const finishWithoutSession = () => {
      if (cancelled || signingOut.current) return;
      setCurrentUserId(null);
      setAllowedFlavorIds([]);
      initialDone = true;
      markAuthReady();
    };

    const startBootFromSession = () => {
      void boot("full").finally(() => {
        markAuthReady();
      });
    };

    const handleInitialAuth = (session: { user: { id: string } } | null) => {
      if (initialAuthHandled || cancelled || signingOut.current) return;
      initialAuthHandled = true;
      if (session?.user) {
        startBootFromSession();
      } else {
        finishWithoutSession();
      }
    };

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "INITIAL_SESSION") {
        handleInitialAuth(session);
        return;
      }
      if (event === "SIGNED_OUT") {
        requestSeq++;
        unsubscribeRealtime();
        messageUnsubRef.current();
        teamRealtimeRef.current?.close();
        teamRealtimeRef.current = null;
        clearAuthenticatedWorkspace();
        initialDone = true;
        markAuthReady();
        return;
      }
      if (event === "SIGNED_IN" && session?.user && !initialDone && !signingIn.current) {
        // Auth callbacks run under the Supabase client's session lock.
        window.setTimeout(() => {
          if (!cancelled && !initialDone && !signingOut.current) startBootFromSession();
        }, 0);
      }
    });

    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      // Cooldown de 20s para no disparar consultas repetidas al cambiar rápido de pestaña
      if (now - lastVisibleSyncRef.current < 20_000) return;
      lastVisibleSyncRef.current = now;
      void boot("refresh");
      void ensureRealtimeAuth(supabase).then(() => backfillRef.current(openChannelRef.current));
    };
    const onNetOnline = () => setIsOffline(false);
    const onNetOffline = () => setIsOffline(true);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onNetOnline);
    window.addEventListener("offline", onNetOffline);

    return () => {
      cancelled = true;
      unsubscribeRealtime();
      messageUnsubRef.current();
      teamRealtimeRef.current?.close();
      teamRealtimeRef.current = null;
      sub.subscription.unsubscribe();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onNetOnline);
      window.removeEventListener("offline", onNetOffline);
    };
  }, [useMocks, flavorEpoch, clearAuthenticatedWorkspace, prunePrivateContent]);

  useEffect(() => {
    if (!hydrated || !selectedFlavorId) return;
    const authenticated = isSupabaseConfigured();
    const identity = cacheIdentity.current;
    if (authenticated && (!identity || !currentUserId || identity.userId !== currentUserId ||
      identity.flavorId !== selectedFlavorId)) return;
    const cacheKey = identity
      ? accountStorageKey(identity.userId, identity.flavorId)
      : storageKeyFor(selectedFlavorId);
    const timer = window.setTimeout(() => {
      if (authenticated && cacheIdentity.current !== identity) return;
      try {
        localStorage.setItem(
          cacheKey,
          JSON.stringify(authenticated ? {
            currentUserId,
            messages: messagesForLocalPersistence(messages.filter((message) =>
              message.authorId === currentUserId &&
              (message.sendState === "sending" || message.sendState === "failed")
            ), currentUserId),
          } : {
            members,
            currentUserId,
            clients,
            tasks,
            resources,
            messages: messagesForLocalPersistence(messages, currentUserId),
            chatChannels,
            channelReads,
            notifications: notifications.slice(0, 80),
            auditLog: auditLog.slice(0, 120),
          })
        );
      } catch {
        // Ignorar cuota excedida
      }
    }, 450);
    return () => window.clearTimeout(timer);
  }, [
    selectedFlavorId,
    members,
    currentUserId,
    clients,
    tasks,
    resources,
    messages,
    chatChannels,
    channelReads,
    notifications,
    auditLog,
    hydrated,
  ]);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute(
        "data-flavor",
        selectedFlavorId || "companion"
      );
    }
  }, [selectedFlavorId]);

  useEffect(() => {
    const applyTheme = () => {
      const next: TimeTheme =
        themePreference === "auto" ? detectTimeTheme() : themePreference;
      setResolvedTheme(next);
      if (typeof document !== "undefined") {
        revealTheme(next);
      }
    };
    const t = setTimeout(applyTheme, 0);
    const interval = setInterval(applyTheme, 60_000);
    return () => {
      clearTimeout(t);
      clearInterval(interval);
    };
  }, [themePreference]);

  const activeFlavor = getFlavorById(selectedFlavorId);

  const selectFlavor = (flavorId: string) => {
    setSelectedFlavorId(flavorId);
    flavorIdRef.current = flavorId;
    writeCachedFlavor(flavorId);
  };

  /**
   * Cambia de agencia en vivo para cuentas con acceso multi-agencia (ej. Palo Alto <-> Fanger),
   * validando permisos en Supabase y reiniciando las suscripciones Realtime sin mezclar datos.
   */
  const switchAgency = async (
    flavorId: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const supabase = getSupabaseClient();
    if (!supabase || useMocks) {
      selectFlavor(flavorId);
      return { ok: true };
    }
    const { error } = await supabase.rpc("switch_active_flavor", {
      target_flavor: flavorId,
    });
    if (error) {
      return {
        ok: false,
        error: `No tenés acceso a ${getFlavorById(flavorId).agencyName}.`,
      };
    }
    selectFlavor(flavorId);
    setFlavorEpoch((n) => n + 1);
    return { ok: true };
  };

  const clearFlavor = () => {
    setSelectedFlavorId(null);
    clearCachedFlavor();
  };

  const currentUser = members.find((m) => m.id === currentUserId) ?? null;

  const fireBrowserNotification = (title: string, body: string) => {
    if (isBusyRef.current) return;
    if (
      typeof window !== "undefined" &&
      "Notification" in window &&
      Notification.permission === "granted"
    ) {
      try {
        new Notification(title, { body, icon: activeFlavor.logoDarkBg });
      } catch {
        // Algunos entornos móviles requieren ServiceWorkerRegistration.showNotification
      }
    }
  };

  const requestPushPermission = async () => {
    if (typeof window === "undefined" || !("Notification" in window) || !("serviceWorker" in navigator)) {
      setPushPermission("unsupported");
      return "Este navegador no puede recibir avisos.";
    }
    const perm = await Notification.requestPermission();
    setPushPermission(perm);
    if (perm === "denied") return "El permiso está bloqueado en este dispositivo.";
    if (perm !== "granted" || !currentUserId) return "No se concedió el permiso.";
    const supabase = getSupabaseClient();
    if (!supabase) return "Sin conexión con la base.";
    try {
      await registerDevicePush(supabase, currentUserId);
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : "No se pudo guardar la suscripción.";
    }
  };

  const flavorKey = () =>
    (remoteAuthoritative.current && flavorIdRef.current ? flavorIdRef.current : null) ??
    readCachedFlavor() ??
    selectedFlavorId ??
    ENV_CONFIG.activeFlavor;

  const setNewModalOpen = (open: boolean) => {
    if (!open) setNewModalInitialDate(null);
    setNewModalOpenRaw(open);
  };

  const openNewTaskModal = (date?: NewTaskDatePreset) => {
    setNewModalInitialDate(date ?? null);
    setNewModalOpenRaw(true);
  };

  const openFloatingVideo = (video: FloatingVideoItem) => {
    setFloatingVideo(video);
  };

  const closeFloatingVideo = () => {
    setFloatingVideo(null);
  };

  useEffect(() => {
    const t = window.setTimeout(() => {
      const key = flavorKey();
      setCustomResourceCategories(
        readStoredStringList(`companion_resource_cats_v1_${key}`, RESOURCE_CATEGORIES)
      );
      setCustomIndustryCategories(
        readStoredStringList(`companion_industry_cats_v1_${key}`, INDUSTRY_CATEGORIES)
      );
      setRecentClientIds(readStoredStringList(`companion_recent_clients_v1_${key}`, []));
      const tasksView = readLastViews(key).tasks;
      if (tasksView?.clientId) setActiveClientFilterRaw(tasksView.clientId);
      if (typeof tasksView?.onlyMyTasks === "boolean") setOnlyMyTasksRaw(tasksView.onlyMyTasks);
    }, 0);
    return () => window.clearTimeout(t);
  }, [selectedFlavorId, flavorEpoch]);

  const touchRecentClient = (clientId?: string | null) => {
    if (!clientId || clientId === "all" || clientId === "general") return;
    setRecentClientIds((prev) => {
      if (prev[0] === clientId) return prev;
      const next = [clientId, ...prev.filter((id) => id !== clientId)].slice(0, 20);
      writeStoredStringList(`companion_recent_clients_v1_${flavorKey()}`, next);
      return next;
    });
  };

  const isClientPrioritized = useCallback(
    (clientId: string) => prioritizedClientIds.includes(clientId),
    [prioritizedClientIds]
  );

  const toggleClientPriority = async (clientId: string) => {
    const supabase = remote();
    const userId = currentUserId;
    const flavor = flavorKey();
    if (!supabase || !userId) return;
    const was = prioritizedClientIds.includes(clientId);
    const previous = prioritizedClientIds;
    const optimistic = was
      ? previous.filter((id) => id !== clientId)
      : [...previous, clientId];
    setPrioritizedClientIds(optimistic);
    const err = await setUserClientPriority(supabase, flavor, userId, clientId, !was);
    if (err) {
      setPrioritizedClientIds(previous);
      reportSaveError(was ? "quitar prioridad de cliente" : "priorizar cliente", err);
    }
  };

  const setOnlyMyTasks = (val: boolean) => {
    setOnlyMyTasksRaw(val);
    patchLastView(flavorKey(), "tasks", { onlyMyTasks: val });
  };

  const setActiveClientFilter = (clientId: string | "all") => {
    setActiveClientFilterRaw(clientId);
    if (clientId !== "all") touchRecentClient(clientId);
    patchLastView(flavorKey(), "tasks", { clientId });
  };

  const resourceCategories = React.useMemo(() => {
    const set = new Set<string>(customResourceCategories);
    for (const r of resources) {
      for (const c of r.categories ?? []) {
        if (c.trim()) set.add(c.trim());
      }
    }
    return Array.from(set);
  }, [customResourceCategories, resources]);

  const industryCategories = React.useMemo(() => {
    const set = new Set<string>(customIndustryCategories);
    for (const c of clients) {
      if (c.industryCategory?.trim()) set.add(c.industryCategory.trim());
    }
    return Array.from(set);
  }, [customIndustryCategories, clients]);

  const addResourceCategory = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    const flavor = flavorKey();
    const supabase = remote();
    if (customResourceCategories.some((c) => c.toLowerCase() === clean.toLowerCase())) return;
    const previous = customResourceCategories;
    const next = [...previous, clean];
    setCustomResourceCategories(next);
    writeStoredStringList(`companion_resource_cats_v1_${flavor}`, next);
    if (!supabase || !currentUserId) {
      pushAudit("resources", "creó categoría", clean, "Categoría de recursos");
      return;
    }
    void insertFlavorCategory(supabase, flavor, "resource", clean, currentUserId).then((err) => {
      if (err) {
        setCustomResourceCategories(previous);
        writeStoredStringList(`companion_resource_cats_v1_${flavor}`, previous);
        reportSaveError("guardar categoría de recurso", err);
        return;
      }
      pushAudit("resources", "creó categoría", clean, "Categoría de recursos");
    });
  };

  const removeResourceCategory = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    const flavor = flavorKey();
    const supabase = remote();
    const previous = customResourceCategories;
    const next = previous.filter((c) => c !== clean);
    setCustomResourceCategories(next);
    writeStoredStringList(`companion_resource_cats_v1_${flavor}`, next);
    // Quitar la categoría eliminada de los recursos existentes que la tenían
    const affected = resources.filter((r) => (r.categories ?? []).includes(clean));
    if (affected.length > 0) {
      setResources((prev) =>
        prev.map((r) => {
          if (!(r.categories ?? []).includes(clean)) return r;
          const updated: ResourceItem = {
            ...r,
            categories: (r.categories ?? []).filter((c) => c !== clean),
          };
          if (supabase && currentUserId) {
            void saveResource(supabase, flavor, updated, currentUserId);
          }
          return updated;
        })
      );
    }
    if (!supabase || !currentUserId) {
      pushAudit("resources", "eliminó categoría", clean, "Categoría de recursos");
      return;
    }
    void deleteFlavorCategory(supabase, flavor, "resource", clean).then((err) => {
      if (err) {
        setCustomResourceCategories(previous);
        writeStoredStringList(`companion_resource_cats_v1_${flavor}`, previous);
        reportSaveError("eliminar categoría de recurso", err);
        return;
      }
      pushAudit("resources", "eliminó categoría", clean, "Categoría de recursos");
    });
  };

  const addIndustryCategory = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    const flavor = flavorKey();
    const supabase = remote();
    if (customIndustryCategories.some((c) => c.toLowerCase() === clean.toLowerCase())) return;
    const previous = customIndustryCategories;
    const next = [...previous, clean];
    setCustomIndustryCategories(next);
    writeStoredStringList(`companion_industry_cats_v1_${flavor}`, next);
    if (!supabase || !currentUserId) {
      pushAudit("clients", "creó rubro", clean, "Rubro de clientes");
      return;
    }
    void insertFlavorCategory(supabase, flavor, "industry", clean, currentUserId).then((err) => {
      if (err) {
        setCustomIndustryCategories(previous);
        writeStoredStringList(`companion_industry_cats_v1_${flavor}`, previous);
        reportSaveError("guardar rubro", err);
        return;
      }
      pushAudit("clients", "creó rubro", clean, "Rubro de clientes");
    });
  };

  const removeIndustryCategory = (name: string) => {
    const clean = name.trim();
    if (!clean || clean === "Otros") return;
    const flavor = flavorKey();
    const supabase = remote();
    const previous = customIndustryCategories;
    const next = previous.filter((c) => c !== clean);
    setCustomIndustryCategories(next);
    writeStoredStringList(`companion_industry_cats_v1_${flavor}`, next);
    // Reasignar clientes de ese rubro a "Otros" para que no reaparezca automáticamente
    const affected = clients.filter((c) => c.industryCategory === clean);
    if (affected.length > 0) {
      setClients((prev) =>
        prev.map((c) => {
          if (c.industryCategory !== clean) return c;
          const updated = { ...c, industryCategory: "Otros" };
          publishClient(updated, 0);
          return updated;
        })
      );
    }
    if (!supabase || !currentUserId) {
      pushAudit("clients", "eliminó rubro", clean, "Rubro de clientes");
      return;
    }
    void deleteFlavorCategory(supabase, flavor, "industry", clean).then((err) => {
      if (err) {
        setCustomIndustryCategories(previous);
        writeStoredStringList(`companion_industry_cats_v1_${flavor}`, previous);
        reportSaveError("eliminar rubro", err);
        return;
      }
      pushAudit("clients", "eliminó rubro", clean, "Rubro de clientes");
    });
  };

  const clearSyncError = () => setSyncError(null);

  const reportSaveError = (label: string, error: string | null) => {
    if (error) {
      setSyncError(`Error al ${label}: ${error}`);
    } else {
      setSyncError((prev) => (prev?.startsWith(`Error al ${label}:`) ? null : prev));
    }
  };

  const remote = () => {
    const supabase = getSupabaseClient();
    if (!supabase || useMocks || !currentUserId) return null;
    return supabase;
  };

  const pushAudit = (
    section: AppSection,
    action: string,
    target: string,
    detail: string
  ) => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const entry: AuditEntry = {
      id: createId(),
      section,
      actorName: currentUser?.name ?? "Sistema",
      action,
      target,
      detail,
      timestamp: `Hoy ${hh}:${mm}`,
    };
    setAuditLog((prev) => [entry, ...prev.slice(0, 120)]);
    const supabase = remote();
    if (supabase) void saveAudit(supabase, flavorKey(), entry);
  };

  const publishNotice = (item: NotificationItem) => {
    setNotifications((prev) => [item, ...prev]);
    const supabase = remote();
    if (supabase && currentUserId) {
      void saveNotification(supabase, flavorKey(), item, currentUserId);
    }
  };

  const recordMutation = () => {
    setPendingMutations((n) => n + 1);
    setTimeout(() => {
      setPendingMutations((n) => Math.max(0, n - 1));
    }, 650);
  };

  const loginAs = (memberId: string) => {
    if (!isSupabaseConfigured()) setCurrentUserId(memberId);
  };

  const loginWithEmail = async (identifier: string, password: string) => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return { ok: false, error: "Supabase no está configurado." };
    }
    signingIn.current = true;
    const apiLogin = await signInViaLoginApi(identifier, password).finally(() => {
      signingIn.current = false;
    });
    if (!apiLogin.ok) {
      return { ok: false, error: apiLogin.error };
    }
    signingIn.current = true;
    const { data, error } = await supabase.auth
      .setSession({
        access_token: apiLogin.access_token,
        refresh_token: apiLogin.refresh_token,
      })
      .finally(() => {
        signingIn.current = false;
      });
    if (error || !data.user) {
      return { ok: false, error: INVALID_LOGIN_MESSAGE };
    }

    const desiredFlavor = selectedFlavorId ?? readCachedFlavor() ?? ENV_CONFIG.activeFlavor;
    // Asegurar que exista su fila en public.profiles sin pisar edición previa ni flavor_id inmutable
    if (!await ensureOwnProfile(supabase, data.user, desiredFlavor)) {
      await supabase.auth.signOut();
      return { ok: false, error: "Tu cuenta necesita una invitación para ingresar a esta agencia." };
    }

    const loginApprovalStatus = await fetchOwnApprovalStatus(supabase, data.user.id);
    const loginApprovalGate = approvalGateFromStatus(loginApprovalStatus);
    if (loginApprovalGate) {
      setAccountApprovalGate(loginApprovalGate);
      setCurrentUserId(data.user.id);
      return {
        ok: false,
        error: approvalBlockMessage(loginApprovalStatus) ?? "Acceso pendiente.",
      };
    }
    setAccountApprovalGate(null);

    // Validar que esta cuenta pertenezca a la agencia elegida (aislamiento estricto)
    const { error: switchError } = await supabase.rpc("switch_active_flavor", {
      target_flavor: desiredFlavor,
    });
    if (switchError) {
      const agencyName = getFlavorById(desiredFlavor).agencyName;
      const { data: pendingReq } = await supabase
        .from("flavor_access_requests")
        .select("id")
        .eq("user_id", data.user.id)
        .eq("target_flavor_id", desiredFlavor)
        .eq("status", "pending")
        .maybeSingle();

      signingOut.current = true;
      await supabase.auth.signOut().catch(() => {});
      signingOut.current = false;
      setMessages([]);
      setCurrentUserId(null);

      if (pendingReq) {
        return {
          ok: false,
          error: `Ya tenés una solicitud pendiente para ingresar a ${agencyName}. Te avisaremos por email cuando el administrador la apruebe.`,
        };
      }

      return {
        ok: false,
        canRequestFlavorAccess: true,
        targetFlavorId: desiredFlavor,
        error: `Tu cuenta está activa en otra agencia y todavía no tiene acceso a ${agencyName}.`,
      };
    }

    signingOut.current = false;
    flavorIdRef.current = desiredFlavor;
    writeCachedFlavor(desiredFlavor);
    setFlavorEpoch((n) => n + 1);
    return { ok: true };
  };

  /**
   * Permite a una cuenta ya aprobada en otro flavor solicitar acceso a una nueva agencia
   * (dispara el mismo flujo de aprobación por email al administrador).
   */
  const requestFlavorAccessWithCredentials = async (
    identifier: string,
    password: string,
    targetFlavorId: string
  ): Promise<{ ok: boolean; error?: string; notice?: string }> => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return { ok: false, error: "Supabase no está configurado." };
    }
    const agencyName = getFlavorById(targetFlavorId).agencyName;
    signingIn.current = true;
    const apiLogin = await signInViaLoginApi(identifier, password).finally(() => {
      signingIn.current = false;
    });
    if (!apiLogin.ok) {
      return { ok: false, error: apiLogin.error };
    }
    signingIn.current = true;
    const { data, error } = await supabase.auth
      .setSession({
        access_token: apiLogin.access_token,
        refresh_token: apiLogin.refresh_token,
      })
      .finally(() => {
        signingIn.current = false;
      });

    if (error || !data.user) {
      return { ok: false, error: INVALID_LOGIN_MESSAGE };
    }

    try {
      const { data: rpcData, error: rpcError } = await supabase.rpc(
        "request_flavor_access",
        { p_target_flavor: targetFlavorId }
      );
      if (rpcError || !rpcData?.ok) {
        return {
          ok: false,
          error:
            rpcError?.message ??
            "No se pudo enviar la solicitud de acceso a esta agencia.",
        };
      }

      if (rpcData.already_member) {
        return {
          ok: true,
          notice: `Tu cuenta ya tiene acceso a ${agencyName}. Podés iniciar sesión normalmente.`,
        };
      }

      await requestFlavorAccessNotify(supabase, targetFlavorId);

      if (rpcData.already_pending) {
        return {
          ok: true,
          notice: `Ya tenías una solicitud pendiente para ${agencyName}. Reenviamos el aviso al administrador.`,
        };
      }

      return {
        ok: true,
        notice: `Solicitud enviada para ingresar a ${agencyName}. El administrador recibirá un email para aprobarla.`,
      };
    } finally {
      signingOut.current = true;
      await supabase.auth.signOut().catch(() => {});
      signingOut.current = false;
      setMessages([]);
      setCurrentUserId(null);
    }
  };

  const logout = () => {
    enqueueClientActivity(
      {
        category: "auth",
        action: "logout",
        entity_type: "session",
      },
      { immediate: true, useBeacon: true },
    );
    const supabase = getSupabaseClient();
    if (!supabase) {
      setCurrentUserId(null);
      return;
    }
    signingOut.current = true;
    clearAuthenticatedWorkspace();
    void supabase.auth.signOut({ scope: "local" }).then(({ error }) => {
      signingOut.current = Boolean(error);
    }).catch(() => {
      // Keep the workspace locked if remote sign-out could not complete.
    }).finally(() => setFlavorEpoch((epoch) => epoch + 1));
  };

  const registerMember = async (input: {
    name: string;
    email: string;
    password?: string;
    role: string;
    icon: ProfileIconId;
    color: string;
    avatarUrl?: string;
    anydeskId?: string;
  }): Promise<{ ok: boolean; error?: string; notice?: string }> => {
    const flavorKey = selectedFlavorId ?? ENV_CONFIG.activeFlavor;
    const supabase = getSupabaseClient();
    if (supabase) {
      if (!input.password || input.password.length < 6) {
        return {
          ok: false,
          error: "La contraseña debe tener al menos 6 caracteres.",
        };
      }
      signingIn.current = true;
      const { data, error } = await supabase.auth.signUp({
        email: input.email.trim(),
        password: input.password,
        options: {
          emailRedirectTo:
            typeof window !== "undefined" ? window.location.origin : undefined,
          data: {
            display_name: input.name.trim(),
            role: input.role.trim() || "Colaborador",
            profile_icon: input.icon,
            profile_color: input.color,
            avatar_url: input.avatarUrl || "",
            anydesk_id: input.anydeskId?.trim() || "",
            flavor_id: flavorKey,
          },
        },
      }).finally(() => { signingIn.current = false; });

      if (error || !data.user) {
        const msg = error?.message ?? "No se pudo registrar en Supabase Auth.";
        if (/already registered|already exists/i.test(msg)) {
          return {
            ok: false,
            error:
              "Este email ya tiene una cuenta en Companion. Pasá a «Iniciar sesión» con tu contraseña para solicitar acceso a esta agencia.",
          };
        }
        return { ok: false, error: msg };
      }

      if (data.session && !await ensureOwnProfile(supabase, data.user, flavorKey)) {
        await supabase.auth.signOut();
        return { ok: false, error: "Tu cuenta necesita una invitación para ingresar a esta agencia." };
      }

      const signupNotice =
        "Solicitud enviada, esperá aprobación del administrador.";

      if (data.session) {
        void requestSignupApprovalNotify(supabase, data.user.id);
        const pendingBlock = approvalBlockMessage(
          await fetchOwnApprovalStatus(supabase, data.user.id)
        );
        if (pendingBlock) {
          await supabase.auth.signOut().catch(() => {});
          return { ok: true, notice: signupNotice };
        }
      }

      if (!data.session) {
        return {
          ok: true,
          notice: `${signupNotice} Si Supabase te pide confirmar el email, hacelo antes de volver a intentar.`,
        };
      }

      signingOut.current = false;
      setFlavorEpoch((epoch) => epoch + 1);
      return { ok: true };
    }

    const newMember: TeamMember = {
      id: `m_${Date.now()}`,
      name: input.name.trim(),
      email: input.email.trim(),
      role: input.role.trim() || "Colaborador",
      icon: input.icon,
      color: input.color,
      avatarUrl: input.avatarUrl,
      status: "online",
      anydeskId: input.anydeskId?.trim(),
    };
    setMembers((prev) => [...prev, newMember]);
    setCurrentUserId(newMember.id);
    pushAudit("team", "se unió", newMember.name, `Email: ${newMember.email}`);
    return { ok: true };
  };

  const updateOwnAvatar = async (avatarUrl: string) => {
    if (!currentUserId) return;
    setMembers((prev) =>
      prev.map((m) => (m.id === currentUserId ? { ...m, avatarUrl } : m))
    );
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase
        .from("profiles")
        .update({ avatar_url: avatarUrl })
        .eq("id", currentUserId);
    }
    pushAudit("team", "actualizó", "Foto de perfil", "Avatar comprimido WebP");
  };

  const updateAnydeskId = (anydeskId: string) => {
    if (!currentUserId) return;
    const clean = anydeskId.trim();
    setMembers((prev) =>
      prev.map((m) =>
        m.id === currentUserId ? { ...m, anydeskId: clean } : m
      )
    );
    const supabase = getSupabaseClient();
    if (supabase && !useMocks) {
      void saveOwnProfile(supabase, currentUserId, { anydesk_id: clean });
    }
    pushAudit("team", "actualizó", "AnyDesk ID", clean);
  };

  const updateMeetEmail = (meetEmail: string) => {
    if (!currentUserId) return;
    const clean = meetEmail.trim();
    setMembers((prev) =>
      prev.map((m) =>
        m.id === currentUserId
          ? { ...m, meetEmail: clean || undefined }
          : m
      )
    );
    const supabase = getSupabaseClient();
    if (supabase && !useMocks) {
      void supabase
        .from("profiles")
        .update({ meet_email: clean || null })
        .eq("id", currentUserId);
    }
    pushAudit(
      "team",
      "actualizó",
      "Email para Google Meet",
      clean || "(usa email de login)"
    );
  };

  const updateOwnUsername = async (
    username: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!currentUserId) {
      return { ok: false, error: "Sin sesión activa." };
    }
    const clean = normalizeUsernameInput(username);
    if (!clean) {
      const supabase = getSupabaseClient();
      setMembers((prev) =>
        prev.map((m) =>
          m.id === currentUserId ? { ...m, username: undefined } : m
        )
      );
      if (supabase && !useMocks) {
        const { error } = await supabase
          .from("profiles")
          .update({ username: null })
          .eq("id", currentUserId);
        if (error) {
          return {
            ok: false,
            error: "No se pudo borrar el usuario. Intentá de nuevo.",
          };
        }
      }
      return { ok: true };
    }
    const validation = usernameValidationMessage(clean);
    if (validation || !isValidUsername(clean)) {
      return { ok: false, error: validation ?? "Usuario inválido." };
    }
    const taken = members.some(
      (m) => m.id !== currentUserId && m.username?.toLowerCase() === clean
    );
    if (taken) {
      return { ok: false, error: "Ese usuario ya está en uso." };
    }
    const supabase = getSupabaseClient();
    if (supabase && !useMocks) {
      const { error } = await supabase
        .from("profiles")
        .update({ username: clean })
        .eq("id", currentUserId);
      if (error) {
        if (error.code === "23505") {
          return { ok: false, error: "Ese usuario ya está en uso." };
        }
        return {
          ok: false,
          error: "No se pudo guardar el usuario. Revisá el formato e intentá de nuevo.",
        };
      }
    }
    setMembers((prev) =>
      prev.map((m) => (m.id === currentUserId ? { ...m, username: clean } : m))
    );
    pushAudit("team", "actualizó", "Usuario de acceso", clean);
    return { ok: true };
  };

  const changeOwnPassword = async (
    currentPassword: string,
    newPassword: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!currentUserId) {
      return { ok: false, error: "Sin sesión activa." };
    }
    const validation = changePasswordPayloadErrors(currentPassword, newPassword);
    const validationMessage = validation.current ?? validation.newPassword;
    if (validationMessage) {
      return { ok: false, error: validationMessage };
    }
    if (useMocks) {
      return { ok: true };
    }
    const supabase = getSupabaseClient();
    if (!supabase) {
      return { ok: false, error: "Servicio no disponible." };
    }
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const token = session?.access_token;
    if (!token) {
      return { ok: false, error: "Sin sesión activa." };
    }
    const res = await fetch("/api/auth/change-password", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!res.ok || !json.ok) {
      return {
        ok: false,
        error: json.error ?? "No se pudo cambiar la contraseña. Intentá de nuevo.",
      };
    }
    pushAudit("team", "actualizó", "Contraseña de acceso", "(oculta)");
    return { ok: true };
  };

  const notifyIncomingEmail = (fromName: string, subject: string) => {
    if (!currentUserId) return;
    const notif: NotificationItem = {
      id: createId(),
      recipientId: currentUserId,
      actorId: currentUserId,
      kind: "team_message",
      title: `Nuevo mail de ${fromName}`,
      body: subject,
      href: "/team",
      createdAt: "Justo ahora",
      read: false,
    };
    publishNotice(notif);
    fireBrowserNotification(notif.title, notif.body);
  };

  const updateOwnProfile = (icon: ProfileIconId, color: string) => {
    if (!currentUserId) return { ok: false, error: "Sin sesión activa." };
    const iconTaken = members.some(
      (m) => m.id !== currentUserId && m.icon === icon
    );
    if (iconTaken) {
      return {
        ok: false,
        error: "Ese icono pertenece a otro integrante del equipo.",
      };
    }
    setMembers((prev) =>
      prev.map((m) => (m.id === currentUserId ? { ...m, icon, color } : m))
    );
    const supabase = getSupabaseClient();
    if (supabase && !useMocks) {
      void saveOwnProfile(supabase, currentUserId, {
        profile_icon: icon,
        profile_color: color,
      });
    }
    return { ok: true };
  };

  const toggleBusy = () => {
    setIsBusy((prev) => {
      const next = !prev;
      isBusyRef.current = next;
      const mode: PresenceMode = next ? "meeting" : "online";
      try {
        localStorage.setItem("companion_busy_mode_v1", next ? "1" : "0");
      } catch {
        // Ignorar
      }
      teamRealtimeRef.current?.setStatus(mode);
      const supabase = getSupabaseClient();
      if (supabase && !useMocks && currentUserId) {
        void touchLastSeenRemote(supabase, currentUserId, mode);
      }
      return next;
    });
  };

  const syncNow = () => {
    setPendingMutations(0);
    setMessages((msgs) =>
      msgs.map((m) => (m.pendingSync ? { ...m, pendingSync: false } : m))
    );
    const supabase = remote();
    if (!supabase) return;
    void loadWorkspace(supabase, flavorKey()).then((snap) => {
      if (!snap || snap.flavorId !== flavorIdRef.current || cacheIdentity.current?.userId !== currentUserId) return;
      remoteAuthoritative.current = true;
      if (snap.members.length > 0) setMembers(snap.members);
      if (snap.clients) {
        setClients(snap.clients.filter((client) => !deletedClientIds.current.has(client.id)));
      }
      if (snap.tasks) {
        const serverTasks = snap.tasks.filter(
          (task) => !deletedClientIds.current.has(task.clientId)
        );
        setTasks(serverTasks);
      }
      if (snap.resources) {
        setResources(
          snap.resources.filter((resource) => !resource.clientId || !deletedClientIds.current.has(resource.clientId))
        );
      }
      if (snap.messages) setMessages((prev) => mergeServerMessages(prev, snap.messages!));
      prunePrivateContent(snap);
      if (snap.notifications) setNotifications(snap.notifications);
      if (snap.auditLog) setAuditLog(snap.auditLog);
      if (snap.chatChannels) {
        setChatChannels(snap.chatChannels);
        for (const channel of snap.chatChannels) {
          if (channel.kind === "dm") teamRealtimeRef.current?.watchDirect(channel.id);
        }
      }
      if (snap.flavorCategories) {
        const flavor = snap.flavorId;
        setCustomIndustryCategories(snap.flavorCategories.industry);
        setCustomResourceCategories(snap.flavorCategories.resource);
        writeStoredStringList(
          `companion_industry_cats_v1_${flavor}`,
          snap.flavorCategories.industry
        );
        writeStoredStringList(
          `companion_resource_cats_v1_${flavor}`,
          snap.flavorCategories.resource
        );
      }
      if (currentUserId) {
        void loadUserClientPriorities(supabase, snap.flavorId, currentUserId).then((ids) => {
          if (ids) setPrioritizedClientIds(ids);
        });
      }
    });
  };

  type PublishTaskFailureMode = "rollback" | "remove";

  const publishTask = (
    task: TaskItem,
    debounceMs = 0,
    rollbackBaseline?: TaskItem,
    failureMode: PublishTaskFailureMode = "rollback"
  ) => {
    const supabase = remote();
    if (!supabase) return;
    const existing = taskSaveTimers.current.get(task.id);
    if (existing) clearTimeout(existing);
    const run = () => {
      taskSaveTimers.current.delete(task.id);
      const attempted = task;
      void saveTask(supabase, flavorKey(), attempted, currentUserId ?? undefined).then((err) => {
        reportSaveError("guardar tarea", err);
        if (!err) {
          setTasks((prev) =>
            prev.some((item) => item.id === attempted.id) ? prev : [attempted, ...prev]
          );
          return;
        }
        if (failureMode === "remove") {
          setTasks((prev) => reconcileFailedTaskCreate(prev, attempted.id, attempted));
          return;
        }
        if (rollbackBaseline) {
          setTasks((prev) =>
            reconcileFailedTaskSave(prev, attempted.id, attempted, rollbackBaseline)
          );
        }
      });
    };
    if (debounceMs > 0) {
      taskSaveTimers.current.set(task.id, setTimeout(run, debounceMs));
    } else {
      run();
    }
  };

  const publishClient = (client: Client, debounceMs = 0) => {
    const supabase = remote();
    if (!supabase) return;
    const existing = clientSaveTimers.current.get(client.id);
    if (existing) clearTimeout(existing);
    const run = () => {
      clientSaveTimers.current.delete(client.id);
      void saveClient(supabase, flavorKey(), client).then((err) =>
        reportSaveError("guardar cliente", err)
      );
    };
    if (debounceMs > 0) {
      clientSaveTimers.current.set(client.id, setTimeout(run, debounceMs));
    } else {
      run();
    }
  };

  const scheduleClientAudit = (clientId: string, action: string, target: string, detail: string) => {
    const existing = clientAuditTimers.current.get(clientId);
    if (existing) clearTimeout(existing);
    clientAuditTimers.current.set(
      clientId,
      setTimeout(() => {
        clientAuditTimers.current.delete(clientId);
        pushAudit("clients", action, target, detail);
      }, 1500)
    );
  };

  const pushTaskUndo = (entry: TaskUndoEntry) => {
    setTaskUndoStack((prev) => {
      if (entry.kind === "update" && entry.coalesceKey && prev.length > 0) {
        const top = prev[prev.length - 1];
        if (
          top.kind === "update" &&
          top.coalesceKey === entry.coalesceKey &&
          entry.timestamp - top.timestamp < 2500
        ) {
          const next = prev.slice();
          next[next.length - 1] = { ...top, timestamp: entry.timestamp };
          return next;
        }
      }
      const next = [...prev, entry];
      return next.length > MAX_TASK_UNDO ? next.slice(next.length - MAX_TASK_UNDO) : next;
    });
  };

  const undoLastTaskAction = (): string | null => {
    if (taskUndoStack.length === 0) return null;
    const entry = taskUndoStack[taskUndoStack.length - 1];
    setTaskUndoStack((prev) => prev.slice(0, -1));
    recordMutation();
    if (entry.kind === "create") {
      setTasks((prev) => prev.filter((t) => t.id !== entry.taskId));
      const supabase = remote();
      if (supabase) void removeTask(supabase, entry.taskId);
    } else if (entry.kind === "delete") {
      setTasks((prev) =>
        prev.some((t) => t.id === entry.previous.id) ? prev : [entry.previous, ...prev]
      );
      publishTask(entry.previous, 0);
    } else {
      const current = tasks.find(t => t.id === entry.previous.id);
      const restored = current ? recordChanges(current,entry.previous,currentUserId) : entry.previous;
      setTasks((prev) => prev.map((t) => (t.id === restored.id ? restored : t)));
      publishTask(restored, 0);
    }
    pushAudit(detectCurrentSection("planner"), "deshizo", entry.label, "Acción revertida");
    return entry.label;
  };

  const toggleSubtask = (taskId: string, subtaskId: string) => {
    recordMutation();
    const target = tasks.find((t) => t.id === taskId);
    if (!target) return;
    pushTaskUndo({
      kind: "update",
      previous: target,
      label: `Subtarea en "${target.title}"`,
      timestamp: Date.now(),
    });
    const subtasks = target.subtasks.map((s) =>
      s.id === subtaskId ? { ...s, done: !s.done } : s
    );
    const allDone = subtasks.length > 0 && subtasks.every((s) => s.done);
    const next = recordChanges(target, {
      ...target,
      subtasks,
      status: allDone ? "completada" : target.status === "completada" ? "en_progreso" : target.status,
    }, currentUserId);
    setTasks((prev) => prev.map((t) => (t.id === taskId ? next : t)));
    publishTask(next, 0, target);
    const sub = target.subtasks.find((s) => s.id === subtaskId);
    if (sub) {
      pushAudit(
        detectCurrentSection("tasks"),
        sub.done ? "reabrió subtarea" : "completó subtarea",
        target.title,
        sub.title
      );
    }
  };

  const updateTaskStatus = (taskId: string, status: TaskStatus) => {
    recordMutation();
    const target = tasks.find((t) => t.id === taskId);
    if (!target || target.status === status) return;
    pushTaskUndo({
      kind: "update",
      previous: target,
      label: `Cambiar estado de "${target.title}"`,
      timestamp: Date.now(),
    });
    const next = recordChanges(target, { ...target, status }, currentUserId);
    setTasks((prev) => prev.map((t) => (t.id === taskId ? next : t)));
    publishTask(next, 0, target);
    touchRecentClient(target.clientId);
    pushAudit(detectCurrentSection("tasks"), "cambió estado", target.title, `Nuevo estado: ${status}`);
    enqueueClientActivity({
      category: "task",
      action: "task.status_changed",
      entity_type: "task",
      entity_id: taskId,
      entity_label: target.title,
      metadata: { from: target.status, to: status, clientId: target.clientId || null },
    });
  };

  const assignTaskTo = (taskId: string, memberId: string) => {
    const targetTask = tasks.find((t) => t.id === taskId);
    if (!targetTask) return;
    const actorId = currentUser?.id;
    const actorName = currentUser?.name ?? "Equipo";
    const exists = targetTask.assigneeIds.includes(memberId);

    // Regla de permisos:
    // - Cualquier integrante puede AGREGAR participantes a la tarea.
    // - Solo el creador de la tarea o quien agregó a ese participante específico puede QUITARLO.
    if (exists) {
      const isCreator = Boolean(actorId && targetTask.createdBy === actorId);
      const addedByMe = Boolean(actorId && targetTask.assignedBy?.[memberId] === actorId);
      if (!isCreator && !addedByMe) return;
    }

    recordMutation();
    const assigneeIds = exists
      ? targetTask.assigneeIds.filter((id) => id !== memberId)
      : [...targetTask.assigneeIds, memberId];
    const nextAssignedBy = { ...(targetTask.assignedBy ?? {}) };
    if (exists) {
      delete nextAssignedBy[memberId];
    } else if (actorId) {
      nextAssignedBy[memberId] = actorId;
    }
    const next = { ...targetTask, assigneeIds, assignedBy: nextAssignedBy };
    setTasks((prev) => prev.map((t) => (t.id === taskId ? next : t)));
    publishTask(next, 0, targetTask);

    const clientArchived = clients.some((client) => client.id === targetTask.clientId && client.archivedAt);
    if (!exists && !clientArchived && !remote()) {
      const notif: NotificationItem = {
        id: createId(),
        recipientId: memberId,
        actorId: currentUser?.id ?? "m1",
        kind: "task_assigned",
        title: `${actorName} te asignó una tarea`,
        body: targetTask.title,
        href: `/tasks?task=${taskId}`,
        createdAt: "Justo ahora",
        read: false,
      };
      publishNotice(notif);
      if (memberId === currentUserId) {
        fireBrowserNotification(notif.title, notif.body);
      }
    }
  };

  const moveTaskDay = (taskId: string, dayIndex: number) => {
    const clamped = Math.max(0, Math.min(6, dayIndex));
    recordMutation();
    const target = tasks.find((t) => t.id === taskId);
    if (!target || target.dayIndex === clamped) return;
    pushTaskUndo({
      kind: "update",
      previous: target,
      label: `Mover "${target.title}"`,
      timestamp: Date.now(),
    });
    const next = { ...target, dayIndex: clamped };
    setTasks((prev) => prev.map((t) => (t.id === taskId ? next : t)));
    publishTask(next, 0, target);
    pushAudit(detectCurrentSection("planner"), "reprogramó", target.title, "Movida de día");
  };

  const moveTaskToDayOfMonth = (taskId: string, planDay: number) => {
    const clamped = Math.max(1, Math.min(31, planDay));
    recordMutation();
    const target = tasks.find((t) => t.id === taskId);
    if (!target || target.planDay === clamped) return;
    pushTaskUndo({
      kind: "update",
      previous: target,
      label: `Mover "${target.title}" al día ${clamped}`,
      timestamp: Date.now(),
    });
    const jsDay = new Date(target.planYear, target.planMonth, clamped).getDay();
    const next: TaskItem = {
      ...target,
      planDay: clamped,
      dayIndex: jsDay === 0 ? 6 : jsDay - 1,
      dueDate: `${target.planYear}-${String(target.planMonth + 1).padStart(2, "0")}-${String(clamped).padStart(2, "0")}`,
    };
    setTasks((prev) => prev.map((t) => (t.id === taskId ? next : t)));
    publishTask(next, 0, target);
    pushAudit(detectCurrentSection("planner"), "reprogramó", target.title, `Movida al día ${clamped}`);
  };

  const moveTaskToDate = (taskId: string, year: number, month: number, day: number) => {
    const clampedDay = Math.max(1, Math.min(31, day));
    recordMutation();
    const target = tasks.find((t) => t.id === taskId);
    if (
      !target ||
      (target.planYear === year && target.planMonth === month && target.planDay === clampedDay)
    ) {
      return;
    }
    pushTaskUndo({
      kind: "update",
      previous: target,
      label: `Mover "${target.title}" al ${String(clampedDay).padStart(2, "0")}/${String(month + 1).padStart(2, "0")}`,
      timestamp: Date.now(),
    });
    const jsDay = new Date(year, month, clampedDay).getDay();
    const next: TaskItem = {
      ...target,
      planYear: year,
      planMonth: month,
      planDay: clampedDay,
      dayIndex: jsDay === 0 ? 6 : jsDay - 1,
      dueDate: `${year}-${String(month + 1).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`,
    };
    setTasks((prev) => prev.map((t) => (t.id === taskId ? next : t)));
    publishTask(next, 0, target);
    pushAudit(
      detectCurrentSection("planner"),
      "reprogramó",
      target.title,
      `Movida al ${String(clampedDay).padStart(2, "0")}/${String(month + 1).padStart(2, "0")}/${year}`
    );
  };

  const updateTaskFields = (taskId: string, patch: Partial<TaskItem>) => {
    recordMutation();
    const target = tasks.find((t) => t.id === taskId);
    if (!target) return;
    const isTextEdit =
      "title" in patch || "notes" in patch || "internalNotes" in patch || "description" in patch;
    const keys = Object.keys(patch).sort().join(",");
    const wasInternal = Boolean(target.tags?.includes("nota_interna"));
    const willBeInternal = "tags" in patch ? Boolean(patch.tags?.includes("nota_interna")) : wasInternal;
    const undoLabel =
      wasInternal !== willBeInternal
        ? willBeInternal
          ? `Convertir "${target.title}" a nota interna`
          : `Convertir "${target.title}" a publicación`
        : `Editar "${target.title}"`;
    pushTaskUndo({
      kind: "update",
      previous: target,
      label: undoLabel,
      timestamp: Date.now(),
      coalesceKey: isTextEdit ? `${taskId}:${keys}` : undefined,
    });
    const next = recordChanges(target, { ...target, ...patch }, currentUserId);
    setTasks((prev) => prev.map((t) => (t.id === taskId ? next : t)));
    publishTask(next, isTextEdit ? 350 : 0, target);
    touchRecentClient(target.clientId);
    enqueueClientActivity({
      category: "task",
      action: "task.updated",
      entity_type: "task",
      entity_id: taskId,
      entity_label: next.title,
      metadata: { fields: Object.keys(patch).slice(0, 10), clientId: next.clientId || null },
    });
  };

  const duplicateTask = (taskId: string) => {
    const source = tasks.find((t) => t.id === taskId);
    if (!source) return;
    recordMutation();
    const creatorId = currentUser?.id ?? source.createdBy;
    const copy: TaskItem = {
      ...source,
      productionChange: undefined,
      publicationChange: undefined,
      id: createId(),
      createdBy: creatorId,
      assigneeIds: [],
      assignedBy: {},
      title: `${source.title} (copia)`,
      subtasks: source.subtasks.map((s) => ({
        ...s,
        id: createId(),
      })),
    };
    pushTaskUndo({
      kind: "create",
      taskId: copy.id,
      label: `Duplicar "${source.title}"`,
      timestamp: Date.now(),
    });
    setTasks((prev) => [copy, ...prev]);
    publishTask(copy, 0, undefined, "remove");
    pushAudit(detectCurrentSection("planner"), "duplicó", copy.title, `Copia de ${source.title}`);
  };

  const deleteTask = (taskId: string) => {
    const target = tasks.find((t) => t.id === taskId);
    const actor = members.find((m) => m.id === currentUserId);
    const allowed =
      target &&
      currentUserId &&
      (target.createdBy === currentUserId || actor?.appRole === "admin");
    if (!allowed) {
      return;
    }
    recordMutation();
    pushTaskUndo({
      kind: "delete",
      previous: target,
      label: `Eliminar "${target.title}"`,
      timestamp: Date.now(),
    });
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    const supabase = remote();
    if (supabase) void removeTask(supabase, taskId);
    pushAudit(detectCurrentSection("planner"), "eliminó", target.title, "Eliminada por su creador");
    enqueueClientActivity({
      category: "task",
      action: "task.deleted",
      entity_type: "task",
      entity_id: taskId,
      entity_label: target.title,
      metadata: { clientId: target.clientId || null },
    });
  };

  const addTask = (task: Omit<TaskItem, "id" | "createdBy">): string => {
    recordMutation();
    const creatorId = currentUser?.id ?? "m1";
    const newTask: TaskItem = {
      ...task,
      id: createId(),
      createdBy: creatorId,
      createdAt: task.createdAt ?? new Date().toISOString(),
      priority: normalizeTaskPriority(task.priority),
      itemType: task.itemType ?? "publication",
    };
    pushTaskUndo({
      kind: "create",
      taskId: newTask.id,
      label: task.tags?.includes("nota_interna")
        ? `Crear nota interna`
        : `Crear "${newTask.title}"`,
      timestamp: Date.now(),
    });
    setTasks((prev) => (prev.some((t) => t.id === newTask.id) ? prev : [newTask, ...prev]));
    publishTask(newTask, 0, undefined, "remove");
    touchRecentClient(newTask.clientId);
    pushAudit(detectCurrentSection("planner"), "creó tarea", newTask.title, `Día ${newTask.planDay}`);
    enqueueClientActivity({
      category: "task",
      action: "task.created",
      entity_type: "task",
      entity_id: newTask.id,
      entity_label: newTask.title,
      metadata: { itemType: newTask.itemType, status: newTask.status, clientId: newTask.clientId || null },
    });

    const clientArchived = clients.some((client) => client.id === newTask.clientId && client.archivedAt);
    if (!clientArchived && !remote()) {
    task.assigneeIds
      .filter((id) => id !== creatorId)
      .forEach((recipientId) => {
        publishNotice({
          id: createId(),
          recipientId,
          actorId: creatorId,
          kind: "task_assigned",
          title: `${currentUser?.name ?? "Equipo"} te asignó una tarea`,
          body: newTask.title,
          href: `/tasks?task=${newTask.id}`,
          createdAt: "Justo ahora",
          read: false,
        });
      });
    }
    return newTask.id;
  };

  const addClient = (client: Omit<Client, "id">) => {
    recordMutation();
    const memberIds = Array.from(
      new Set([...(client.memberIds ?? []), ...(currentUserId ? [currentUserId] : [])])
    );
    const created: Client = { ...client, memberIds, archivedAt: null, id: createId() };
    setClients((prev) => [...prev, created]);
    publishClient(created, 0);
    pushAudit("clients", "creó cliente", client.name, `Rubro: ${client.industry}`);
    enqueueClientActivity({
      category: "client",
      action: "client.created",
      entity_type: "client",
      entity_id: created.id,
      entity_label: created.name,
      metadata: { industryCategory: created.industryCategory },
    });
  };

  const setClientArchived = async (clientId: string, archived: boolean) => {
    const supabase = remote();
    if (!supabase) return "Sin conexión";
    const { error } = await supabase.rpc("set_client_archived", {
      p_client_id: clientId,
      p_archived: archived,
    });
    if (error) return error.message;
    const stamp = new Date().toISOString();
    setClients((prev) =>
      prev.map((client) => (client.id === clientId ? { ...client, archivedAt: archived ? stamp : null } : client))
    );
    setChatChannels((prev) =>
      prev.map((channel) => {
        const belongs = channel.clientId === clientId || channel.id === clientId;
        if (!belongs) return channel;
        if (archived) {
          if (channel.archivedAt) return channel;
          return { ...channel, archivedAt: stamp, archivedWithClient: true };
        }
        if (!channel.archivedWithClient) return channel;
        return { ...channel, archivedAt: null, archivedWithClient: false };
      })
    );
    const targetClient = clients.find((c) => c.id === clientId);
    enqueueClientActivity({
      category: "client",
      action: archived ? "client.archived" : "client.restored",
      entity_type: "client",
      entity_id: clientId,
      entity_label: targetClient?.name ?? clientId,
    });
    return null;
  };

  const archiveClient = (clientId: string) => setClientArchived(clientId, true);
  const restoreClient = (clientId: string) => setClientArchived(clientId, false);

  const previewClientDelete = async (clientId: string) => {
    const supabase = remote();
    if (!supabase) return null;
    const { data, error } = await supabase.rpc("client_delete_preview", { p_client_id: clientId });
    if (error || !data) return null;
    const row = data as Record<string, number>;
    return {
      chats: Number(row.chats) || 0,
      messages: Number(row.messages) || 0,
      tasks: Number(row.tasks) || 0,
      notes: Number(row.notes) || 0,
      resources: Number(row.resources) || 0,
    };
  };

  const deleteClient = async (clientId: string) => {
    const supabase = remote();
    if (!supabase) return "Sin conexión";
    const targetClient = clients.find((c) => c.id === clientId);
    const { error } = await supabase.rpc("delete_client", { p_client_id: clientId });
    if (error) return error.message;
    purgeClient(clientId);
    enqueueClientActivity({
      category: "client",
      action: "client.deleted",
      entity_type: "client",
      entity_id: clientId,
      entity_label: targetClient?.name ?? clientId,
    });
    return null;
  };

  const updateClientFields = (clientId: string, patch: Partial<Client>) => {
    recordMutation();
    const target = clients.find((c) => c.id === clientId);
    if (!target) return;
    const next = { ...target, ...patch };
    setClients((prev) => prev.map((c) => (c.id === clientId ? next : c)));
    const debounce = "websiteUrl" in patch || "description" in patch || "name" in patch ? 350 : 0;
    publishClient(next, debounce);
    if (debounce > 0) {
      scheduleClientAudit(clientId, "actualizó", target.name, Object.keys(patch).join(", "));
    } else {
      pushAudit("clients", "actualizó", target.name, Object.keys(patch).join(", "));
    }
    enqueueClientActivity({
      category: "client",
      action: "client.updated",
      entity_type: "client",
      entity_id: clientId,
      entity_label: next.name,
      metadata: { fields: Object.keys(patch).slice(0, 10) },
    });
  };

  const updateClientDossier = (clientId: string, dossier: ClientDossier) => {
    recordMutation();
    const target = clients.find((c) => c.id === clientId);
    if (!target) return;
    const merged = { ...dossier, ...patchDossierFields(dossier) } as ClientDossier;
    const next = { ...target, dossier: merged };
    setClients((prev) => prev.map((c) => (c.id === clientId ? next : c)));
    publishClient(next, 350);
    scheduleClientAudit(clientId, "actualizó dossier", target.name, "Cambios en ficha 360°");
    enqueueClientActivity({
      category: "client",
      action: "client.updated",
      entity_type: "client",
      entity_id: clientId,
      entity_label: target.name,
      metadata: { scope: "dossier" },
    });
  };

  const patchClientDossier = (
    clientId: string,
    updater: (dossier: ClientDossier) => ClientDossier
  ) => {
    recordMutation();
    setClients((prev) => {
      const target = prev.find((c) => c.id === clientId);
      if (!target) return prev;
      const draft = updater(target.dossier);
      const merged = { ...draft, ...patchDossierFields(draft) } as ClientDossier;
      const next = { ...target, dossier: merged };
      queueMicrotask(() => {
        publishClient(next, 350);
        scheduleClientAudit(clientId, "actualizó dossier", target.name, "Cambios en ficha 360°");
      });
      return prev.map((c) => (c.id === clientId ? next : c));
    });
  };

  const updateResource = (resourceId: string, patch: Partial<ResourceItem>) => {
    recordMutation();
    const target = resources.find((r) => r.id === resourceId);
    if (!target) return;
    const next: ResourceItem = { ...target, ...patch, updatedAt: "Justo ahora" };
    setResources((prev) => prev.map((r) => (r.id === resourceId ? next : r)));
    const supabase = remote();
    if (supabase && currentUserId) {
      void saveResource(supabase, flavorKey(), next, currentUserId).then((err) =>
        reportSaveError("actualizar recurso", err)
      );
    }
    pushAudit("resources", "actualizó recurso", next.title, next.entryType === "sop" ? "SOP" : next.kind);
  };

  const deleteResource = (resourceId: string) => {
    const target = resources.find((r) => r.id === resourceId);
    if (!target) return;
    recordMutation();
    setResources((prev) => prev.filter((r) => r.id !== resourceId));
    const supabase = remote();
    if (supabase) {
      void removeResource(supabase, resourceId).then((err) =>
        reportSaveError("eliminar recurso", err)
      );
    }
    pushAudit("resources", "eliminó recurso", target.title, target.entryType === "sop" ? "SOP" : target.kind);
  };

  const markTaskRead = (taskId: string) => {
    if (!currentUserId) return;
    setTaskReads((prev) => {
      const existing = prev[taskId] ?? [];
      if (existing.includes(currentUserId)) return prev;
      return { ...prev, [taskId]: [...existing, currentUserId] };
    });
    const supabase = remote();
    if (supabase) {
      void markTaskReadRemote(supabase, flavorKey(), taskId, currentUserId);
    }
  };

  const recordDossierHistory = (
    clientId: string,
    sectionLabel: string,
    previousText: string,
    newText: string
  ) => {
    const supabase = remote();
    if (!supabase) return;
    void insertClientDossierHistory(supabase, flavorKey(), {
      clientId,
      sectionLabel,
      authorId: currentUserId ?? undefined,
      authorName: currentUser?.name ?? "Equipo",
      previousText,
      newText,
    });
  };

  const addDirectClientNote = async (
    clientId: string,
    body: string,
    sectionKey = "general",
    pinned = false
  ) => {
    const clean = body.trim();
    if (!clean) return false;
    const supabase = remote();
    if (!supabase || !currentUserId) return false;
    const ok = await insertClientNote(supabase, flavorKey(), {
      clientId,
      sourceChannelId: "dossier",
      authorId: currentUserId,
      authorName: currentUser?.name ?? "Equipo",
      body: clean,
      originalAt: new Date().toISOString(),
      savedBy: currentUserId,
      sectionKey,
      pinned,
    });
    if (ok) await loadClientNotes(clientId);
    return ok;
  };

  const toggleClientNotePinned = async (noteId: string, pinned: boolean) => {
    setClientNotes((prev) =>
      prev.map((n) => (n.id === noteId ? { ...n, pinned } : n))
    );
    const supabase = remote();
    if (!supabase) return;
    await toggleClientNotePinnedRemote(supabase, noteId, pinned);
  };

  const updateOwnCommissionRates = async (rates: CommissionRates) => {
    if (!currentUserId) return "Sin sesión activa.";
    setMembers((prev) =>
      prev.map((m) => (m.id === currentUserId ? { ...m, commissionRates: rates } : m))
    );
    const supabase = remote();
    if (!supabase) return null;
    return saveOwnCommissionRates(supabase, currentUserId, rates);
  };

  const addResource = (resource: Omit<ResourceItem, "id" | "updatedAt">) => {
    recordMutation();
    const created: ResourceItem = {
      ...resource,
      id: createId(),
      updatedAt: "Justo ahora",
    };
    setResources((prev) => [created, ...prev]);
    const supabase = remote();
    if (supabase && currentUserId) {
      void saveResource(supabase, flavorKey(), created, currentUserId).then((err) =>
        reportSaveError("guardar recurso", err)
      );
    }
    pushAudit("resources", "agregó recurso", resource.title, resource.kind);
  };

  useEffect(() => {
    const next: Record<string, string> = {};
    for (const message of messages) {
      if (!message.createdAt) continue;
      const prev = next[message.channelId];
      if (!prev || message.createdAt > prev) next[message.channelId] = message.createdAt;
    }
    latestByChannel.current = next;
  }, [messages]);

  const mergeIncoming = (message: TeamMessage) => {
    setMessages((prev) =>
      prev.some((item) => item.id === message.id)
        ? prev.map((item) =>
            item.id === message.id ? { ...message, sendState: item.sendState === "failed" ? "failed" : "sent" } : item
          )
        : [...prev, message]
    );
  };

  const backfillChannel = async (channelId: string) => {
    const supabase = getSupabaseClient();
    if (!supabase || useMocks || !channelId) return;
    if (isSupabaseConfigured() && !allowedFlavorIds.includes(flavorIdRef.current)) return;
    const after = latestByChannel.current[channelId];
    if (!after) return;
    const rows = await fetchChannelPage(supabase, channelId, {
      after,
      limit: 50,
      flavorId: flavorIdRef.current,
    });
    if (rows.length === 0) return;
    setMessages((prev) => {
      const ids = new Set(prev.map((item) => item.id));
      return [...prev, ...rows.filter((row) => !ids.has(row.id))];
    });
  };

  useEffect(() => {
    backfillRef.current = backfillChannel;
  });

  const markChannelRead = (channelId: string) => {
    if (!channelId || !currentUserId) return;
    const nowIso = new Date().toISOString();
    setChannelReads((prev) => ({
      ...prev,
      [channelId]: {
        ...(prev[channelId] ?? {}),
        [currentUserId]: nowIso,
      },
    }));
    const supabase = remote();
    if (supabase) {
      void markChannelReadRemote(supabase, flavorKey(), channelId, currentUserId);
    }
  };

  const focusChannel = async (channelId: string) => {
    if (isSupabaseConfigured() && !allowedFlavorIds.includes(flavorIdRef.current)) return;
    openChannelRef.current = channelId;
    markChannelRead(channelId);
    const matchingChannel = chatChannelsRef.current.find((c) => c.id === channelId);
    if (matchingChannel?.clientId) {
      touchRecentClient(matchingChannel.clientId);
    } else if (clients.some((c) => c.id === channelId)) {
      touchRecentClient(channelId);
    }
    const supabase = getSupabaseClient();
    if (!supabase || useMocks) return;
    await ensureRealtimeAuth(supabase);
    if (!channelPages.current[channelId]) {
      const cachedForChannel = messagesRef.current.filter(
        (m) => m.channelId === channelId && m.createdAt
      );
      if (cachedForChannel.length > 0) {
        // Si ya tenemos mensajes cacheados en este canal, solo traemos el delta nuevo (`after`)
        const sorted = [...cachedForChannel].sort((a, b) =>
          (a.createdAt || "").localeCompare(b.createdAt || "")
        );
        const latestIso = sorted[sorted.length - 1]?.createdAt;
        const oldestIso = sorted[0]?.createdAt;
        channelPages.current[channelId] = {
          oldest: oldestIso,
          hasMore: true,
        };
        if (latestIso) {
          const freshRows = await fetchChannelPage(supabase, channelId, {
            after: latestIso,
            limit: 50,
            flavorId: flavorIdRef.current,
          });
          if (freshRows.length > 0) {
            setMessages((prev) => {
              const ids = new Set(prev.map((item) => item.id));
              return [...prev, ...freshRows.filter((row) => !ids.has(row.id))];
            });
          }
        }
      } else {
        const rows = await fetchChannelPage(supabase, channelId, {
          limit: 50,
          flavorId: flavorIdRef.current,
        });
        setMessages((prev) => {
          const pending = prev.filter(
            (message) =>
              message.channelId === channelId &&
              (message.sendState === "sending" || message.sendState === "failed")
          );
          const pendingIds = new Set(pending.map((message) => message.id));
          return [
            ...prev.filter((message) => message.channelId !== channelId),
            ...rows.filter((row) => !pendingIds.has(row.id)),
            ...pending,
          ];
        });
        channelPages.current[channelId] = {
          oldest: rows[0]?.createdAt,
          hasMore: rows.length === 50,
        };
      }
    }
    messageUnsubRef.current();
    messageUnsubRef.current = subscribeOpenMessages(
      supabase,
      flavorIdRef.current,
      channelId,
      (event, message, id) => {
        if (event === "DELETE") {
          setMessages((prev) => prev.filter((item) => item.id !== id));
          return;
        }
        if (message) mergeIncoming(message);
      },
      (status) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          sawMessageDrop.current = true;
        }
        if (status === "SUBSCRIBED" && sawMessageDrop.current) {
          sawMessageDrop.current = false;
          void backfillRef.current(channelId);
        }
      }
    );
  };

  const revealMessage = async (channelId: string, messageId: string) => {
    await focusChannel(channelId);
    const supabase = getSupabaseClient();
    if (!supabase || useMocks) {
      return messagesRef.current.some((message) => message.id === messageId);
    }
    const absorb = (rows: TeamMessage[]) => {
      const known = new Set(messagesRef.current.map((message) => message.id));
      const fresh = rows.filter((row) => !known.has(row.id));
      if (fresh.length === 0) return false;
      messagesRef.current = [...fresh, ...messagesRef.current];
      setMessages(messagesRef.current);
      return true;
    };
    absorb(await fetchChannelPage(supabase, channelId, {
      limit: 50,
      flavorId: flavorIdRef.current,
    }));
    if (messagesRef.current.some((message) => message.id === messageId)) return true;
    for (let page = 0; page < 20; page += 1) {
      if (messagesRef.current.some((message) => message.id === messageId)) return true;
      const oldest = messagesRef.current
        .filter((message) => message.channelId === channelId && message.createdAt)
        .map((message) => message.createdAt as string)
        .sort()[0];
      if (!oldest) return false;
      const rows = await fetchChannelPage(supabase, channelId, {
        before: oldest,
        limit: 50,
        flavorId: flavorIdRef.current,
      });
      if (rows.length === 0) return false;
      const known = new Set(messagesRef.current.map((message) => message.id));
      const fresh = rows.filter((row) => !known.has(row.id));
      if (fresh.length === 0) return false;
      messagesRef.current = [...fresh, ...messagesRef.current];
      setMessages(messagesRef.current);
      if (fresh.some((row) => row.id === messageId)) return true;
    }
    return false;
  };

  const addTaskComment = async (taskId: string, body: string) => {
    const text = body.trim();
    if (!text) return "Escribí un comentario.";
    const supabase = remote();
    if (!supabase || !currentUserId) return "Sin conexión";
    const { error } = await supabase.from("task_comments").insert({
      task_id: taskId,
      flavor_id: flavorKey(),
      author_id: currentUserId,
      body: text,
    });
    if (error) {
      console.error("[tareas] comentario:", error.message);
      return error.message;
    }
    const targetTask = tasks.find((t) => t.id === taskId);
    pushAudit(
      detectCurrentSection("tasks"),
      "comentó tarea",
      targetTask?.title ?? "Tarea",
      text.slice(0, 80)
    );
    return null;
  };

  const loadOlderMessages = async (channelId: string) => {
    const page = channelPages.current[channelId];
    const supabase = getSupabaseClient();
    if (!supabase || useMocks || !page?.hasMore || !page.oldest) return;
    const rows = await fetchChannelPage(supabase, channelId, {
      before: page.oldest,
      limit: 50,
      flavorId: flavorIdRef.current,
    });
    channelPages.current[channelId] = {
      oldest: rows[0]?.createdAt ?? page.oldest,
      hasMore: rows.length === 50,
    };
    setMessages((prev) => {
      const ids = new Set(prev.map((item) => item.id));
      return [...rows.filter((row) => !ids.has(row.id)), ...prev];
    });
  };

  const deliverMessage = async (message: TeamMessage) => {
    const supabase = remote();
    if (!supabase || !currentUserId) {
      setMessages((prev) =>
        prev.map((item) => (item.id === message.id ? { ...item, sendState: "failed" } : item))
      );
      return;
    }
    if (message.authorId !== currentUserId) {
      setMessages((prev) => prev.filter((item) => item.id !== message.id));
      return;
    }
    const { error, permanent } = await saveMessage(supabase, flavorKey(), message, currentUserId);
    if (error) console.error("[chat] no se envió:", error);
    const retryable = Boolean(error) && !permanent;
    setMessages((prev) =>
      prev.map((item) =>
        item.id === message.id
          ? {
              ...item,
              sendState: error ? "failed" : "sent",
              sendError: error ?? undefined,
              pendingSync: retryable,
            }
          : item
      )
    );
  };

  const messagesRef = useRef(messages);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  const retryMessage = async (messageId: string) => {
    const message = messages.find((item) => item.id === messageId);
    if (!message || !currentUserId || message.authorId !== currentUserId) return;
    setMessages((prev) =>
      prev.map((item) =>
        item.id === messageId ? { ...item, sendState: "sending", pendingSync: true } : item
      )
    );
    await deliverMessage({ ...message, sendState: "sending", pendingSync: true });
  };

  const loadClientNotes = async (clientId: string) => {
    const supabase = getSupabaseClient();
    if (!supabase || useMocks) return;
    const notes = await fetchClientNotes(supabase, clientId);
    setClientNotes((prev) => [
      ...prev.filter((note) => note.clientId !== clientId),
      ...notes,
    ]);
  };

  const saveMessageToClient = async (messageId: string, clientId: string) => {
    const message = messages.find((item) => item.id === messageId);
    const supabase = getSupabaseClient();
    if (!message || !supabase || !currentUserId || useMocks) return false;
    return insertClientNote(supabase, flavorKey(), {
      clientId,
      sourceChannelId: message.channelId,
      sourceMessageId: message.id,
      authorId: message.authorId,
      authorName: members.find((member) => member.id === message.authorId)?.name ?? "Equipo",
      body: formatMessageForClientNote(message.content),
      originalAt: message.createdAt || new Date().toISOString(),
      savedBy: currentUserId,
    });
  };

  const removeClientNote = async (noteId: string) => {
    setClientNotes((prev) => prev.filter((note) => note.id !== noteId));
    const supabase = getSupabaseClient();
    if (!supabase || useMocks) return;
    const ok = await deleteClientNote(supabase, noteId);
    if (!ok) void loadClientNotes(clientNotes.find((note) => note.id === noteId)?.clientId ?? "");
  };

  const sendMessage = (
    channelId: string,
    content: string,
    options?: { linkedTaskId?: string; isMeetingInvite?: boolean; replyToId?: string }
  ) => {
    if (!content.trim()) return;
    recordMutation();
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const authorId = currentUser?.id ?? "m1";

    const newMsg: TeamMessage = {
      id: createId(),
      channelId,
      authorId,
      content: content.trim(),
      timestamp: `${hh}:${mm}`,
      linkedTaskId: options?.linkedTaskId,
      replyToId: options?.replyToId,
      isMeetingInvite: options?.isMeetingInvite,
      pendingSync: false,
      sendState: "sending",
      createdAt: now.toISOString(),
    };
    setMessages((prev) => [...prev, newMsg]);
    markChannelRead(channelId);
    const matchingChannel = chatChannelsRef.current.find((c) => c.id === channelId);
    if (matchingChannel?.clientId) touchRecentClient(matchingChannel.clientId);
    else if (clients.some((c) => c.id === channelId)) touchRecentClient(channelId);
    const direct = chatChannels.some(
      (channel) => channel.id === channelId && channel.kind === "dm"
    );
    // Client channels use RLS-filtered Postgres Changes, never agency broadcast.
    if (direct || channelId === "general") {
      teamRealtimeRef.current?.publish(newMsg, direct ? "direct" : "shared");
    }
    void deliverMessage(newMsg);

    const trimmedMsg = content.trim();
    const hasAttachments = /\[adjunto:|https?:\/\/[^\s]*storage/i.test(trimmedMsg);
    enqueueClientActivity({
      category: "chat",
      action: "chat.message_sent",
      entity_type: "chat",
      entity_id: channelId,
      entity_label: matchingChannel?.name ?? channelId,
      metadata: {
        channel: channelId,
        chatType: matchingChannel?.kind ?? (channelId === "general" ? "general" : "client"),
        clientId: matchingChannel?.clientId ?? null,
        length: trimmedMsg.length,
        hasAttachments,
      },
    });

    const channel = chatChannels.find((item) => item.id === channelId);
    const who = currentUser?.name ?? "Equipo";
    const channelLabel =
      channelId === "general"
        ? "#General del equipo"
        : `#${clients.find((client) => client.id === (channel?.clientId || channelId))?.name || channel?.name || "Cliente"}`;

    if (options?.isMeetingInvite && useMocks) {
      // En mocks el aviso es local; en producción lo envía task-push (push + email + notificación).
      const meetRecipients =
        channel?.kind === "dm"
          ? members.filter(
              (member) =>
                channel.participantIds.includes(member.id) &&
                member.id !== authorId &&
                !member.isAgent
            )
          : members.filter(
              (member) =>
                member.id !== authorId &&
                !member.isAgent &&
                (!channel?.memberIds ||
                  channel.memberIds.length === 0 ||
                  channel.memberIds.includes(member.id))
            );
      const meetTitle =
        channel?.kind === "dm"
          ? `${who} · Invitación a Meet directo`
          : `${who} inició un Meet en ${channelLabel}`;
      meetRecipients.forEach((member) => {
        publishNotice({
          id: createId(),
          recipientId: member.id,
          actorId: authorId,
          kind: "team_message",
          title: meetTitle,
          body: formatMessagePreview(content, 140),
          href: `/team?channel=${encodeURIComponent(channelId)}&message=${newMsg.id}`,
          createdAt: "Justo ahora",
          read: false,
        });
      });
    } else if (useMocks) {
      const mentioned = members.filter(
        (member) =>
          member.id !== authorId &&
          new RegExp(`(?:^|\\s)@${member.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=$|[\\s.,;:!?])`, "i").test(
            content
          )
      );
      const recipients = channel?.kind === "dm"
        ? members.filter((member) => channel.participantIds.includes(member.id) && member.id !== authorId)
        : mentioned;
      const title = channel?.kind === "dm"
        ? `${who} · Mensaje directo`
        : channelId === "general"
          ? `${who} en #General del equipo`
          : `${who} en ${channelLabel} (cliente)`;
      recipients.forEach((member) => {
        publishNotice({
          id: createId(),
          recipientId: member.id,
          actorId: authorId,
          kind: "team_message",
          title,
          body: formatMessagePreview(content, 140),
          href: `/team?channel=${encodeURIComponent(channelId)}&message=${newMsg.id}`,
          createdAt: "Justo ahora",
          read: false,
        });
      });
    }
  };

  const rememberChannel = (channel: ChatChannel | null) => {
    if (!channel) return null;
    setChatChannels((prev) =>
      prev.some((item) => item.id === channel.id)
        ? prev.map((item) => (item.id === channel.id ? channel : item))
        : [...prev, channel]
    );
    if (channel.kind === "dm") teamRealtimeRef.current?.watchDirect(channel.id);
    return channel.id;
  };

  const openDirectMessage = async (otherId: string) => {
    const supabase = getSupabaseClient();
    if (!supabase || useMocks) {
      const id = `dm_${[currentUserId, otherId].sort().join("_")}`;
      return rememberChannel({
        id,
        kind: "dm",
        name: "",
        participantIds: [currentUserId, otherId].filter((id): id is string => Boolean(id)),
      });
    }
    return rememberChannel(
      await openDirectMessageRemote(supabase, otherId, activeFlavor.id)
    );
  };

  const createClientChat = async (input: {
    clientId?: string;
    name?: string;
    memberIds?: string[] | null;
  }) => {
    const supabase = getSupabaseClient();
    const cleanMembers =
      input.memberIds && input.memberIds.length > 0 ? input.memberIds : null;
    if (!supabase || useMocks) {
      const id = input.clientId || createId();
      return rememberChannel({
        id,
        kind: "client",
        name: input.name?.trim() || "",
        clientId: input.clientId,
        participantIds: [],
        memberIds: cleanMembers,
      });
    }
    return rememberChannel(
      await createClientChatRemote(supabase, {
        ...input,
        memberIds: cleanMembers,
        flavorId: activeFlavor.id,
      })
    );
  };

  const updateChatMembers = async (channelId: string, memberIds: string[] | null) => {
    if (channelId === "general") return false;
    const cleanMembers = memberIds && memberIds.length > 0 ? memberIds : null;
    const supabase = getSupabaseClient();
    if (!supabase || useMocks) {
      const exists = chatChannels.some((channel) => channel.id === channelId);
      if (exists) {
        setChatChannels((prev) =>
          prev.map((channel) =>
            channel.id === channelId ? { ...channel, memberIds: cleanMembers } : channel
          )
        );
      } else {
        const client = clients.find((c) => c.id === channelId);
        rememberChannel({
          id: channelId,
          kind: "client",
          name: client?.name || "",
          clientId: client?.id,
          participantIds: [],
          memberIds: cleanMembers,
        });
      }
      return true;
    }
    const updated = await updateClientChatMembersRemote(
      supabase,
      channelId,
      cleanMembers,
      activeFlavor.id
    );
    if (!updated) return false;
    rememberChannel(updated);
    return true;
  };

  const setChannelArchived = async (channelId: string, archived: boolean) => {
    if (channelId === "general") return false;
    const supabase = getSupabaseClient();
    if (!supabase || useMocks) {
      setChatChannels((prev) =>
        prev.map((channel) =>
          channel.id === channelId
            ? { ...channel, archivedAt: archived ? new Date().toISOString() : null }
            : channel
        )
      );
      return true;
    }
    let targetId = channelId;
    const known = chatChannels.find((channel) => channel.id === channelId);
    if (!known) {
      const created = await createClientChatRemote(supabase, {
        clientId: channelId,
        flavorId: activeFlavor.id,
      });
      if (!created) return false;
      rememberChannel(created);
      targetId = created.id;
    }
    const updated = await setChatArchivedRemote(supabase, targetId, archived);
    if (!updated) return false;
    rememberChannel(updated);
    return true;
  };

  const deleteChatChannel = async (channelId: string) => {
    if (channelId === "general") return false;
    const supabase = getSupabaseClient();
    if (!supabase || useMocks) {
      setChatChannels((prev) =>
        prev.map((channel) =>
          channel.id === channelId
            ? { ...channel, deletedAt: new Date().toISOString(), archivedAt: null }
            : channel
        )
      );
      setMessages((prev) => prev.filter((message) => message.channelId !== channelId));
      return true;
    }
    let targetId = channelId;
    if (!chatChannels.some((channel) => channel.id === channelId)) {
      const created = await createClientChatRemote(supabase, {
        clientId: channelId,
        flavorId: activeFlavor.id,
      });
      if (!created) return false;
      targetId = created.id;
    }
    const ok = await deleteClientChatRemote(supabase, targetId);
    if (!ok) return false;
    setChatChannels((prev) =>
      prev.map((channel) =>
        channel.id === targetId || channel.id === channelId
          ? { ...channel, deletedAt: new Date().toISOString(), archivedAt: null }
          : channel
      )
    );
    setMessages((prev) =>
      prev.filter((message) => message.channelId !== targetId && message.channelId !== channelId)
    );
    return true;
  };

  const markNotificationRead = (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
    const supabase = remote();
    if (supabase) void markNotificationReadRemote(supabase, id);
  };

  const markNotificationsMatching = (needle: string) => {
    const hits = notifications.filter((item) => !item.read && item.href.includes(needle));
    hits.forEach((item) => markNotificationRead(item.id));
  };

  const markAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    const supabase = remote();
    if (supabase && currentUserId) {
      void markAllNotificationsReadRemote(supabase, currentUserId);
    }
  };

  const visibleMembers = useMocks
    ? members.map((member) =>
        member.id === currentUserId
          ? { ...member, status: isBusy ? ("meeting" as const) : ("online" as const) }
          : member
      )
    : members.map((member) => {
        const liveStatus = presenceMap[member.id];
        if (member.id === currentUserId) {
          return {
            ...member,
            status: isBusy ? ("meeting" as const) : ("online" as const),
          };
        }
        return {
          ...member,
          status: liveStatus ?? ("offline" as const),
        };
      });
  const visibleCurrentUser =
    visibleMembers.find((member) => member.id === currentUserId) ?? null;

  return (
    <AppContext.Provider
      value={{
        selectedFlavorId,
        activeFlavor,
        members: visibleMembers,
        currentUserId,
        currentUser: visibleCurrentUser,
        clients,
        tasks,
        resources,
        messages,
        notifications,
        auditLog,
        activeClientFilter,
        onlyMyTasks,
        searchQuery,
        searchScope,
        themePreference,
        resolvedTheme,
        isOffline,
        isBusy,
        pendingMutations,
        isNewModalOpen,
        newModalInitialDate,
        floatingVideo,
        resourceCategories,
        industryCategories,
        recentClientIds,
        prioritizedClientIds,
        pushPermission,
        syncError,
        hydrated,
        authReady,
        taskReads,
        channelReads,
        allowedFlavorIds,
        accountApprovalGate,
        selectFlavor,
        switchAgency,
        clearFlavor,
        loginAs,
        loginWithEmail,
        requestFlavorAccessWithCredentials,
        registerMember,
        updateOwnProfile,
        updateOwnAvatar,
        updateAnydeskId,
        updateMeetEmail,
        updateOwnUsername,
        changeOwnPassword,
        notifyIncomingEmail,
        logout,
        setActiveClientFilter,
        touchRecentClient,
        isClientPrioritized,
        toggleClientPriority,
        setOnlyMyTasks,
        setSearchQuery,
        setSearchScope,
        setThemePreference,
        toggleBusy,
        setNewModalOpen,
        openNewTaskModal,
        openFloatingVideo,
        closeFloatingVideo,
        toggleSubtask,
        updateTaskStatus,
        assignTaskTo,
        moveTaskDay,
        moveTaskToDayOfMonth,
        moveTaskToDate,
        updateTaskFields,
        duplicateTask,
        deleteTask,
        addTask,
        canUndoTask: taskUndoStack.length > 0,
        undoTaskCount: taskUndoStack.length,
        lastUndoTaskLabel:
          taskUndoStack.length > 0 ? taskUndoStack[taskUndoStack.length - 1].label : null,
        undoLastTaskAction,
        addClient,
        archiveClient,
        restoreClient,
        deleteClient,
        previewClientDelete,
        updateClientFields,
        updateClientDossier,
        patchClientDossier,
        recordDossierHistory,
        addDirectClientNote,
        toggleClientNotePinned,
        addResource,
        updateResource,
        deleteResource,
        addResourceCategory,
        removeResourceCategory,
        addIndustryCategory,
        removeIndustryCategory,
        markTaskRead,
        updateOwnCommissionRates,
        sendMessage,
        markChannelRead,
        chatChannels,
        openDirectMessage,
        createClientChat,
        updateChatMembers,
        setChannelArchived,
        deleteChatChannel,
        focusChannel,
        loadOlderMessages,
        revealMessage,
        addTaskComment,
        markNotificationsMatching,
        retryMessage,
        clientNotes,
        loadClientNotes,
        saveMessageToClient,
        removeClientNote,
        markNotificationRead,
        markAllNotificationsRead,
        requestPushPermission,
        clearSyncError,
        syncNow,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppStore() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useAppStore debe usarse dentro de AppProvider");
  }
  return ctx;
}
