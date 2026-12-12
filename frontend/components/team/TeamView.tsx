"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { Archive, ArchiveRestore, Hash, Mail, MessageCircle, Monitor, Plus, Send, Trash2, Video } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { CLIENT_PALETTES } from "@/lib/types";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";

const STATUS_BADGE: Record<string, { label: string; color: string }> = {
  online: { label: "En línea", color: "#22C55E" },
  offline: { label: "Desconectado", color: "#9A968E" },
  focus: { label: "En foco", color: "#F59E0B" },
  meeting: { label: "En reunión", color: "#EC4899" },
};

export function TeamView() {
  const {
    clients,
    members,
    currentUser,
    messages,
    tasks,
    sendMessage,
    updateAnydeskId,
    notifyIncomingEmail,
    chatChannels,
    openDirectMessage,
    createClientChat,
    setChannelArchived,
    deleteChatChannel,
  } = useAppStore();
  const [channelId, setChannelId] = useState<string>("general");
  const [draft, setDraft] = useState("");
  const [myAnydesk, setMyAnydesk] = useState(currentUser?.anydeskId ?? "");
  const [showNewChat, setShowNewChat] = useState(false);
  const [newChatClientId, setNewChatClientId] = useState("");
  const [newChatName, setNewChatName] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(false);
  const [chatError, setChatError] = useState("");

  const channelMessages = messages.filter((m) => m.channelId === channelId);
  const hiddenClientIds = new Set(
    chatChannels
      .filter((channel) => channel.kind === "client" && (channel.archivedAt || channel.deletedAt))
      .flatMap((channel) => [channel.id, channel.clientId].filter((id): id is string => Boolean(id)))
  );
  const namedChats = chatChannels.filter(
    (channel) =>
      channel.kind === "client" && !channel.clientId && !channel.archivedAt && !channel.deletedAt
  );
  const archivedChats = chatChannels.filter(
    (channel) => channel.kind === "client" && channel.archivedAt && !channel.deletedAt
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

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    sendMessage(channelId, draft);
    setDraft("");
  };

  const handleInstantMeet = () => {
    window.open("https://meet.google.com/new", "_blank", "noopener,noreferrer");
    sendMessage(
      channelId,
      "Abrí una sala de Google Meet instantánea para sincronizar.",
      { isMeetingInvite: true }
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-editorial text-2xl md:text-3xl font-bold text-[#141413]">
          Equipo
        </h1>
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
          <Mail className="w-3.5 h-3.5 text-[#EC4899]" />
          <span>Probar aviso de mail entrante</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <aside className="order-2 lg:order-1 lg:col-span-5 space-y-4">
          {/* Canales */}
          <div className="rounded-2xl bg-white border border-[#E6E2D8] p-4 space-y-3 shadow-[var(--shadow-card)]">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#9A968E] px-2 mb-1">
                Canales
              </p>
              <button
                type="button"
                onClick={() => setChannelId("general")}
                className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer transition-colors ${
                  channelId === "general"
                    ? "bg-[#141413] text-white"
                    : "text-[#141413] hover:bg-[#FAF8F3]"
                }`}
              >
                <Hash className="w-3.5 h-3.5" />
                <span>General del equipo</span>
              </button>

              {clients
                .filter((client) => !hiddenClientIds.has(client.id))
                .map((client) => {
                  const palette = CLIENT_PALETTES[client.palette];
                  const active = channelId === client.id;
                  return (
                    <button
                      key={client.id}
                      type="button"
                      onClick={() => setChannelId(client.id)}
                      className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer transition-colors ${
                        active ? "bg-[#141413] text-white" : "text-[#141413] hover:bg-[#FAF8F3]"
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-sm shrink-0"
                        style={{ backgroundColor: palette.bg }}
                      />
                      <span className="truncate">{client.name}</span>
                    </button>
                  );
                })}
              {namedChats.map((channel) => {
                const active = channelId === channel.id;
                return (
                  <button
                    key={channel.id}
                    type="button"
                    onClick={() => setChannelId(channel.id)}
                    className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer transition-colors ${
                      active ? "bg-[#141413] text-white" : "text-[#141413] hover:bg-[#FAF8F3]"
                    }`}
                  >
                    <Hash className="w-3.5 h-3.5" />
                    <span className="truncate">{channel.name}</span>
                  </button>
                );
              })}
            </div>

            <div>
              <div className="flex items-center justify-between px-2 mb-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#9A968E]">
                  Mensajes directos
                </p>
              </div>
              {members
                .filter((member) => member.id !== currentUser?.id)
                .map((member) => {
                  const existing = directChats.find((channel) =>
                    channel.participantIds.includes(member.id)
                  );
                  const active = existing ? channelId === existing.id : false;
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={async () => {
                        setChatError("");
                        const id = existing?.id ?? (await openDirectMessage(member.id));
                        if (!id) {
                          setChatError("No se pudo abrir el mensaje directo.");
                          return;
                        }
                        setChannelId(id);
                      }}
                      className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer transition-colors ${
                        active ? "bg-[#141413] text-white" : "text-[#141413] hover:bg-[#FAF8F3]"
                      }`}
                    >
                      <ProfileAvatar
                        icon={member.icon}
                        color={member.color}
                        avatarUrl={member.avatarUrl}
                        size="xs"
                      />
                      <span className="truncate">{member.name}</span>
                      <MessageCircle className="w-3 h-3 ml-auto opacity-60" />
                    </button>
                  );
                })}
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
                    const id = await createClientChat({
                      clientId: newChatClientId || undefined,
                      name: newChatName,
                    });
                    if (!id) {
                      setChatError("No se pudo crear el chat.");
                      return;
                    }
                    setChannelId(id);
                    setShowNewChat(false);
                    setNewChatClientId("");
                    setNewChatName("");
                  }}
                >
                  <select
                    value={newChatClientId}
                    onChange={(event) => setNewChatClientId(event.target.value)}
                    className="w-full rounded-xl border border-[#E6E2D8] bg-[#FAF8F3] px-3 py-2 text-xs"
                  >
                    <option value="">Elegí un cliente (opcional)</option>
                    {clients.map((client) => (
                      <option key={client.id} value={client.id}>
                        {client.name}
                      </option>
                    ))}
                  </select>
                  <input
                    value={newChatName}
                    onChange={(event) => setNewChatName(event.target.value)}
                    placeholder="O poné un nombre"
                    className="w-full rounded-xl border border-[#E6E2D8] bg-[#FAF8F3] px-3 py-2 text-xs"
                  />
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
                        onClick={() => setChannelId(channel.id)}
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

          {/* Integrantes con Email, Meet y AnyDesk ID */}
          <div className="rounded-2xl bg-white border border-[#E6E2D8] p-4 space-y-3 shadow-[var(--shadow-card)]">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#9A968E]">
                Equipo Palo Alto · Meet, Mail & AnyDesk
              </p>
            </div>

            {currentUser && (
              <div className="rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] p-2.5 flex items-center gap-2">
                <Monitor className="w-3.5 h-3.5 text-[#5C5A55] shrink-0" />
                <input
                  type="text"
                  value={myAnydesk}
                  onChange={(e) => setMyAnydesk(e.target.value)}
                  placeholder="Tu AnyDesk ID..."
                  className="flex-1 bg-transparent text-xs font-mono focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => updateAnydeskId(myAnydesk)}
                  className="rounded-lg bg-[#141413] text-white px-2.5 py-1 text-[10px] font-bold cursor-pointer"
                >
                  Guardar ID
                </button>
              </div>
            )}

            <div className="space-y-2.5">
              {members.map((m) => {
                const st = STATUS_BADGE[m.status];
                const cleanAnydesk = (m.anydeskId ?? "").replace(/\s+/g, "");
                return (
                  <div
                    key={m.id}
                    className="rounded-xl border border-[#E6E2D8] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ProfileAvatar icon={m.icon} color={m.color} avatarUrl={m.avatarUrl} size="sm" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#141413] truncate">
                            {m.name}
                          </p>
                          <p className="text-[10px] text-[#5C5A55] truncate">
                            {m.email}
                          </p>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#FAF8F3] px-2 py-0.5 text-[10px] font-semibold text-[#5C5A55] shrink-0">
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: st.color }}
                        />
                        {st.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <a
                        href={`mailto:${m.email}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#FAF8F3] hover:bg-[#141413] hover:text-white px-2.5 py-1 text-[10px] font-bold transition-colors"
                      >
                        <Mail className="w-3 h-3" /> Enviar mail
                      </a>
                      <a
                        href={`https://meet.google.com/new`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-[#DCFCE7] text-[#14532D] px-2.5 py-1 text-[10px] font-bold"
                      >
                        <Video className="w-3 h-3" /> Meet
                      </a>
                      {cleanAnydesk && (
                        <a
                          href={`anydesk:${cleanAnydesk}`}
                          title={`Conectar por AnyDesk (${m.anydeskId})`}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#FAD4C0] text-[#7C2D12] px-2.5 py-1 text-[10px] font-bold font-mono"
                        >
                          <Monitor className="w-3 h-3" /> {m.anydeskId}
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Hilo */}
        <section className="order-1 lg:order-2 lg:col-span-7 rounded-2xl bg-white border border-[#E6E2D8] p-5 flex flex-col min-h-[420px] lg:min-h-[520px] justify-between shadow-[var(--shadow-card)]">
          <div className="space-y-4">
            <div className="pb-3 border-b border-[#E6E2D8] flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-editorial text-lg font-bold text-[#141413]">
                {isDirect ? channelTitle() : `# ${channelTitle().replace(/^# /, "")}`}
              </h2>
              <div className="flex flex-wrap items-center gap-1.5">
                {isClientChat && (
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await setChannelArchived(channelId, !isArchived);
                      if (!ok) setChatError("No se pudo actualizar el archivo.");
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] px-2.5 py-1.5 text-[11px] font-bold cursor-pointer"
                  >
                    {isArchived ? <ArchiveRestore className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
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
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#F6C8E4] hover:bg-[#E5A7CD] text-[#141413] px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors"
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>Meet automático</span>
                </button>
              </div>
            </div>
            {pendingDelete && (
              <div className="rounded-xl border border-[#FAD4C0] bg-[#FFF7F2] p-3 text-xs space-y-2">
                <p className="font-semibold text-[#7C2D12]">
                  ¿Eliminar este chat y todos sus mensajes? Esta acción no se puede deshacer.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await deleteChatChannel(channelId);
                      setPendingDelete(false);
                      if (!ok) {
                        setChatError("No se pudo eliminar el chat.");
                        return;
                      }
                      setChannelId("general");
                    }}
                    className="rounded-lg bg-[#7C2D12] text-white px-3 py-1.5 text-[11px] font-bold cursor-pointer"
                  >
                    Eliminar chat
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingDelete(false)}
                    className="rounded-lg bg-white border border-[#E6E2D8] px-3 py-1.5 text-[11px] font-bold cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
              {channelMessages.map((msg) => {
                const author = members.find((m) => m.id === msg.authorId);
                const linkedTask = msg.linkedTaskId
                  ? tasks.find((t) => t.id === msg.linkedTaskId)
                  : undefined;

                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={MOTION_SPRINGS.snappy}
                    className="flex items-start gap-3"
                  >
                    <ProfileAvatar
                      icon={author?.icon ?? "sparkles"}
                      color={author?.color ?? "#FCE694"}
                      avatarUrl={author?.avatarUrl}
                      size="sm"
                    />
                    <div className="flex-1 rounded-2xl bg-[#FAF8F3] border border-[#E6E2D8] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#141413]">
                          {author?.name ?? "Equipo"}
                        </span>
                        <div className="flex items-center gap-2">
                          {msg.pendingSync && (
                            <span className="rounded-md bg-[#FAD4C0] px-2 py-0.5 text-[10px] font-bold text-[#4A1E05]">
                              Pendiente offline
                            </span>
                          )}
                          <span className="text-[10px] text-[#9A968E] tabular-nums">
                            {msg.timestamp}
                          </span>
                        </div>
                      </div>
                      <p className="text-xs text-[#141413] mt-1 leading-relaxed">
                        {msg.content}
                      </p>

                      {linkedTask && (
                        <div className="mt-2 inline-flex items-center gap-2 rounded-lg bg-white border border-[#E6E2D8] px-3 py-1 text-[11px] font-semibold">
                          <span className="w-2 h-2 rounded-full bg-[#3B82F6]" />
                          <span>{linkedTask.title}</span>
                        </div>
                      )}

                      {msg.isMeetingInvite && (
                        <div className="mt-2">
                          <a
                            href="https://meet.google.com/new"
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#141413] text-white px-3 py-1 text-[11px] font-semibold"
                          >
                            <Video className="w-3 h-3" /> Abrir Google Meet
                          </a>
                        </div>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>

          <form
            onSubmit={handleSend}
            className="pt-4 mt-4 border-t border-[#E6E2D8] flex gap-2"
          >
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Escribe un mensaje o @menciona a alguien..."
              className="flex-1 rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] px-4 py-2.5 text-xs focus:outline-none focus:border-[#141413]"
            />
            <button
              type="submit"
              className="rounded-xl bg-[#141413] text-white px-4 py-2.5 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#2A2A28] cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Enviar</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
