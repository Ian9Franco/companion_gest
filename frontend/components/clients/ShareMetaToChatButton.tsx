"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MessageSquareShare, X } from "lucide-react";
import { useAppStore } from "@/lib/store";

type Target = {
  key: string;
  label: string;
  hint: string;
  channelId: string;
  createClientId?: string;
};

interface ShareMetaToChatButtonProps {
  clientId: string;
  clientName?: string;
  title: string;
  summary: string;
  compact?: boolean;
}

export function ShareMetaToChatButton({
  clientId,
  clientName,
  title,
  summary,
  compact = false,
}: ShareMetaToChatButtonProps) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const {
    members,
    currentUser,
    clients,
    chatChannels,
    sendMessage,
    createClientChat,
    openDirectMessage,
  } = useAppStore();

  const client = clients.find((c) => c.id === clientId);
  const resolvedClientName = clientName ?? client?.name ?? "Cliente";

  const targets = useMemo(() => {
    const rows: Target[] = [
      {
        key: "general",
        label: "General del equipo",
        hint: "Chat grupal de la agencia",
        channelId: "general",
      },
    ];

    if (client && !client.archivedAt) {
      const linked = chatChannels.find(
        (ch) =>
          ch.kind === "client" &&
          !ch.deletedAt &&
          (ch.clientId === client.id || ch.id === client.id),
      );
      if (linked) {
        rows.push({
          key: `client-${linked.id}`,
          label: `Chat de ${resolvedClientName}`,
          hint: "Canal del cliente",
          channelId: linked.id,
        });
      } else {
        rows.push({
          key: `client-new-${client.id}`,
          label: `Crear chat de ${resolvedClientName}`,
          hint: "Se abre el canal del cliente",
          channelId: client.id,
          createClientId: client.id,
        });
      }
    }

    for (const member of members) {
      if (!member.id || member.id === currentUser?.id) continue;
      const dm = chatChannels.find(
        (ch) => ch.kind === "dm" && ch.participantIds.includes(member.id),
      );
      rows.push({
        key: `dm-${member.id}`,
        label: `Mensaje directo · ${member.name}`,
        hint: member.role || "Equipo",
        channelId: dm?.id ?? `pending-dm-${member.id}`,
      });
    }

    return rows;
  }, [client, resolvedClientName, chatChannels, members, currentUser?.id]);

  async function share(target: Target) {
    setBusy(true);
    setError("");
    let channelId = target.channelId;
    try {
      if (target.createClientId) {
        const created = await createClientChat({ clientId: target.createClientId });
        if (!created) throw new Error("create-client");
        channelId = created;
      } else if (channelId.startsWith("pending-dm-")) {
        const memberId = channelId.replace("pending-dm-", "");
        const opened = await openDirectMessage(memberId);
        if (!opened) throw new Error("open-dm");
        channelId = opened;
      }

      const origin =
        typeof window !== "undefined" ? window.location.origin : "https://companion-gest.vercel.app";
      const lines = [
        `📊 Meta Ads · ${resolvedClientName}`,
        title,
        summary,
        note.trim() ? `💬 ${note.trim()}` : "",
        `🔗 ${origin}/clients/${clientId}?tab=marketing`,
      ].filter(Boolean);

      sendMessage(channelId, lines.join("\n"));
      setNote("");
      dialog.current?.close();
      router.push(`/team?channel=${encodeURIComponent(channelId)}`);
    } catch {
      setError("No pudimos enviar el mensaje. Intentá de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        disabled={busy}
        title="Compartir en chat para hablar de esto"
        onClick={(e) => {
          e.stopPropagation();
          setError("");
          dialog.current?.showModal();
        }}
        className={
          compact
            ? "inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-muted)] hover:border-[var(--border-strong)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
            : "inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] px-2 py-1 text-[10.5px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
        }
      >
        <MessageSquareShare className="w-3 h-3" />
        {!compact && <span>Compartir</span>}
      </button>

      <dialog
        ref={dialog}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current?.close();
        }}
        aria-label="Compartir en chat"
        className="ui-panel m-auto max-h-[85dvh] w-[min(92vw,26rem)] overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-sm text-[var(--text-primary)] backdrop:bg-black/50"
      >
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="min-w-0">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
              Compartir en chat · {resolvedClientName}
            </h4>
            <p className="text-xs font-bold text-[var(--text-primary)] mt-1 truncate">
              {title}
            </p>
            <p className="text-[11px] text-[var(--text-muted)] line-clamp-2">
              {summary}
            </p>
          </div>
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <label className="block mb-3">
          <span className="block text-[10.5px] font-bold uppercase text-[var(--text-muted)] mb-1">
            Comentario opcional
          </span>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ej. Revisemos este cambio / anuncio..."
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
          />
        </label>

        {error && <p className="text-xs font-semibold text-rose-500 mb-2">{error}</p>}

        <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
          {targets.map((target) => (
            <button
              key={target.key}
              type="button"
              disabled={busy}
              onClick={() => void share(target)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 hover:border-[var(--accent-primary)] px-3 py-2 text-left transition-colors cursor-pointer disabled:opacity-50"
            >
              <p className="text-xs font-bold text-[var(--text-primary)]">{target.label}</p>
              <p className="text-[10.5px] text-[var(--text-muted)]">{target.hint}</p>
            </button>
          ))}
        </div>
      </dialog>
    </>
  );
}
