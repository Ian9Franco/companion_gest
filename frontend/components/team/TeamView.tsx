"use client";

import { SlidingGroup } from "@/components/ui/SlidingGroup";

import { edgeLightProps } from "@/components/ui/EdgeLight";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Cloud,
  Archive,
  ArchiveRestore,
  ChevronDown,
  Hash,
  Mail,
  MessageCircle,
  Plus,
  Search,
  Trash2,
  Video,
} from "lucide-react";
import { useAppStore } from "@/lib/store";
import { RevealStack } from "@/components/motion/RevealStack";
import { usePersistView } from "@/lib/viewCache";
import { CLIENT_PALETTES, TeamMember, TeamMessage } from "@/lib/types";
import type { ChannelReadMap } from "@/lib/types";
import { ClientAccessPanel } from "@/components/team/ClientAccessPanel";
import {
  buildMessageWithMedia,
  ChatMediaAttachment,
} from "@/lib/chatMedia";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";
import { LivePulsePill } from "@/components/ui/live-pulse-pill";
import { ChatMessageCard } from "@/components/team/ChatMessageCard";
import { flashChatMessage } from "@/lib/flashHighlight";
import { MentionComposer } from "@/components/team/MentionComposer";
import { TeamMembersPanel } from "@/components/team/TeamMembersPanel";
import { SignupApprovalsPanel } from "@/components/team/SignupApprovalsPanel";
import {
  ChatParticipantsButton,
  ChatParticipantsPicker,
} from "@/components/team/ChatParticipantsPicker";

/** Clave YYYY-MM-DD local de un mensaje para agrupar separadores de día. */
function getDayKey(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Etiqueta amigable ("Hoy", "Ayer" o "13 dic") para separadores de fecha del chat. */
function formatDaySeparator(iso: string, nowMs: number | null): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  if (nowMs !== null) {
    const now = new Date(nowMs);
    const todayKey = getDayKey(now.toISOString());
    const yesterday = new Date(nowMs - 86_400_000);
    const yesterdayKey = getDayKey(yesterday.toISOString());
    const key = getDayKey(iso);
    if (key === todayKey) return "Hoy";
    if (key === yesterdayKey) return "Ayer";
  }
  return d.toLocaleDateString("es-AR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Determina si dos mensajes consecutivos pertenecen a la misma ráfaga (mismo autor, mismo día y < 5 min). */
function isSameBurst(a?: TeamMessage, b?: TeamMessage): boolean {
  if (!a || !b) return false;
  if (a.authorId !== b.authorId) return false;
  const dayA = getDayKey(a.createdAt);
  const dayB = getDayKey(b.createdAt);
  if (dayA && dayB && dayA !== dayB) return false;
  if (a.createdAt && b.createdAt) {
    const msA = Date.parse(a.createdAt);
    const msB = Date.parse(b.createdAt);
    if (!Number.isNaN(msA) && !Number.isNaN(msB)) {
      return Math.abs(msB - msA) <= 5 * 60_000;
    }
  }
  return true;
}

function lastActivityMs(messages: TeamMessage[], channelId: string): number {
  let latest = 0;
  for (const message of messages) {
    if (message.channelId !== channelId || !message.createdAt) continue;
    const parsed = Date.parse(message.createdAt);
    if (!Number.isNaN(parsed) && parsed > latest) latest = parsed;
  }
  return latest;
}

function channelHasUnread(
  channelId: string,
  messages: TeamMessage[],
  channelReads: ChannelReadMap,
  userId?: string
): boolean {
  if (!userId || channelId === "general") return false;
  const readIso = channelReads[channelId]?.[userId];
  const readMs = readIso ? Date.parse(readIso) : 0;
  for (const message of messages) {
    if (message.channelId !== channelId || message.authorId === userId || !message.createdAt) continue;
    const parsed = Date.parse(message.createdAt);
    if (!Number.isNaN(parsed) && parsed > readMs) return true;
  }
  return false;
}

function sortByRecentChat<T>(
  items: T[],
  channelIdFor: (item: T) => string,
  labelFor: (item: T) => string,
  messages: TeamMessage[]
): T[] {
  return [...items].sort((a, b) => {
    const diff =
      lastActivityMs(messages, channelIdFor(b)) - lastActivityMs(messages, channelIdFor(a));
    if (diff !== 0) return diff;
    return labelFor(a).localeCompare(labelFor(b), "es-AR");
  });
}

function TeamChannelButton({
  active,
  onClick,
  unread = false,
  children,
}: {
  active: boolean;
  onClick: () => void;
  unread?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      {...edgeLightProps()}
      className={`ui-edge-light ui-row-control relative w-full cursor-pointer rounded-xl text-xs font-bold${
        unread && !active ? " chat-channel-unread" : ""
      }`}
    >
      <span className="relative z-10 flex w-full min-w-0 items-center gap-2.5 px-3 py-2">
        {children}
        {unread && !active ? (
          <span className="chat-unread-pip ml-auto shrink-0" aria-hidden />
        ) : null}
      </span>
    </button>
  );
}

export function TeamView() {
  const {
    activeFlavor,
    clients,
    members,
    currentUser,
    messages,
    tasks,
    channelReads,
    sendMessage,
    updateAnydeskId,
    updateMeetEmail,
    updateOwnUsername,
    changeOwnPassword,
    notifyIncomingEmail,
    chatChannels,
    openDirectMessage,
    createClientChat,
    updateChatMembers,
    setChannelArchived,
    deleteChatChannel,
    focusChannel,
    loadOlderMessages,
    revealMessage,
    markNotificationsMatching,
    retryMessage,
    saveMessageToClient,
    selectedFlavorId,
  } = useAppStore();

  const searchParams = useSearchParams();
  const requestedChannel = searchParams.get("channel") || searchParams.get("canal") || "";
  const requestedMessage = searchParams.get("message") || "";
  const [channelId, setChannelId] = useState<string>(() => requestedChannel || "general");
  const teamSnapshot = useMemo(
    () => (channelId ? { channelId } : undefined),
    [channelId]
  );
  usePersistView(
    selectedFlavorId,
    "team",
    teamSnapshot,
    (saved) => {
      if (requestedChannel) return;
      if (saved.team?.channelId) setChannelId(saved.team.channelId);
    },
    requestedChannel
  );
  const [driveOpen, setDriveOpen] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<"chat" | "directory">("chat");
  const [previousRequestedChannel, setPreviousRequestedChannel] = useState(requestedChannel);
  if (requestedChannel !== previousRequestedChannel) {
    setPreviousRequestedChannel(requestedChannel);
    if (requestedChannel) {
      setChannelId(requestedChannel);
      setMobilePanel("chat");
    }
  }

  const [channelSearch, setChannelSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [attachments, setAttachments] = useState<ChatMediaAttachment[]>([]);
  const [replyTo, setReplyTo] = useState<TeamMessage | null>(null);
  const [showNewChat, setShowNewChat] = useState(false);
  const [newChatClientId, setNewChatClientId] = useState("");
  const [newChatName, setNewChatName] = useState("");
  const [newChatMemberIds, setNewChatMemberIds] = useState<string[] | null>(null);
  const [clientsMenuOpen, setClientsMenuOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(false);
  const [confirmName, setConfirmName] = useState("");
  const [chatError, setChatError] = useState("");
  const [toast, setToast] = useState("");
  const [nowMs, setNowMs] = useState<number | null>(null);

  const listRef = useRef<HTMLDivElement>(null);
  const loadingOlder = useRef(false);
  const stickToBottom = useRef(true);
  const [freshMessageIds, setFreshMessageIds] = useState<Set<string>>(() => new Set());
  const seenChannelRef = useRef<string>("");
  const knownMessageIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const t = window.setTimeout(() => setNowMs(Date.now()), 0);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(""), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const channelMessages = useMemo(
    () => messages.filter((m) => m.channelId === channelId),
    [messages, channelId]
  );

  const messageMap = useMemo(() => {
    const map = new Map<string, TeamMessage>();
    // Incluimos todos los mensajes conocidos para resolver citas cruzadas (p. ej. responder un mensaje de canal por DM).
    for (const m of messages) map.set(m.id, m);
    for (const m of channelMessages) map.set(m.id, m);
    return map;
  }, [messages, channelMessages]);

  /**
   * Marca de lectura ("Visto por...") en el último mensaje leído por cada compañero
   * (excluyendo sus propios mensajes y al usuario actual) para no repetir el texto en toda la lista.
   */
  const seenByByMessageId = useMemo(() => {
    const readsForChannel = channelReads[channelId];
    const map = new Map<string, TeamMember[]>();
    if (!readsForChannel || channelMessages.length === 0) return map;

    for (const member of members) {
      if (member.id === currentUser?.id) continue;
      const lastReadIso = readsForChannel[member.id];
      if (!lastReadIso) continue;
      const lastReadMs = Date.parse(lastReadIso);
      if (Number.isNaN(lastReadMs)) continue;

      let latestSeenId: string | null = null;
      for (let i = channelMessages.length - 1; i >= 0; i--) {
        const msg = channelMessages[i];
        if (msg.authorId === member.id) continue;
        if (!msg.createdAt) continue;
        const msgMs = Date.parse(msg.createdAt);
        if (!Number.isNaN(msgMs) && msgMs <= lastReadMs) {
          latestSeenId = msg.id;
          break;
        }
      }
      if (latestSeenId) {
        const prev = map.get(latestSeenId) ?? [];
        prev.push(member);
        map.set(latestSeenId, prev);
      }
    }
    return map;
  }, [channelReads, channelId, channelMessages, members, currentUser?.id]);

  const archivedClientChannelKeys = new Set(
    chatChannels
      .filter((channel) => channel.kind === "client" && channel.archivedAt && !channel.deletedAt)
      .flatMap((channel) => [channel.id, channel.clientId].filter((id): id is string => Boolean(id)))
  );
  const deletedLinkedClientIds = new Set(
    chatChannels
      .filter((channel) => channel.kind === "client" && channel.deletedAt && channel.clientId)
      .map((channel) => channel.clientId as string)
  );
  const linkedClientIds = new Set(
    chatChannels
      .filter((channel) => channel.kind === "client" && channel.clientId && !channel.deletedAt)
      .map((channel) => channel.clientId as string)
  );
  const namedChats = chatChannels.filter(
    (channel) =>
      channel.kind === "client" && !channel.clientId && !channel.archivedAt && !channel.deletedAt
  );
  const clientIsArchived = (id?: string) =>
    Boolean(id && clients.some((client) => client.id === id && client.archivedAt));
  const linkedChats = chatChannels.filter(
    (channel) =>
      channel.kind === "client" &&
      channel.clientId &&
      !channel.archivedAt &&
      !channel.deletedAt &&
      !clientIsArchived(channel.clientId)
  );
  const archivedChats = chatChannels.filter(
    (channel) =>
      channel.kind === "client" &&
      channel.archivedAt &&
      !channel.deletedAt &&
      !clientIsArchived(channel.clientId) &&
      !clientIsArchived(channel.id)
  );
  const directChats = chatChannels.filter((channel) => channel.kind === "dm");
  const activeChannel = chatChannels.find((channel) => channel.id === channelId);
  const isGeneral = channelId === "general";
  const isDirect = activeChannel?.kind === "dm";
  const isClientChat =
    !isGeneral &&
    !isDirect &&
    (clients.some((client) => client.id === channelId) || activeChannel?.kind === "client");
  const isArchived = chatChannels.some(
    (channel) => channel.id === channelId && channel.archivedAt && !channel.deletedAt
  );

  const otherParticipant = (channel: { participantIds: string[] }) =>
    members.find(
      (member) => channel.participantIds.includes(member.id) && member.id !== currentUser?.id
    );

  const channelQuery = channelSearch.trim().toLocaleLowerCase("es-AR");
  const matchesChannel = (label: string) => label.toLocaleLowerCase("es-AR").includes(channelQuery);
  const clientChannels = clients.filter(
    (client) =>
      !client.archivedAt &&
      !archivedClientChannelKeys.has(client.id) &&
      !linkedClientIds.has(client.id) &&
      !deletedLinkedClientIds.has(client.id)
  );
  const linkedClientById = useMemo(() => new Map(clients.map((client) => [client.id, client])), [clients]);
  const sortedClientChannels = useMemo(
    () =>
      sortByRecentChat(
        clientChannels,
        (client) => client.id,
        (client) => client.name,
        messages
      ),
    [clientChannels, messages]
  );
  const sortedLinkedChats = useMemo(
    () =>
      sortByRecentChat(
        linkedChats,
        (channel) => channel.id,
        (channel) => linkedClientById.get(channel.clientId ?? "")?.name || channel.name,
        messages
      ),
    [linkedChats, linkedClientById, messages]
  );
  const sortedNamedChats = useMemo(
    () =>
      sortByRecentChat(namedChats, (channel) => channel.id, (channel) => channel.name, messages),
    [namedChats, messages]
  );
  const sortedDirectMembers = useMemo(() => {
    const others = members.filter((member) => member.id !== currentUser?.id);
    return sortByRecentChat(
      others,
      (member) => directChats.find((channel) => channel.participantIds.includes(member.id))?.id ?? "",
      (member) => member.name,
      messages
    );
  }, [members, currentUser?.id, directChats, messages]);
  const visibleClientChannels = sortedClientChannels.filter((client) => matchesChannel(client.name));
  const visibleLinkedChannels = sortedLinkedChats.filter((channel) =>
    matchesChannel(linkedClientById.get(channel.clientId ?? "")?.name || channel.name)
  );
  const visibleNamedChannels = sortedNamedChats.filter((channel) => matchesChannel(channel.name));

  const selectChannel = (id: string) => {
    setPendingDelete(false);
    setConfirmName("");
    setReplyTo(null);
    setAttachments([]);
    stickToBottom.current = true;
    setChannelId(id);
    setMobilePanel("chat");
  };

  const openDirectWithMember = async (memberId: string, replyMessage?: TeamMessage) => {
    if (!memberId || memberId === currentUser?.id) return;
    setChatError("");
    const existing = directChats.find((channel) =>
      channel.participantIds.includes(memberId)
    );
    const id = existing?.id ?? (await openDirectMessage(memberId));
    if (!id) {
      setChatError("No se pudo abrir el mensaje directo.");
      return;
    }
    selectChannel(id);
    if (replyMessage) {
      setReplyTo(replyMessage);
    }
  };

  const totalClientChannels =
    clientChannels.length + linkedChats.length + namedChats.length;

  const flashMessage = (messageId: string) => flashChatMessage(messageId);

  const jumpToMessage = (messageId: string) => {
    if (flashMessage(messageId)) return;
    void revealMessage(channelId, messageId).then((found) => {
      if (!found) return;
      window.setTimeout(() => flashMessage(messageId), 80);
    });
  };

  useEffect(() => {
    if (!requestedChannel || !requestedMessage) return;
    let cancelled = false;
    void revealMessage(requestedChannel, requestedMessage).then((found) => {
      if (cancelled) return;
      markNotificationsMatching(`message=${requestedMessage}`);
      if (!found) return;
      window.setTimeout(() => flashMessage(requestedMessage), 60);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedChannel, requestedMessage]);

  useEffect(() => {
    void focusChannel(channelId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelId]);

  // Auto-scroll al fondo al abrir/cambiar de canal o llegar un mensaje nuevo (si el usuario estaba abajo)
  const lastMsgId = channelMessages[channelMessages.length - 1]?.id ?? "";
  const msgCount = channelMessages.length;

  useEffect(() => {
    stickToBottom.current = true;
  }, [channelId]);

  useEffect(() => {
    if (requestedMessage || loadingOlder.current || !stickToBottom.current) return;
    const scrollBottom = () => {
      const node = listRef.current;
      if (!node || !stickToBottom.current) return;
      node.scrollTop = node.scrollHeight;
    };
    scrollBottom();
    const raf = window.requestAnimationFrame(scrollBottom);
    const t = window.setTimeout(scrollBottom, 70);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(t);
    };
  }, [channelId, lastMsgId, msgCount, requestedMessage, mobilePanel]);

  const deletedHere = chatChannels.some(
    (channel) => channel.id === channelId && channel.deletedAt
  );
  const openClientArchived = clients.some(
    (client) => client.archivedAt && (client.id === channelId || client.id === activeChannel?.clientId)
  );

  const channelTitle = () => {
    if (isGeneral) return "# General del equipo";
    if (isDirect) {
      return otherParticipant(activeChannel!)?.name ?? "Mensaje directo";
    }
    return (
      clients.find((client) => client.id === channelId)?.name ??
      activeChannel?.name ??
      "Canal"
    );
  };
  const chatLabel = () => channelTitle().replace(/^# /, "");

  const activeClients = clients.filter((c) => !c.archivedAt);
  const defaultSaveClientId =
    activeChannel?.clientId && activeClients.some((c) => c.id === activeChannel.clientId)
      ? activeChannel.clientId
      : activeClients.some((c) => c.id === channelId)
        ? channelId
        : (activeClients[0]?.id ?? "");

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (deletedHere || openClientArchived) return;
    const payload = buildMessageWithMedia(draft, attachments);
    if (!payload) return;
    stickToBottom.current = true;
    sendMessage(channelId, payload, { replyToId: replyTo?.id });
    setDraft("");
    setAttachments([]);
    setReplyTo(null);
  };

  const handleQuickSendGif = (gifUrl: string) => {
    if (deletedHere || openClientArchived) return;
    stickToBottom.current = true;
    sendMessage(channelId, buildMessageWithMedia("", [{ kind: "gif", url: gifUrl }]), {
      replyToId: replyTo?.id,
    });
    setReplyTo(null);
  };

  // Controla qué mensajes son nuevos en el canal actual para disparar su popup smooth sin re-animar el historial.
  useEffect(() => {
    const sameChannel = seenChannelRef.current === channelId;
    const fresh = new Set<string>();
    if (sameChannel) {
      for (const m of channelMessages) {
        if (!knownMessageIdsRef.current.has(m.id)) {
          fresh.add(m.id);
        }
      }
    }
    seenChannelRef.current = channelId;
    knownMessageIdsRef.current = new Set(channelMessages.map((m) => m.id));
    const t = window.setTimeout(() => setFreshMessageIds(fresh), 0);
    return () => window.clearTimeout(t);
  }, [channelId, channelMessages]);

  const handleInstantMeet = () => {
    window.open("https://meet.google.com/new", "_blank", "noopener,noreferrer");
    stickToBottom.current = true;
    const dmTarget = isDirect && activeChannel ? otherParticipant(activeChannel) : undefined;
    const inviteText = dmTarget
      ? `Abrí una sala de Google Meet instantánea para sincronizar con @${dmTarget.name}.`
      : activeChannel?.memberIds && activeChannel.memberIds.length > 0
        ? "Abrí una sala de Google Meet instantánea para los participantes del chat."
        : "Abrí una sala de Google Meet instantánea para todo el grupo.";
    sendMessage(channelId, inviteText, { isMeetingInvite: true });
    setToast(
      dmTarget
        ? `Invitación de Meet enviada a ${dmTarget.name}`
        : "Invitación de Meet enviada al grupo"
    );
  };

  const handleStartDirectMeet = async (member: TeamMember) => {
    window.open("https://meet.google.com/new", "_blank", "noopener,noreferrer");
    setChatError("");
    const existing = directChats.find((channel) =>
      channel.participantIds.includes(member.id)
    );
    const id = existing?.id ?? (await openDirectMessage(member.id));
    if (!id) {
      setChatError("No se pudo abrir el mensaje directo para el Meet.");
      return;
    }
    selectChannel(id);
    sendMessage(
      id,
      `Abrí una sala de Google Meet instantánea para sincronizar con @${member.name}.`,
      { isMeetingInvite: true }
    );
    setToast(`Invitación de Meet enviada a ${member.name}`);
  };

  return (
    <RevealStack
      className="flex min-w-0 w-full flex-col gap-2 lg:min-h-0 lg:flex-1 lg:gap-4"
      itemClassName={(index) => (index === 1 ? "flex min-w-0 flex-col lg:min-h-0 lg:flex-1" : "shrink-0")}
    >
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
        <h1 className="font-editorial text-2xl md:text-3xl font-bold text-[#141413]">
          Equipo
        </h1>
        <LivePulsePill
          participants={members.map((m) => ({
            id: m.id,
            name: m.name,
            avatarUrl: m.avatarUrl,
            icon: m.icon,
            color: m.color,
            role: m.role,
            status: m.status,
            isActive: m.status === "meeting",
          }))}
          title={`Equipo ${activeFlavor.agencyName}`}
          actionLabel="Ver directorio del equipo"
          onAction={() => setMobilePanel("directory")}
          onSelectParticipant={(p) => {
            const member = members.find((m) => m.id === p.id);
            if (member) {
              setMobilePanel("directory");
              if (member.status === "online" || member.status === "meeting") {
                void handleStartDirectMeet(member);
              }
            }
          }}
        />
        <button type="button" className="ui-accent-soft ml-auto inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-xs font-bold cursor-pointer"
          onClick={() => setDriveOpen(true)}>
          <Cloud className="size-4" /> Archivos
        </button>
        {(driveOpen || searchParams.has("drive")) && <React.Suspense fallback={<span role="status">Abriendo…</span>}>
          <TeamDrive entry={searchParams.get("drive")} key={[selectedFlavorId, currentUser?.id].join(":")} close={() => {
            setDriveOpen(false);
            const url = new URL(window.location.href);
            url.searchParams.delete("drive");
            if (searchParams.has("drive")) window.history.replaceState(null, "", url);
          }} />
        </React.Suspense>}
        <button
          type="button"
          onClick={() =>
            notifyIncomingEmail(
              "Cliente / Equipo",
              "Nuevo correo entrante — revisar bandeja"
            )
          }
          className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#E6E2D8] hover:border-[#141413] px-3.5 py-2 text-xs font-bold cursor-pointer"
        >
          <Mail className="w-3.5 h-3.5 text-[var(--ui-accent-ink)]" />
          <span className="hidden sm:inline">Probar aviso de mail entrante</span>
          <span className="sr-only">Probar mail</span>
        </button>
        </div>
        <SlidingGroup data-tour="channels" className="grid grid-cols-2 rounded-xl border border-[#E6E2D8] bg-white p-1 lg:hidden" role="group" aria-label="Vista de equipo">
          {([["chat", "Chat"], ["directory", "Canales y equipo"]] as const).map(([panel, label]) => (
            <button key={panel} type="button" aria-pressed={mobilePanel === panel}
              onClick={() => setMobilePanel(panel)}
              className="ui-option min-h-9 rounded-lg px-2 text-xs font-bold">
              {label}
            </button>
          ))}
        </SlidingGroup>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)]">
        <aside className={`order-1 min-w-0 space-y-4 lg:h-[calc(100dvh-10.25rem)] lg:max-h-[calc(100dvh-10.25rem)] lg:min-h-0 lg:overflow-y-auto lg:pr-1 lg:block lg:overscroll-y-contain lg:col-span-5 ${mobilePanel === "directory" ? "block" : "hidden"}`}>
          {/* Canales */}
          <div className="rounded-2xl ui-panel p-4 space-y-3">
            <div data-tour="channels">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#9A968E] px-2 mb-1">
                Canales
              </p>
              <TeamChannelButton
                active={channelId === "general"}
                unread={channelHasUnread("general", messages, channelReads, currentUser?.id)}
                onClick={() => selectChannel("general")}
              >
                <Hash className="w-3.5 h-3.5" />
                <span>General del equipo</span>
              </TeamChannelButton>

              {/* Desplegable de canales de clientes (comprimido por defecto con el mismo estilo) */}
              {totalClientChannels > 0 && (
                <div className="mt-1">
                  <button
                    type="button"
                    aria-expanded={clientsMenuOpen}
                    onClick={() => setClientsMenuOpen((open) => !open)}
                    {...edgeLightProps()}
                    className="ui-edge-light ui-row-control relative w-full cursor-pointer rounded-xl text-xs font-bold"
                  >
                    <span className="relative z-10 flex w-full min-w-0 items-center justify-between gap-2 px-3 py-2">
                      <span className="flex min-w-0 items-center gap-2">
                        <ChevronDown
                          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
                            clientsMenuOpen ? "rotate-180" : ""
                          }`}
                        />
                        <span className="truncate">Clientes</span>
                        <span className="rounded-full bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-1.5 py-0.2 text-[10px] font-bold text-[#5C5A55] tabular-nums">
                          {totalClientChannels}
                        </span>
                      </span>
                      {!clientsMenuOpen && isClientChat && (
                        <span className="max-w-[110px] truncate rounded-md bg-[#141413] px-1.5 py-0.5 text-[10px] font-bold text-white">
                          {channelTitle()}
                        </span>
                      )}
                    </span>
                  </button>

                  <AnimatePresence initial={false}>
                    {clientsMenuOpen && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="mt-1 space-y-0.5 pl-2 border-l border-[#E6E2D8] ml-2.5">
                          {(channelSearch || totalClientChannels > 6) && (
                            <label className="ui-field my-1.5 flex items-center gap-2 rounded-xl px-3 py-1.5">
                              <Search aria-hidden="true" className="size-3.5 shrink-0 text-[var(--text-muted)]" />
                              <input
                                type="search"
                                aria-label="Buscar canales de clientes"
                                placeholder="Buscar canal…"
                                value={channelSearch}
                                onChange={(event) => setChannelSearch(event.target.value)}
                                className="min-h-6 min-w-0 w-full bg-transparent text-xs focus:outline-none"
                              />
                            </label>
                          )}
                          {channelQuery &&
                            !visibleClientChannels.length &&
                            !visibleLinkedChannels.length &&
                            !visibleNamedChannels.length && (
                              <p className="px-2 py-2.5 text-xs text-[var(--text-secondary)]">
                                No encontramos canales con ese nombre.
                              </p>
                            )}
                          <div className="max-h-64 overflow-y-auto pr-0.5 space-y-0.5">
                            {visibleClientChannels.map((client) => {
                              const palette = CLIENT_PALETTES[client.palette];
                              const active = channelId === client.id;
                              return (
                                <TeamChannelButton
                                  key={client.id}
                                  active={active}
                                  unread={channelHasUnread(client.id, messages, channelReads, currentUser?.id)}
                                  onClick={() => selectChannel(client.id)}
                                >
                                  <span
                                    className="w-3 h-3 rounded-sm shrink-0"
                                    style={{ backgroundColor: palette?.bg ?? "#E6E2D8" }}
                                  />
                                  <span className="truncate">{client.name}</span>
                                </TeamChannelButton>
                              );
                            })}
                            {visibleLinkedChannels.map((channel) => {
                              const client = linkedClientById.get(channel.clientId ?? "");
                              const palette = client ? CLIENT_PALETTES[client.palette] : null;
                              const active = channelId === channel.id;
                              return (
                                <TeamChannelButton
                                  key={channel.id}
                                  active={active}
                                  unread={channelHasUnread(
                                    channel.id,
                                    messages,
                                    channelReads,
                                    currentUser?.id
                                  )}
                                  onClick={() => selectChannel(channel.id)}
                                >
                                  <span
                                    className="w-3 h-3 rounded-sm shrink-0"
                                    style={{ backgroundColor: palette?.bg ?? "#E6E2D8" }}
                                  />
                                  <span className="truncate">{client?.name || channel.name}</span>
                                </TeamChannelButton>
                              );
                            })}
                            {visibleNamedChannels.map((channel) => {
                              const active = channelId === channel.id;
                              return (
                                <TeamChannelButton
                                  key={channel.id}
                                  active={active}
                                  unread={channelHasUnread(
                                    channel.id,
                                    messages,
                                    channelReads,
                                    currentUser?.id
                                  )}
                                  onClick={() => selectChannel(channel.id)}
                                >
                                  <Hash className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">{channel.name}</span>
                                </TeamChannelButton>
                              );
                            })}
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between px-2 mb-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#9A968E]">
                  Mensajes directos
                </p>
              </div>
              <p className="px-2 pb-1 text-[10px] text-[#9A968E]">
                Brillo rosa = mensajes sin leer. Verde = en línea. Rosa pulsante = en llamada.
              </p>
              <div className="space-y-0.5">
                {sortedDirectMembers.map((member) => {
                    const existing = directChats.find((channel) =>
                      channel.participantIds.includes(member.id)
                    );
                    const active = existing ? channelId === existing.id : false;
                    const unread = Boolean(
                      existing &&
                        channelHasUnread(existing.id, messages, channelReads, currentUser?.id)
                    );
                    const onCall = member.status === "meeting";
                    const online =
                      !onCall && (member.status === "online" || member.status === "focus");
                    return (
                      <button
                        key={member.id}
                        type="button"
                        aria-pressed={active}
                        {...edgeLightProps()}
                        onClick={() => void openDirectWithMember(member.id)}
                        className={`ui-edge-light ui-row-control relative w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer${
                          unread && !active ? " chat-channel-unread" : ""
                        }`}
                      >
                        <span className="relative z-10 inline-flex">
                          <ProfileAvatar
                            icon={member.icon}
                            color={member.color}
                            avatarUrl={member.avatarUrl}
                            size="xs"
                          />
                          {onCall ? (
                            <span
                              aria-hidden
                              title="En llamada"
                              className="presence-dot presence-dot--call absolute -right-0.5 -bottom-0.5"
                            />
                          ) : online ? (
                            <span
                              aria-hidden
                              title="En línea"
                              className="presence-dot presence-dot--online absolute -right-0.5 -bottom-0.5"
                            />
                          ) : null}
                        </span>
                        <span className="relative z-10 min-w-0 flex-1 text-left">
                          <span className="block truncate leading-tight">{member.name}</span>
                          {member.role ? (
                            <span className="block truncate text-[10px] font-semibold text-[#9A968E] leading-tight mt-0.5">
                              {member.role}
                            </span>
                          ) : null}
                        </span>
                        <MessageCircle
                          className={`relative z-10 w-3 h-3 shrink-0${
                            unread && !active ? " chat-unread-icon" : " opacity-60"
                          }`}
                        />
                      </button>
                    );
                  })}
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowNewChat((open) => !open)}
                className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold text-[#141413] hover:bg-[#FAF8F3] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Nuevo chat de cliente
              </button>
              {showNewChat && (
                <form
                  className="mt-1 space-y-2 px-1"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    setChatError("");
                    const taken = newChatClientId
                      ? chatChannels.some(
                          (channel) =>
                            channel.kind === "client" &&
                            !channel.deletedAt &&
                            (channel.clientId === newChatClientId || channel.id === newChatClientId)
                        )
                      : false;
                    if (taken) {
                      setChatError(
                        "Ese cliente ya tiene un chat. Si está archivado, reabrilo desde Archivados."
                      );
                      return;
                    }
                    const id = await createClientChat({
                      clientId: newChatClientId || undefined,
                      name: newChatName,
                      memberIds: newChatMemberIds,
                    });
                    if (!id) {
                      setChatError("No se pudo crear el chat.");
                      return;
                    }
                    selectChannel(id);
                    setShowNewChat(false);
                    setNewChatClientId("");
                    setNewChatName("");
                    setNewChatMemberIds(null);
                  }}
                >
                  <select
                    value={newChatClientId}
                    onChange={(event) => setNewChatClientId(event.target.value)}
                    className="w-full rounded-xl border border-[#E6E2D8] bg-[#FAF8F3] px-3 py-2 text-xs"
                  >
                    <option value="">Sin cliente — solo un nombre</option>
                    {clients
                      .filter((client) => !client.archivedAt)
                      .map((client) => {
                        const existing = chatChannels.find(
                          (channel) =>
                            channel.kind === "client" &&
                            !channel.deletedAt &&
                            (channel.clientId === client.id || channel.id === client.id)
                        );
                        const archived = Boolean(existing?.archivedAt);
                        const taken = Boolean(existing);
                        return (
                          <option key={client.id} value={client.id} disabled={taken}>
                            {client.name}
                            {archived ? " (archivado)" : taken ? " (ya tiene chat)" : ""}
                          </option>
                        );
                      })}
                  </select>
                  <p className="px-1 text-[10px] text-[#9A968E]">
                    Los que ya tienen chat activo no se pueden repetir. Si eliminaste un chat, el cliente vuelve a aparecer acá. Los archivados se reabren desde Archivados.
                  </p>
                  <input
                    value={newChatName}
                    onChange={(event) => setNewChatName(event.target.value)}
                    placeholder="O poné un nombre"
                    className="w-full rounded-xl border border-[#E6E2D8] bg-[#FAF8F3] px-3 py-2 text-xs"
                  />
                  <div className="space-y-1 pt-0.5">
                    <p className="px-1 text-[10px] font-bold uppercase tracking-wider text-[#9A968E]">
                      Participantes
                    </p>
                    <ChatParticipantsPicker
                      members={members}
                      currentUserId={currentUser?.id}
                      value={newChatMemberIds}
                      onChange={setNewChatMemberIds}
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-xl bg-[#141413] text-white px-3 py-2 text-xs font-bold cursor-pointer"
                  >
                    Crear chat
                  </button>
                </form>
              )}
            </div>

            {archivedChats.length > 0 && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowArchived((open) => !open)}
                  className="w-full text-left text-[11px] font-bold uppercase tracking-wider text-[#9A968E] px-2 py-1 cursor-pointer"
                >
                  Archivados ({archivedChats.length})
                </button>
                {showArchived &&
                  archivedChats.map((channel) => {
                    const label =
                      clients.find((client) => client.id === (channel.clientId || channel.id))
                        ?.name || channel.name;
                    const active = channelId === channel.id;
                    return (
                      <button
                        key={channel.id}
                        type="button"
                        onClick={() => selectChannel(channel.id)}
                        className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer ${
                          active ? "bg-[#141413] text-white" : "text-[#5C5A55] hover:bg-[#FAF8F3]"
                        }`}
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span className="truncate">{label}</span>
                      </button>
                    );
                  })}
              </div>
            )}
            {chatError && <p className="px-2 text-[11px] font-semibold text-[#EF4444]">{chatError}</p>}
          </div>

          <ClientAccessPanel key={[selectedFlavorId, currentUser?.id].join(":")} />
          <SignupApprovalsPanel userId={currentUser?.id} />
          <TeamMembersPanel
            agencyName={activeFlavor.agencyName}
            members={members}
            currentUser={currentUser}
            onSaveAnydesk={updateAnydeskId}
            onSaveMeetEmail={updateMeetEmail}
            onSaveUsername={updateOwnUsername}
            onChangePassword={async (current, next) => {
              const res = await changeOwnPassword(current, next);
              if (res.ok) {
                setToast("Contraseña actualizada correctamente.");
              }
              return res;
            }}
            onStartDirectMeet={(member) => void handleStartDirectMeet(member)}
          />
        </aside>

        {/* Hilo: altura fija acotada al viewport con barra de escritura siempre fija abajo */}
        <section className={`order-2 min-w-0 flex-col overflow-hidden rounded-2xl ui-panel p-3 sm:p-5 h-[calc(100dvh-11.5rem)] min-h-[420px] lg:h-[calc(100dvh-10.25rem)] lg:max-h-[calc(100dvh-10.25rem)] lg:min-h-0 lg:col-span-7 lg:flex ${mobilePanel === "chat" ? "flex" : "hidden"}`}>
          <div className="flex min-h-0 flex-1 flex-col gap-3">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#E6E2D8] pb-3 min-w-0">
              <h2 className="font-editorial text-lg font-bold text-[#141413] min-w-0 truncate">
                {isDirect ? channelTitle() : `# ${channelTitle().replace(/^# /, "")}`}
              </h2>
              <div className="flex max-w-full flex-wrap items-center justify-end gap-1.5">
                {isClientChat && (
                  <ChatParticipantsButton
                    members={members}
                    currentUserId={currentUser?.id}
                    memberIds={activeChannel?.memberIds ?? null}
                    onSave={async (next) => {
                      const ok = await updateChatMembers(channelId, next);
                      if (!ok) {
                        setChatError("No se pudieron actualizar los participantes.");
                        return false;
                      }
                      setToast(
                        next && next.length > 0
                          ? `Participantes actualizados (${next.length})`
                          : "Participantes actualizados: Todo el equipo"
                      );
                      return true;
                    }}
                  />
                )}
                {isClientChat && (
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await setChannelArchived(channelId, !isArchived);
                      if (!ok) setChatError("No se pudo actualizar el archivo.");
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] px-2.5 py-1.5 text-[11px] font-bold cursor-pointer"
                  >
                    {isArchived ? (
                      <ArchiveRestore className="w-3.5 h-3.5" />
                    ) : (
                      <Archive className="w-3.5 h-3.5" />
                    )}
                    {isArchived ? "Desarchivar" : "Archivar"}
                  </button>
                )}
                {isClientChat && (
                  <button
                    type="button"
                    onClick={() => setPendingDelete(true)}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#FAD4C0] text-[#7C2D12] px-2.5 py-1.5 text-[11px] font-bold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Eliminar
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleInstantMeet}
                  className="inline-flex items-center gap-1.5 rounded-xl ui-accent hover:brightness-95 px-3.5 py-2 text-xs font-bold cursor-pointer transition-[filter]"
                >
                  <Video className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden min-[380px]:inline">Meet automático</span>
                  <span className="min-[380px]:hidden">Meet</span>
                </button>
              </div>
            </div>

            {deletedHere && (
              <p className="rounded-xl bg-[#FAD4C0] px-3 py-2 text-xs font-semibold text-[#7C2D12]">
                Este chat fue eliminado. Los mensajes ya no están disponibles.
              </p>
            )}
            {openClientArchived && !deletedHere && (
              <p className="rounded-2xl bg-[#F2EFE9] px-4 py-3 text-xs font-semibold text-[#5C5A55]">
                Este cliente está archivado. Su chat vuelve cuando lo reactives desde Clientes.
              </p>
            )}
            {isArchived && !deletedHere && !openClientArchived && (
              <p className="rounded-xl bg-[#F2EFE9] px-3 py-2 text-xs font-semibold text-[#5C5A55]">
                Este chat está archivado. Podés leerlo o desarchivarlo.
              </p>
            )}
            {pendingDelete && (
              <div className="rounded-xl border border-[#FAD4C0] bg-[#FFF7F2] p-3 text-xs space-y-2">
                <p className="font-semibold text-[#7C2D12]">
                  Se borran el chat y todos sus mensajes. El cliente no se elimina: después podés abrir uno nuevo desde «Nuevo chat de cliente». Escribí «{chatLabel()}» para confirmar.
                </p>
                <input
                  value={confirmName}
                  onChange={(event) => setConfirmName(event.target.value)}
                  placeholder="Nombre del chat"
                  className="w-full rounded-lg border border-[#E6E2D8] bg-white px-3 py-2 text-xs"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={confirmName.trim() !== chatLabel()}
                    onClick={async () => {
                      const ok = await deleteChatChannel(channelId);
                      setPendingDelete(false);
                      setConfirmName("");
                      if (!ok) {
                        setChatError("No se pudo eliminar el chat.");
                        return;
                      }
                      selectChannel("general");
                    }}
                    className="rounded-lg bg-[#7C2D12] text-white px-3 py-1.5 text-[11px] font-bold cursor-pointer disabled:opacity-40"
                  >
                    Sí, eliminar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingDelete(false);
                      setConfirmName("");
                    }}
                    className="rounded-lg bg-white border border-[#E6E2D8] px-3 py-1.5 text-[11px] font-bold cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}

            <div
              ref={listRef}
              data-mobile-chrome-scroller="true"
              onScroll={() => {
                const node = listRef.current;
                if (!node) return;
                stickToBottom.current =
                  node.scrollHeight - node.scrollTop - node.clientHeight < 90;
                if (loadingOlder.current || node.scrollTop > 40) return;
                loadingOlder.current = true;
                const prevHeight = node.scrollHeight;
                void loadOlderMessages(channelId).finally(() => {
                  window.requestAnimationFrame(() => {
                    if (listRef.current) {
                      const delta = listRef.current.scrollHeight - prevHeight;
                      if (delta > 0) listRef.current.scrollTop += delta;
                    }
                    loadingOlder.current = false;
                  });
                });
              }}
              className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto pr-1 lg:overscroll-y-contain"
            >
              <motion.div
                key={channelId}
                initial={{ opacity: 0.65 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.16 }}
              >
              {channelMessages.length === 0 && !deletedHere && (
                <p className="py-10 text-center text-xs text-[#9A968E]">
                  Todavía no hay mensajes en este canal. Escribí el primero o mencioná a alguien con @.
                </p>
              )}
              {channelMessages.map((msg, idx) => {
                const prevMsg = idx > 0 ? channelMessages[idx - 1] : undefined;
                const nextMsg =
                  idx < channelMessages.length - 1 ? channelMessages[idx + 1] : undefined;
                const author = members.find((m) => m.id === msg.authorId);
                const linkedTask = msg.linkedTaskId
                  ? tasks.find((t) => t.id === msg.linkedTaskId)
                  : undefined;
                const quoted = msg.replyToId ? messageMap.get(msg.replyToId) : undefined;
                const quotedAuthor = quoted
                  ? members.find((m) => m.id === quoted.authorId)
                  : undefined;

                const dayKey = getDayKey(msg.createdAt);
                const prevDayKey = prevMsg ? getDayKey(prevMsg.createdAt) : "";
                const showDayDivider = Boolean(dayKey && dayKey !== prevDayKey);

                const isOwn = Boolean(currentUser && msg.authorId === currentUser.id);
                const groupedPrev = !showDayDivider && isSameBurst(prevMsg, msg);
                const nextDayKey = nextMsg ? getDayKey(nextMsg.createdAt) : "";
                const nextHasDivider = Boolean(nextDayKey && nextDayKey !== dayKey);
                const groupedNext = !nextHasDivider && isSameBurst(msg, nextMsg);

                return (
                  <React.Fragment key={msg.id}>
                    {showDayDivider && msg.createdAt && (
                      <div className="flex items-center gap-2 py-2">
                        <span className="h-px flex-1 bg-[#E6E2D8]" />
                        <span className="rounded-full bg-[#FAF8F3] border border-[#E6E2D8] px-2.5 py-0.5 text-[10px] font-bold text-[#9A968E]">
                          {formatDaySeparator(msg.createdAt, nowMs)}
                        </span>
                        <span className="h-px flex-1 bg-[#E6E2D8]" />
                      </div>
                    )}
                    <ChatMessageCard
                      msg={msg}
                      isOwn={isOwn}
                      showAuthorHeader={!groupedPrev}
                      showAvatar={!groupedNext}
                      isGroupedWithPrev={groupedPrev}
                      isGroupedWithNext={groupedNext}
                      author={author}
                      replyTo={quoted}
                      replyAuthor={quotedAuthor}
                      linkedTask={linkedTask}
                      seenBy={seenByByMessageId.get(msg.id) ?? []}
                      clients={clients}
                      defaultClientId={defaultSaveClientId}
                      isDirect={Boolean(isDirect)}
                      animatePopup={freshMessageIds.has(msg.id) || msg.sendState === "sending"}
                      onReply={setReplyTo}
                      onReplyInDirect={(targetMsg, memberId) =>
                        void openDirectWithMember(memberId, targetMsg)
                      }
                      onDirectMessage={(memberId) => void openDirectWithMember(memberId)}
                      onJumpToMessage={jumpToMessage}
                      onRetry={(id) => void retryMessage(id)}
                      onSaveToClient={saveMessageToClient}
                      onToast={setToast}
                    />
                  </React.Fragment>
                );
              })}
              </motion.div>
            </div>
          </div>

          <div className="shrink-0 pt-2 border-t border-[var(--border-subtle)]/60">
          {toast && (
            <p className="mb-1.5 text-[11px] font-semibold text-[#14532D]">{toast}</p>
          )}

          <MentionComposer
            key={channelId}
            draft={draft}
            onDraftChange={setDraft}
            attachments={attachments}
            onAttachmentsChange={setAttachments}
            onQuickSendGif={handleQuickSendGif}
            onSubmit={handleSend}
            disabled={deletedHere || openClientArchived}
            flavorId={activeFlavor.id}
            channelId={channelId}
            placeholder={
              deletedHere
                ? "Este chat fue eliminado"
                : openClientArchived
                  ? "Cliente archivado"
                  : "Escribe un mensaje o @menciona a alguien..."
            }
            members={members}
            replyTo={replyTo}
            replyAuthor={
              replyTo ? members.find((m) => m.id === replyTo.authorId) : undefined
            }
            onCancelReply={() => setReplyTo(null)}
            onToast={setToast}
          />
          </div>
        </section>
      </div>
    </RevealStack>
  );
}

const TeamDrive = React.lazy(() => import("./TeamDrive"));
