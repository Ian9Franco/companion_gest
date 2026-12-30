"use client";

import { useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { getSupabaseClient } from "./client";
import { ensureRealtimeAuth } from "./teamRealtime";
import type { TeamMember } from "@/lib/types";

export interface PresencePeer {
  userId: string;
  name: string;
  color: string;
  icon: TeamMember["icon"];
  avatarUrl?: string;
  /** Cliente activo en el planificador o ficha 360 */
  clientId?: string | null;
  /** Pieza/tarea seleccionada actualmente en el planificador */
  taskId?: string | null;
  /** Si está en modo edición activo (ej. Ficha 360 o inspector de pieza) */
  editing?: boolean;
  /** Timestamp ISO de cuándo empezó a editar esa entidad */
  since: string;
}

interface UseWorkspacePresenceOptions {
  /** Flavor actual (garantiza aislamiento total entre agencias) */
  flavorId: string | null | undefined;
  /** Sala lógica: ej. "planner" o "dossier:<clientId>" */
  room: string;
  /** Usuario actual */
  currentUser: TeamMember | null | undefined;
  /** Estado efímero que se comparte por WebSocket (0 queries a Postgres) */
  state: {
    clientId?: string | null;
    taskId?: string | null;
    editing?: boolean;
  };
}

/**
 * Presencia en tiempo real 100% en memoria sobre Supabase Realtime Presence:
 * - Cero queries a Postgres (no toca la base de datos ni genera escrituras).
 * - Solo emite `track()` cuando cambia realmente `clientId`, `taskId` o `editing`.
 * - Se libera automáticamente si el usuario cierra la pestaña o pierde conexión.
 */
export function useWorkspacePresence({
  flavorId,
  room,
  currentUser,
  state,
}: UseWorkspacePresenceOptions): PresencePeer[] {
  const [others, setOthers] = useState<PresencePeer[]>([]);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const subscribedRef = useRef(false);
  const lastSigRef = useRef<string>("");

  const userId = currentUser?.id;
  const userName = currentUser?.name ?? "Equipo";
  const userColor = currentUser?.color ?? "#4A1426";
  const userIcon = currentUser?.icon ?? "sparkles";
  const userAvatar = currentUser?.avatarUrl;

  const stateClientId = state.clientId ?? null;
  const stateTaskId = state.taskId ?? null;
  const stateEditing = Boolean(state.editing);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase || !flavorId || !room || !userId) {
      const t = window.setTimeout(() => setOthers([]), 0);
      return () => window.clearTimeout(t);
    }

    let cancelled = false;
    const topic = `presence:${flavorId}:${room}`;
    subscribedRef.current = false;
    lastSigRef.current = "";

    const syncPeers = (ch: RealtimeChannel) => {
      const raw = ch.presenceState<PresencePeer>();
      const list: PresencePeer[] = [];
      for (const [key, metas] of Object.entries(raw)) {
        if (key === userId || !Array.isArray(metas) || metas.length === 0) continue;
        // Si un usuario tiene varias pestañas, priorizar la que esté editando
        const preferred = metas.find((m) => m.editing || m.taskId) ?? metas[0];
        if (preferred) list.push(preferred);
      }
      setOthers(list);
    };

    let ch: RealtimeChannel | null = null;

    void (async () => {
      await ensureRealtimeAuth(supabase);
      if (cancelled) return;

      for (const existing of supabase.getChannels()) {
        if (existing.topic === `realtime:${topic}`) {
          void supabase.removeChannel(existing);
        }
      }

      ch = supabase.channel(topic, {
        config: { presence: { key: userId } },
      });
      channelRef.current = ch;

      ch.on("presence", { event: "sync" }, () => {
        if (!cancelled && ch) syncPeers(ch);
      });

      ch.subscribe((status) => {
        if (cancelled) return;
        if (status === "SUBSCRIBED" && ch) {
          subscribedRef.current = true;
          const sig = `${stateClientId ?? ""}|${stateTaskId ?? ""}|${stateEditing}`;
          lastSigRef.current = sig;
          void ch.track({
            userId,
            name: userName,
            color: userColor,
            icon: userIcon,
            avatarUrl: userAvatar,
            clientId: stateClientId,
            taskId: stateTaskId,
            editing: stateEditing,
            since: new Date().toISOString(),
          } satisfies PresencePeer);
        }
      });
    })();

    return () => {
      cancelled = true;
      subscribedRef.current = false;
      lastSigRef.current = "";
      if (ch) {
        void ch.untrack();
        void supabase.removeChannel(ch);
      }
      channelRef.current = null;
      setOthers([]);
    };
    // Reconectar solo si cambia el flavor, la sala o el usuario
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flavorId, room, userId]);

  // Actualizar presencia únicamente cuando cambia clientId / taskId / editing (nunca por tecla)
  useEffect(() => {
    const ch = channelRef.current;
    if (!ch || !subscribedRef.current || !userId) return;
    const sig = `${stateClientId ?? ""}|${stateTaskId ?? ""}|${stateEditing}`;
    if (sig === lastSigRef.current) return;
    lastSigRef.current = sig;

    void ch.track({
      userId,
      name: userName,
      color: userColor,
      icon: userIcon,
      avatarUrl: userAvatar,
      clientId: stateClientId,
      taskId: stateTaskId,
      editing: stateEditing,
      since: new Date().toISOString(),
    } satisfies PresencePeer);
  }, [
    userId,
    userName,
    userColor,
    userIcon,
    userAvatar,
    stateClientId,
    stateTaskId,
    stateEditing,
  ]);

  return others;
}
