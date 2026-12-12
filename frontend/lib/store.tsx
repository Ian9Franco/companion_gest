"use client";

import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import {
  AppSection,
  AuditEntry,
  Client,
  ClientDossier,
  NotificationItem,
  ResourceItem,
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
import { ENV_CONFIG } from "./supabase/config";
import { getSupabaseClient } from "./supabase/client";
import { AgencyFlavor, getFlavorById } from "./flavors";

export type SearchScope = "all" | "clients" | "tasks" | "resources" | "messages";
export type TimeTheme = "morning" | "afternoon" | "night";
export type ThemePreference = "auto" | TimeTheme;

export const APP_VERSION = "v0.2.0";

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
  pendingMutations: number;
  isNewModalOpen: boolean;
  pushPermission: NotificationPermission | "unsupported";
}

interface AppContextValue extends AppState {
  selectFlavor: (flavorId: string) => void;
  clearFlavor: () => void;
  loginAs: (memberId: string) => void;
  loginWithEmail: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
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
  notifyIncomingEmail: (fromName: string, subject: string) => void;
  logout: () => void;
  setActiveClientFilter: (clientId: string | "all") => void;
  setOnlyMyTasks: (val: boolean) => void;
  setSearchQuery: (q: string) => void;
  setSearchScope: (scope: SearchScope) => void;
  setThemePreference: (pref: ThemePreference) => void;
  toggleOffline: () => void;
  setNewModalOpen: (open: boolean) => void;
  toggleSubtask: (taskId: string, subtaskId: string) => void;
  updateTaskStatus: (taskId: string, status: TaskStatus) => void;
  assignTaskTo: (taskId: string, memberId: string) => void;
  moveTaskDay: (taskId: string, dayIndex: number) => void;
  moveTaskToDayOfMonth: (taskId: string, planDay: number) => void;
  updateTaskFields: (taskId: string, patch: Partial<TaskItem>) => void;
  duplicateTask: (taskId: string) => void;
  deleteTask: (taskId: string) => void;
  addTask: (task: Omit<TaskItem, "id" | "createdBy">) => void;
  addClient: (client: Omit<Client, "id">) => void;
  updateClientFields: (clientId: string, patch: Partial<Client>) => void;
  updateClientDossier: (clientId: string, dossier: ClientDossier) => void;
  addResource: (resource: Omit<ResourceItem, "id" | "updatedAt">) => void;
  sendMessage: (
    channelId: string,
    content: string,
    options?: { linkedTaskId?: string; isMeetingInvite?: boolean }
  ) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  requestPushPermission: () => Promise<void>;
  syncNow: () => void;
}

const STORAGE_KEY = "companion_palo_alto_v2";
const FLAVOR_STORAGE_KEY = "companion_selected_flavor_v1";
const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const useMocks = ENV_CONFIG.enableMockData;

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

  const [activeClientFilter, setActiveClientFilter] = useState<string | "all">("all");
  const [onlyMyTasks, setOnlyMyTasks] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchScope, setSearchScope] = useState<SearchScope>("all");
  const [themePreference, setThemePreference] = useState<ThemePreference>("auto");
  const [resolvedTheme, setResolvedTheme] = useState<TimeTheme>("morning");
  const [isOffline, setIsOffline] = useState(false);
  const [pendingMutations, setPendingMutations] = useState(0);
  const [isNewModalOpen, setNewModalOpen] = useState(false);
  const [pushPermission, setPushPermission] = useState<NotificationPermission | "unsupported">("default");
  const [hydrated, setHydrated] = useState(false);
  const remoteReadyRef = useRef(false);
  const skipRemotePushRef = useRef(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        if (typeof window !== "undefined" && "Notification" in window) {
          setPushPermission(Notification.permission);
        } else {
          setPushPermission("unsupported");
        }
        const savedFlavor = localStorage.getItem(FLAVOR_STORAGE_KEY);
        if (savedFlavor) {
          setSelectedFlavorId(savedFlavor);
        }
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed.members)) setMembers(parsed.members);
          if ("currentUserId" in parsed) setCurrentUserId(parsed.currentUserId);
          if (Array.isArray(parsed.clients)) setClients(parsed.clients);
          if (Array.isArray(parsed.tasks)) setTasks(parsed.tasks);
          if (Array.isArray(parsed.resources)) setResources(parsed.resources);
          if (Array.isArray(parsed.messages)) setMessages(parsed.messages);
          if (Array.isArray(parsed.notifications)) setNotifications(parsed.notifications);
          if (Array.isArray(parsed.auditLog)) setAuditLog(parsed.auditLog);
        }
      } catch {
        // Ignorar errores de lectura local
      } finally {
        setHydrated(true);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const activeFlavorKey =
      selectedFlavorId ?? ENV_CONFIG.activeFlavor ?? "palo-alto";

    const loadSupabaseWorkspace = async () => {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const user = sessionData.session?.user;
        if (user) {
          setCurrentUserId(user.id);
          // Garantiza que el usuario autenticado tenga su fila en profiles (sin pisar su avatar)
          const meta = user.user_metadata ?? {};
          await supabase.from("profiles").upsert(
            {
              id: user.id,
              flavor_id: activeFlavorKey,
              display_name: meta.display_name || user.email?.split("@")[0] || "Usuario",
              email: user.email || "",
              role: meta.role || "Colaborador",
              profile_icon: meta.profile_icon || "sparkles",
              profile_color: meta.profile_color || "#D9A7A8",
              anydesk_id: meta.anydesk_id || "",
              status: "online",
            },
            { onConflict: "id", ignoreDuplicates: true }
          );
        }

        const { data: profiles, error: profilesError } = await supabase
          .from("profiles")
          .select("*")
          .eq("flavor_id", activeFlavorKey);

        if (profilesError) {
          console.warn("[Supabase profiles]", profilesError.message);
        }

        if (Array.isArray(profiles) && profiles.length > 0) {
          const mapped: TeamMember[] = profiles.map((p) => ({
            id: p.id,
            name: p.display_name || "Usuario",
            email: p.email || "",
            role: p.role || "Colaborador",
            icon: (p.profile_icon as ProfileIconId) || "sparkles",
            color: p.profile_color || "#D9A7A8",
            avatarUrl: p.avatar_url || undefined,
            status: (p.status as TeamMember["status"]) || "online",
            anydeskId: p.anydesk_id || undefined,
          }));
          setMembers(mapped);
        }

        const { data: snap, error: snapError } = await supabase
          .from("workspace_snapshots")
          .select("*")
          .eq("flavor_id", activeFlavorKey)
          .maybeSingle();

        if (snapError) {
          console.warn("[Supabase workspace_snapshots]", snapError.message);
        }

        if (snap) {
          skipRemotePushRef.current = true;
          if (Array.isArray(snap.clients)) setClients(snap.clients as Client[]);
          if (Array.isArray(snap.tasks)) setTasks(snap.tasks as TaskItem[]);
          if (Array.isArray(snap.resources)) setResources(snap.resources as ResourceItem[]);
          if (Array.isArray(snap.messages)) setMessages(snap.messages as TeamMessage[]);
          if (Array.isArray(snap.audit_log)) setAuditLog(snap.audit_log as AuditEntry[]);
        } else if (user && !snapError) {
          // Primera vez: subir estado local actual a workspace_snapshots
          await supabase.from("workspace_snapshots").upsert({
            flavor_id: activeFlavorKey,
            clients,
            tasks,
            resources,
            messages,
            audit_log: auditLog,
            updated_at: new Date().toISOString(),
          });
        }
        remoteReadyRef.current = true;
      } catch {
        // Silencioso si aún no corrieron las migraciones en Supabase
      }
    };

    loadSupabaseWorkspace();

    const channel = supabase
      .channel(`workspace_sync_${activeFlavorKey}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "profiles",
          filter: `flavor_id=eq.${activeFlavorKey}`,
        },
        () => {
          loadSupabaseWorkspace();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "workspace_snapshots",
          filter: `flavor_id=eq.${activeFlavorKey}`,
        },
        (payload) => {
          const next = payload.new as Record<string, unknown> | undefined;
          if (!next) return;
          skipRemotePushRef.current = true;
          if (Array.isArray(next.clients)) setClients(next.clients as Client[]);
          if (Array.isArray(next.tasks)) setTasks(next.tasks as TaskItem[]);
          if (Array.isArray(next.resources)) setResources(next.resources as ResourceItem[]);
          if (Array.isArray(next.messages)) setMessages(next.messages as TeamMessage[]);
          if (Array.isArray(next.audit_log)) setAuditLog(next.audit_log as AuditEntry[]);
        }
      )
      .subscribe();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setCurrentUserId(session.user.id);
        loadSupabaseWorkspace();
      } else {
        setCurrentUserId(null);
      }
    });

    return () => {
      sub.subscription.unsubscribe();
      supabase.removeChannel(channel);
    };
  }, [selectedFlavorId]);

  useEffect(() => {
    if (!hydrated || !remoteReadyRef.current || !currentUserId) return;
    if (skipRemotePushRef.current) {
      skipRemotePushRef.current = false;
      return;
    }
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const activeFlavorKey =
      selectedFlavorId ?? ENV_CONFIG.activeFlavor ?? "palo-alto";

    const timer = setTimeout(() => {
      supabase
        .from("workspace_snapshots")
        .upsert({
          flavor_id: activeFlavorKey,
          clients,
          tasks,
          resources,
          messages,
          audit_log: auditLog,
          updated_at: new Date().toISOString(),
        })
        .then(() => {});
    }, 450);

    return () => clearTimeout(timer);
  }, [clients, tasks, resources, messages, auditLog, currentUserId, hydrated, selectedFlavorId]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          members,
          currentUserId,
          clients,
          tasks,
          resources,
          messages,
          notifications,
          auditLog,
        })
      );
    } catch {
      // Ignorar cuota excedida
    }
  }, [members, currentUserId, clients, tasks, resources, messages, notifications, auditLog, hydrated]);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute(
        "data-flavor",
        selectedFlavorId || "palo-alto"
      );
    }
  }, [selectedFlavorId]);

  useEffect(() => {
    const applyTheme = () => {
      const next: TimeTheme =
        themePreference === "auto" ? detectTimeTheme() : themePreference;
      setResolvedTheme(next);
      if (typeof document !== "undefined") {
        document.documentElement.setAttribute("data-theme", next);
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
    if (typeof window !== "undefined") {
      localStorage.setItem(FLAVOR_STORAGE_KEY, flavorId);
    }
  };

  const clearFlavor = () => {
    setSelectedFlavorId(null);
    if (typeof window !== "undefined") {
      localStorage.removeItem(FLAVOR_STORAGE_KEY);
    }
  };

  const currentUser = members.find((m) => m.id === currentUserId) ?? null;

  const fireBrowserNotification = (title: string, body: string) => {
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
    if (typeof window === "undefined" || !("Notification" in window)) {
      setPushPermission("unsupported");
      return;
    }
    const perm = await Notification.requestPermission();
    setPushPermission(perm);
    if (perm === "granted") {
      fireBrowserNotification(
        "Palo Alto · Notificaciones activadas",
        "Recibirás avisos cuando te asignen tareas o lleguen mensajes del equipo."
      );
    }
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
    setAuditLog((prev) => [
      {
        id: `aud_${Date.now()}`,
        section,
        actorName: currentUser?.name ?? "Sistema",
        action,
        target,
        detail,
        timestamp: `Hoy ${hh}:${mm}`,
      },
      ...prev.slice(0, 120),
    ]);
  };

  const recordMutation = () => {
    if (isOffline) {
      setPendingMutations((n) => n + 1);
    } else {
      setPendingMutations((n) => n + 1);
      setTimeout(() => {
        setPendingMutations((n) => Math.max(0, n - 1));
      }, 650);
    }
  };

  const loginAs = (memberId: string) => {
    setCurrentUserId(memberId);
  };

  const loginWithEmail = async (email: string, password: string) => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return { ok: false, error: "Supabase no está configurado." };
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error || !data.user) {
      return {
        ok: false,
        error: error?.message ?? "No se pudo iniciar sesión.",
      };
    }

    // Asegurar que exista su fila en public.profiles
    const meta = data.user.user_metadata ?? {};
    await supabase.from("profiles").upsert({
      id: data.user.id,
      flavor_id: ENV_CONFIG.activeFlavor,
      display_name: meta.display_name || email.split("@")[0],
      email: data.user.email || email.trim(),
      role: meta.role || "Colaborador",
      profile_icon: meta.profile_icon || "sparkles",
      profile_color: meta.profile_color || "#F6C8E4",
      anydesk_id: meta.anydesk_id || "",
      status: "online",
    });

    setCurrentUserId(data.user.id);
    return { ok: true };
  };

  const logout = () => {
    const supabase = getSupabaseClient();
    if (supabase) {
      supabase.auth.signOut().catch(() => {});
    }
    setCurrentUserId(null);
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
    const iconTaken = members.some((m) => m.icon === input.icon);
    if (iconTaken) {
      return {
        ok: false,
        error: "Ese icono ya está en uso por otro integrante. Elige uno disponible.",
      };
    }

    const flavorKey = selectedFlavorId ?? ENV_CONFIG.activeFlavor;
    const supabase = getSupabaseClient();
    if (supabase) {
      if (!input.password || input.password.length < 6) {
        return {
          ok: false,
          error: "La contraseña debe tener al menos 6 caracteres.",
        };
      }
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
      });

      if (error || !data.user) {
        return {
          ok: false,
          error: error?.message ?? "No se pudo registrar en Supabase Auth.",
        };
      }

      if (data.session) {
        await supabase.from("profiles").upsert({
          id: data.user.id,
          flavor_id: flavorKey,
          display_name: input.name.trim(),
          email: input.email.trim(),
          role: input.role.trim() || "Colaborador",
          profile_icon: input.icon,
          profile_color: input.color,
          avatar_url: input.avatarUrl || "",
          anydesk_id: input.anydeskId?.trim() || "",
          status: "online",
        });
      }

      const newMember: TeamMember = {
        id: data.user.id,
        name: input.name.trim(),
        email: input.email.trim(),
        role: input.role.trim() || "Colaborador",
        icon: input.icon,
        color: input.color,
        avatarUrl: input.avatarUrl,
        status: "online",
        anydeskId: input.anydeskId?.trim(),
      };
      setMembers((prev) =>
        prev.some((m) => m.id === newMember.id) ? prev : [...prev, newMember]
      );

      if (!data.session) {
        return {
          ok: true,
          notice:
            "Usuario creado en Supabase Auth. Revisa tu email para confirmar e iniciar sesión.",
        };
      }

      setCurrentUserId(data.user.id);
      pushAudit("team", "se unió", newMember.name, `Email: ${newMember.email}`);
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
    if (supabase) {
      supabase
        .from("profiles")
        .update({ anydesk_id: clean })
        .eq("id", currentUserId)
        .then(() => {});
    }
    pushAudit("team", "actualizó", "AnyDesk ID", clean);
  };

  const notifyIncomingEmail = (fromName: string, subject: string) => {
    if (!currentUserId) return;
    const notif: NotificationItem = {
      id: `n_${Date.now()}`,
      recipientId: currentUserId,
      actorId: currentUserId,
      kind: "team_message",
      title: `Nuevo mail de ${fromName}`,
      body: subject,
      href: "/team",
      createdAt: "Justo ahora",
      read: false,
    };
    setNotifications((prev) => [notif, ...prev]);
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
    if (supabase) {
      supabase
        .from("profiles")
        .update({ profile_icon: icon, profile_color: color })
        .eq("id", currentUserId)
        .then(() => {});
    }
    return { ok: true };
  };

  const toggleOffline = () => {
    setIsOffline((prev) => {
      const next = !prev;
      if (!next && pendingMutations > 0) {
        setTimeout(() => {
          setPendingMutations(0);
          setMessages((msgs) =>
            msgs.map((m) => (m.pendingSync ? { ...m, pendingSync: false } : m))
          );
        }, 700);
      }
      return next;
    });
  };

  const syncNow = () => {
    if (isOffline) return;
    setPendingMutations(0);
    setMessages((msgs) =>
      msgs.map((m) => (m.pendingSync ? { ...m, pendingSync: false } : m))
    );
  };

  const toggleSubtask = (taskId: string, subtaskId: string) => {
    recordMutation();
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId) return t;
        const subtasks = t.subtasks.map((s) =>
          s.id === subtaskId ? { ...s, done: !s.done } : s
        );
        const allDone = subtasks.length > 0 && subtasks.every((s) => s.done);
        return {
          ...t,
          subtasks,
          status: allDone
            ? "completada"
            : t.status === "completada"
            ? "en_progreso"
            : t.status,
        };
      })
    );
  };

  const updateTaskStatus = (taskId: string, status: TaskStatus) => {
    recordMutation();
    const target = tasks.find((t) => t.id === taskId);
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, status } : t)));
    if (target) {
      pushAudit("planner", "cambió estado", target.title, `Nuevo estado: ${status}`);
    }
  };

  const assignTaskTo = (taskId: string, memberId: string) => {
    recordMutation();
    const targetTask = tasks.find((t) => t.id === taskId);
    const actorName = currentUser?.name ?? "Equipo";
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId) return t;
        const exists = t.assigneeIds.includes(memberId);
        const assigneeIds = exists
          ? t.assigneeIds.filter((id) => id !== memberId)
          : [...t.assigneeIds, memberId];
        return { ...t, assigneeIds };
      })
    );

    if (targetTask && !targetTask.assigneeIds.includes(memberId)) {
      const notif: NotificationItem = {
        id: `n_${Date.now()}`,
        recipientId: memberId,
        actorId: currentUser?.id ?? "m1",
        kind: "task_assigned",
        title: `${actorName} te asignó una tarea`,
        body: targetTask.title,
        href: "/planner",
        createdAt: "Justo ahora",
        read: false,
      };
      setNotifications((prev) => [notif, ...prev]);
      if (memberId === currentUserId) {
        fireBrowserNotification(notif.title, notif.body);
      }
    }
  };

  const moveTaskDay = (taskId: string, dayIndex: number) => {
    const clamped = Math.max(0, Math.min(6, dayIndex));
    recordMutation();
    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, dayIndex: clamped } : t))
    );
  };

  const moveTaskToDayOfMonth = (taskId: string, planDay: number) => {
    const clamped = Math.max(1, Math.min(31, planDay));
    recordMutation();
    const target = tasks.find((t) => t.id === taskId);
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              planDay: clamped,
              dayIndex: new Date(t.planYear, t.planMonth, clamped).getDay() === 0
                ? 6
                : new Date(t.planYear, t.planMonth, clamped).getDay() - 1,
            }
          : t
      )
    );
    if (target) {
      pushAudit("planner", "reprogramó", target.title, `Movida al día ${clamped}`);
    }
  };

  const updateTaskFields = (taskId: string, patch: Partial<TaskItem>) => {
    recordMutation();
    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, ...patch } : t))
    );
  };

  const duplicateTask = (taskId: string) => {
    const source = tasks.find((t) => t.id === taskId);
    if (!source) return;
    recordMutation();
    const copy: TaskItem = {
      ...source,
      id: `t_${Date.now()}`,
      title: `${source.title} (copia)`,
      subtasks: source.subtasks.map((s, i) => ({
        ...s,
        id: `sub_${Date.now()}_${i}`,
      })),
    };
    setTasks((prev) => [copy, ...prev]);
    pushAudit("planner", "duplicó", copy.title, `Copia de ${source.title}`);
  };

  const deleteTask = (taskId: string) => {
    const target = tasks.find((t) => t.id === taskId);
    // Regla de negocio: solo el creador de la tarea puede eliminarla
    if (!target || (currentUserId && target.createdBy !== currentUserId)) {
      return;
    }
    recordMutation();
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    pushAudit("planner", "eliminó", target.title, "Eliminada por su creador");
  };

  const addTask = (task: Omit<TaskItem, "id" | "createdBy">) => {
    recordMutation();
    const creatorId = currentUser?.id ?? "m1";
    const newTask: TaskItem = {
      ...task,
      id: `t_${Date.now()}`,
      createdBy: creatorId,
    };
    setTasks((prev) => [newTask, ...prev]);
    pushAudit("planner", "creó tarea", newTask.title, `Día ${newTask.planDay}`);

    // Notificar a los asignados distintos del creador
    task.assigneeIds
      .filter((id) => id !== creatorId)
      .forEach((recipientId) => {
        const notif: NotificationItem = {
          id: `n_${Date.now()}_${recipientId}`,
          recipientId,
          actorId: creatorId,
          kind: "task_assigned",
          title: `${currentUser?.name ?? "Equipo"} te asignó una tarea`,
          body: newTask.title,
          href: "/planner",
          createdAt: "Justo ahora",
          read: false,
        };
        setNotifications((prev) => [notif, ...prev]);
      });
  };

  const addClient = (client: Omit<Client, "id">) => {
    recordMutation();
    setClients((prev) => [...prev, { ...client, id: `c_${Date.now()}` }]);
    pushAudit("clients", "creó cliente", client.name, `Rubro: ${client.industry}`);
  };

  const updateClientFields = (clientId: string, patch: Partial<Client>) => {
    recordMutation();
    const target = clients.find((c) => c.id === clientId);
    setClients((prev) =>
      prev.map((c) => (c.id === clientId ? { ...c, ...patch } : c))
    );
    if (target) {
      pushAudit("clients", "actualizó", target.name, Object.keys(patch).join(", "));
    }
  };

  const updateClientDossier = (clientId: string, dossier: ClientDossier) => {
    recordMutation();
    const target = clients.find((c) => c.id === clientId);
    setClients((prev) =>
      prev.map((c) => (c.id === clientId ? { ...c, dossier } : c))
    );
    if (target) {
      pushAudit("clients", "actualizó dossier", target.name, "Cambios en ficha 360°");
    }
  };

  const addResource = (resource: Omit<ResourceItem, "id" | "updatedAt">) => {
    recordMutation();
    setResources((prev) => [
      { ...resource, id: `r_${Date.now()}`, updatedAt: "Justo ahora" },
      ...prev,
    ]);
    pushAudit("resources", "agregó recurso", resource.title, resource.kind);
  };

  const sendMessage = (
    channelId: string,
    content: string,
    options?: { linkedTaskId?: string; isMeetingInvite?: boolean }
  ) => {
    if (!content.trim()) return;
    recordMutation();
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const authorId = currentUser?.id ?? "m1";

    const newMsg: TeamMessage = {
      id: `msg_${Date.now()}`,
      channelId,
      authorId,
      content: content.trim(),
      timestamp: `${hh}:${mm}`,
      linkedTaskId: options?.linkedTaskId,
      isMeetingInvite: options?.isMeetingInvite,
      pendingSync: isOffline,
    };
    setMessages((prev) => [...prev, newMsg]);

    // Crear notificación interna para los demás miembros
    members
      .filter((m) => m.id !== authorId)
      .forEach((m) => {
        setNotifications((prev) => [
          {
            id: `n_${Date.now()}_${m.id}`,
            recipientId: m.id,
            actorId: authorId,
            kind: "team_message",
            title: `Nuevo mensaje de ${currentUser?.name ?? "Equipo"}`,
            body: content.trim().slice(0, 70),
            href: "/team",
            createdAt: "Justo ahora",
            read: false,
          },
          ...prev,
        ]);
      });
  };

  const markNotificationRead = (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  };

  const markAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  return (
    <AppContext.Provider
      value={{
        selectedFlavorId,
        activeFlavor,
        members,
        currentUserId,
        currentUser,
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
        pendingMutations,
        isNewModalOpen,
        pushPermission,
        selectFlavor,
        clearFlavor,
        loginAs,
        loginWithEmail,
        registerMember,
        updateOwnProfile,
        updateOwnAvatar,
        updateAnydeskId,
        notifyIncomingEmail,
        logout,
        setActiveClientFilter,
        setOnlyMyTasks,
        setSearchQuery,
        setSearchScope,
        setThemePreference,
        toggleOffline,
        setNewModalOpen,
        toggleSubtask,
        updateTaskStatus,
        assignTaskTo,
        moveTaskDay,
        moveTaskToDayOfMonth,
        updateTaskFields,
        duplicateTask,
        deleteTask,
        addTask,
        addClient,
        updateClientFields,
        updateClientDossier,
        addResource,
        sendMessage,
        markNotificationRead,
        markAllNotificationsRead,
        requestPushPermission,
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
