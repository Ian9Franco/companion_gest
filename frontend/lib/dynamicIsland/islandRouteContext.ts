import type {
  ChannelReadMap,
  Client,
  NotificationItem,
  ResourceItem,
  TaskItem,
  TeamMessage,
} from "@/lib/types";

export type RouteIslandSection =
  | "dashboard"
  | "clients"
  | "client-detail"
  | "tasks"
  | "planner"
  | "team"
  | "resources"
  | "bitacora"
  | "commissions"
  | "other";

export type RouteIslandSnapshot = {
  section: RouteIslandSection;
  /** Stable key for AnimatePresence transitions */
  motionKey: string;
  label: string;
  detail?: string;
};

function matchClientDetail(pathname: string): string | null {
  const m = pathname.match(/^\/clients\/([^/]+)/);
  return m?.[1] ?? null;
}

function isActiveTask(task: TaskItem, archivedIds: Set<string>): boolean {
  return (
    task.status !== "finalizada" &&
    task.status !== "descartada" &&
    (!task.clientId || !archivedIds.has(task.clientId))
  );
}

function countUnreadChannels(
  messages: TeamMessage[],
  channelReads: ChannelReadMap,
  userId: string | undefined,
): number {
  if (!userId) return 0;
  const channels = new Set<string>();
  for (const message of messages) {
    if (message.authorId === userId || !message.channelId || message.channelId === "general") continue;
    channels.add(message.channelId);
  }
  let unread = 0;
  for (const channelId of channels) {
    const readIso = channelReads[channelId]?.[userId];
    const readMs = readIso ? Date.parse(readIso) : 0;
    for (const message of messages) {
      if (message.channelId !== channelId || message.authorId === userId || !message.createdAt) continue;
      const parsed = Date.parse(message.createdAt);
      if (!Number.isNaN(parsed) && parsed > readMs) {
        unread += 1;
        break;
      }
    }
  }
  return unread;
}

export type RouteIslandInput = {
  pathname: string;
  clients: Client[];
  tasks: TaskItem[];
  resources: ResourceItem[];
  messages: TeamMessage[];
  channelReads: ChannelReadMap;
  notifications: NotificationItem[];
  currentUserId: string | null;
  dateLabel: string;
  todayTaskCount: number;
};

export function resolveRouteIslandSnapshot(input: RouteIslandInput): RouteIslandSnapshot {
  const {
    pathname,
    clients,
    tasks,
    resources,
    messages,
    channelReads,
    notifications,
    currentUserId,
    dateLabel,
    todayTaskCount,
  } = input;

  const archivedIds = new Set(clients.filter((c) => c.archivedAt).map((c) => c.id));
  const activeClients = clients.filter((c) => !c.archivedAt);

  const clientDetailId = matchClientDetail(pathname);
  if (clientDetailId) {
    const client = clients.find((c) => c.id === clientDetailId);
    return {
      section: "client-detail",
      motionKey: `client-${clientDetailId}`,
      label: client?.name ?? "Cliente",
      detail: client?.industryCategory ?? "Ficha 360°",
    };
  }

  if (pathname === "/" || pathname === "") {
    return {
      section: "dashboard",
      motionKey: "dashboard",
      label: `Hoy ${dateLabel}`,
      detail:
        todayTaskCount > 0
          ? `${todayTaskCount} activa${todayTaskCount === 1 ? "" : "s"} hoy`
          : "Agenda libre",
    };
  }

  if (pathname.startsWith("/clients") || pathname.startsWith("/clientes")) {
    return {
      section: "clients",
      motionKey: "clients",
      label: "Clientes",
      detail: `${activeClients.length} activo${activeClients.length === 1 ? "" : "s"}`,
    };
  }

  if (pathname.startsWith("/tasks") || pathname.startsWith("/tareas")) {
    const mine = currentUserId
      ? tasks.filter(
          (t) => isActiveTask(t, archivedIds) && t.assigneeIds.includes(currentUserId),
        )
      : [];
    const pending = mine.filter((t) => t.status !== "completada").length;
    return {
      section: "tasks",
      motionKey: "tasks",
      label: "Tareas",
      detail: `${pending} pendiente${pending === 1 ? "" : "s"}`,
    };
  }

  if (pathname.startsWith("/planner") || pathname.startsWith("/calendario")) {
    const todayCount = todayTaskCount;
    return {
      section: "planner",
      motionKey: "planner",
      label: "Planificador",
      detail:
        todayCount > 0 ? `${todayCount} bloque${todayCount === 1 ? "" : "s"} hoy` : "Sin bloques hoy",
    };
  }

  if (pathname.startsWith("/team") || pathname.startsWith("/chat") || pathname.startsWith("/mensajes")) {
    const unreadChannels = countUnreadChannels(messages, channelReads, currentUserId ?? undefined);
    const unreadNotifs = notifications.filter((n) => !n.read).length;
    const total = unreadChannels + unreadNotifs;
    return {
      section: "team",
      motionKey: "team",
      label: "Equipo",
      detail: total > 0 ? `${total} sin leer` : "Al día",
    };
  }

  if (pathname.startsWith("/resources") || pathname.startsWith("/recursos")) {
  const visible = resources.filter((r) => !r.clientId || !archivedIds.has(r.clientId));
    return {
      section: "resources",
      motionKey: "resources",
      label: "Recursos",
      detail: `${visible.length} en biblioteca`,
    };
  }

  if (pathname.startsWith("/bitacora")) {
    return {
      section: "bitacora",
      motionKey: "bitacora",
      label: "Bitácora",
      detail: "Actividad reciente",
    };
  }

  if (pathname.startsWith("/commissions") || pathname.startsWith("/comisiones")) {
    return {
      section: "commissions",
      motionKey: "commissions",
      label: "Comisiones",
      detail: "Resumen del flavor",
    };
  }

  return {
    section: "other",
    motionKey: "other",
    label: "Companion",
    detail: dateLabel,
  };
}