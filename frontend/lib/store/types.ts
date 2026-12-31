import type { ProfileIconId } from "@/components/ui/ProfileIcon";
import type { PendingFlavorSelection } from "@/lib/auth/flavorPicker";
import type { AgencyFlavor } from "../flavorPublic";
import type {
  AuditEntry,
  ChannelReadMap,
  ChatChannel,
  Client,
  ClientDossier,
  ClientSavedNote,
  CommissionRates,
  NotificationItem,
  ResourceItem,
  TaskItem,
  TaskStatus,
  TeamMember,
  TeamMessage,
} from "../types";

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

export type TaskUndoEntry =
  | { kind: "create"; taskId: string; label: string; timestamp: number }
  | { kind: "delete"; previous: TaskItem; label: string; timestamp: number }
  | {
      kind: "update";
      previous: TaskItem;
      label: string;
      timestamp: number;
      coalesceKey?: string;
    };

export const MAX_TASK_UNDO = 30;

export type SearchScope = "all" | "clients" | "tasks" | "resources" | "messages";
export type TimeTheme = "morning" | "afternoon" | "night";
export type ThemePreference = "auto" | TimeTheme;

export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION || "v0.6.0";
export const APP_BUILD_REF = process.env.NEXT_PUBLIC_APP_BUILD_REF || "";

export interface AppState {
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
  /** Paso post-login cuando el usuario pertenece a 2+ flavors. */
  pendingFlavorSelection: PendingFlavorSelection | null;
}

export interface AppContextValue extends AppState {
  selectFlavor: (flavorId: string) => void;
  switchAgency: (flavorId: string) => Promise<{ ok: boolean; error?: string }>;
  confirmFlavorSelection: (
    flavorId: string,
    rememberForToday?: boolean
  ) => Promise<{ ok: boolean; error?: string }>;
  cancelFlavorSelection: () => void;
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
