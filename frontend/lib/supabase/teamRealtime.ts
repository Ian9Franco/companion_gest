import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import type { TeamMessage } from "@/lib/types";

const HIDDEN_GRACE_MS = 12_000;

export async function ensureRealtimeAuth(supabase: SupabaseClient): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (token) await supabase.realtime.setAuth(token);
}

export type PresenceMode = "online" | "meeting";

export interface TeamRealtime {
  publish: (message: TeamMessage, scope: "shared" | "direct") => void;
  watchDirect: (channelId: string) => void;
  setStatus: (status: PresenceMode) => void;
  close: () => void;
}

/**
 * Live chat + presence for one flavor.
 * Broadcast carries the message immediately. Presence tracks availability
 * ("online" or "meeting" when busy/in a call) while this tab is open.
 */
export function openTeamRealtime(
  supabase: SupabaseClient,
  flavorId: string,
  userId: string,
  handlers: {
    onMessage: (message: TeamMessage) => void;
    onPresence: (statuses: Record<string, PresenceMode>) => void;
    onTouchLastSeen?: () => void;
  },
  initialStatus: PresenceMode = "online"
): TeamRealtime {
  const channel: RealtimeChannel = supabase.channel(`team:${flavorId}`, {
    config: { broadcast: { self: true }, presence: { enabled: true } },
  });
  let joined = false;
  let currentStatus: PresenceMode = initialStatus;
  let hideTimer: ReturnType<typeof setTimeout> | null = null;
  const directChannels = new Map<string, { channel: RealtimeChannel; joined: boolean; queue: TeamMessage[] }>();

  const watchDirect = (channelId: string) => {
    if (!channelId || directChannels.has(channelId)) return;
    const direct = supabase.channel(`dm:${channelId}`, {
      config: { broadcast: { self: true } },
    });
    const entry = { channel: direct, joined: false, queue: [] as TeamMessage[] };
    directChannels.set(channelId, entry);
    direct.on("broadcast", { event: "team_message" }, ({ payload }) => {
      const message = payload as TeamMessage;
      if (!message?.id || !message.content) return;
      handlers.onMessage(message);
    });
    direct.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        entry.joined = true;
        const pending = entry.queue.splice(0);
        for (const message of pending) {
          void direct.send({ type: "broadcast", event: "team_message", payload: message });
        }
      }
    });
  };

  const publishOnline = () => {
    const state = channel.presenceState<{ user_id?: string; status?: PresenceMode }>();
    const map: Record<string, PresenceMode> = {};
    for (const entries of Object.values(state)) {
      for (const entry of entries) {
        if (!entry.user_id) continue;
        // If any tab reports "meeting", keep "meeting" priority
        if (entry.status === "meeting" || !map[entry.user_id]) {
          map[entry.user_id] = entry.status === "meeting" ? "meeting" : "online";
        }
      }
    }
    handlers.onPresence(map);
  };

  let trackTimer: ReturnType<typeof setTimeout> | null = null;
  const track = () => {
    if (trackTimer) clearTimeout(trackTimer);
    trackTimer = setTimeout(() => {
      trackTimer = null;
      if (!joined) return;
      void channel.track({ user_id: userId, status: currentStatus });
    }, 300);
  };

  const untrack = () => {
    handlers.onTouchLastSeen?.();
    if (!joined) return;
    void channel.untrack();
  };

  channel
    .on("broadcast", { event: "team_message" }, ({ payload }) => {
      const message = payload as TeamMessage;
      if (!message?.id || !message.content) return;
      handlers.onMessage(message);
    })
    .on("presence", { event: "sync" }, publishOnline)
    .on("presence", { event: "join" }, publishOnline)
    .on("presence", { event: "leave" }, publishOnline);

  channel.subscribe((status) => {
    if (status === "SUBSCRIBED") {
      joined = true;
      if (document.visibilityState !== "hidden") track();
      return;
    }
    if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
      joined = false;
      console.warn(`[team] canal ${status}`);
    }
  });

  const onVisibility = () => {
    if (document.visibilityState === "hidden") {
      if (hideTimer) clearTimeout(hideTimer);
      hideTimer = setTimeout(() => {
        hideTimer = null;
        untrack();
      }, HIDDEN_GRACE_MS);
      return;
    }
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
    handlers.onTouchLastSeen?.();
    track();
  };

  const onLeave = () => {
    if (hideTimer) clearTimeout(hideTimer);
    untrack();
  };

  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pagehide", onLeave);
  window.addEventListener("beforeunload", onLeave);

  return {
    watchDirect,
    setStatus(next) {
      currentStatus = next;
      if (joined && document.visibilityState !== "hidden") {
        void channel.track({ user_id: userId, status: currentStatus });
      }
    },
    publish(message, scope) {
      if (scope === "direct") {
        watchDirect(message.channelId);
        const entry = directChannels.get(message.channelId);
        if (!entry) return;
        if (!entry.joined) {
          entry.queue.push(message);
          return;
        }
        void entry.channel.send({
          type: "broadcast",
          event: "team_message",
          payload: message,
        });
        return;
      }
      if (!joined) return;
      void channel.send({
        type: "broadcast",
        event: "team_message",
        payload: message,
      });
    },
    close() {
      if (hideTimer) clearTimeout(hideTimer);
      if (trackTimer) clearTimeout(trackTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onLeave);
      window.removeEventListener("beforeunload", onLeave);
      void supabase.removeChannel(channel);
      for (const entry of directChannels.values()) {
        void supabase.removeChannel(entry.channel);
      }
      directChannels.clear();
    },
  };
}
