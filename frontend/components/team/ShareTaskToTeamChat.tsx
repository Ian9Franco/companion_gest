"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MessageSquareHeart } from "lucide-react";
import { useAppStore } from "@/lib/store";
import type { TaskItem } from "@/lib/types";

type Target = {
  key: string;
  label: string;
  hint?: string;
  channelId: string;
  createClientId?: string;
};

export function ShareTaskToTeamChat({
  task,
  className = "",
}: {
  task: TaskItem;
  className?: string;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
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

  const client = clients.find((c) => c.id === task.clientId);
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
          (ch.clientId === client.id || ch.id === client.id)
      );
      if (linked) {
        rows.push({
          key: `client-${linked.id}`,
          label: `Chat de ${client.name}`,
          hint: "Canal del cliente",
          channelId: linked.id,
        });
      } else {
        rows.push({
          key: `client-new-${client.id}`,
          label: `Crear chat de ${client.name}`,
          hint: "Se abre el canal del cliente",
          channelId: client.id,
          createClientId: client.id,
        });
      }
    }
    const seen = new Set<string>();
    for (const uid of task.assigneeIds) {
      if (!uid || uid === currentUser?.id || seen.has(uid)) continue;
      seen.add(uid);
      const member = members.find((m) => m.id === uid);
      const dm = chatChannels.find(
        (ch) => ch.kind === "dm" && ch.participantIds.includes(uid)
      );
      rows.push({
        key: `dm-${uid}`,
        label: member ? `Mensaje directo · ${member.name}` : "Mensaje directo",
        hint: "Con la planificación adjunta",
        channelId: dm?.id ?? `pending-dm-${uid}`,
      });
    }
    return rows;
  }, [task.assigneeIds, client, chatChannels, members, currentUser?.id]);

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
      const preview =
        task.itemType === "task"
          ? `Tarea: ${task.title}`
          : `Planificación: ${task.title}`;
      sendMessage(channelId, preview, { linkedTaskId: task.id });
      dialog.current?.close();
      router.push(`/team?channel=${encodeURIComponent(channelId)}`);
    } catch {
      setError("No pudimos enviar el enlace. Intentá de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setError("");
          dialog.current?.showModal();
        }}
        className={
          className ||
          "inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E6E2D8] bg-white px-3 py-2 text-[11px] font-bold text-[#141413] cursor-pointer hover:border-[#141413] disabled:opacity-50"
        }
      >
        <MessageSquareHeart className="w-3.5 h-3.5" />
        Compartir en Equipo
      </button>
      <dialog
        ref={dialog}
        aria-label="Compartir en chat del equipo"
        className="ui-panel m-auto max-h-[85dvh] w-[min(92vw,24rem)] overflow-y-auto rounded-2xl p-4 text-sm backdrop:bg-black/40"
      >
        <h3 className="font-editorial text-lg font-bold text-[#141413]">Enviar al chat</h3>
        <p className="mt-1 text-xs text-[#5C5A55]">
          Se publica un mensaje con la ficha de «{task.title}» para abrirla desde el hilo.
        </p>
        {error ? <p className="mt-2 text-xs font-semibold text-[#EF4444]">{error}</p> : null}
        <ul className="mt-3 space-y-1.5">
          {targets.map((target) => (
            <li key={target.key}>
              <button
                type="button"
                disabled={busy}
                onClick={() => void share(target)}
                className="w-full rounded-xl border border-[#E6E2D8] bg-[#FAF8F3] px-3 py-2.5 text-left text-xs font-bold hover:border-[#141413] cursor-pointer disabled:opacity-50"
              >
                <span className="block text-[#141413]">{target.label}</span>
                {target.hint ? (
                  <span className="block font-normal text-[#9A968E]">{target.hint}</span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="mt-3 w-full rounded-xl px-3 py-2 text-xs font-bold text-[#5C5A55] cursor-pointer"
          onClick={() => dialog.current?.close()}
        >
          Cerrar
        </button>
      </dialog>
    </>
  );
}