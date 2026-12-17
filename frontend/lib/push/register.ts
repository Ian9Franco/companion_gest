import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveVapidPublicKey } from "./vapidPublic";
import { subscriptionUsesVapidKey, urlBase64ToUint8Array } from "./subscriptionKey";

const SW_URL = "/sw.js?v=6";

export function iosPushHint() {
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua);
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    ("standalone" in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
  if (ios && !standalone) {
    return "En iPhone esto solo funciona desde la app instalada en la pantalla de inicio (iOS 16.4 o posterior), no desde una pestaña de Safari.";
  }
  return "";
}

async function serviceWorkerRegistration(): Promise<ServiceWorkerRegistration> {
  if (!("serviceWorker" in navigator)) {
    throw new Error("Este navegador no puede recibir avisos.");
  }
  let registration = await navigator.serviceWorker.getRegistration("/");
  if (!registration) {
    registration = await navigator.serviceWorker.register(SW_URL, { scope: "/" });
  }
  return navigator.serviceWorker.ready;
}

/** Subscribes this device and stores the keys for the signed-in user. */
export async function registerDevicePush(supabase: SupabaseClient, userId: string) {
  if (!("PushManager" in window)) {
    throw new Error("Este navegador no puede recibir avisos.");
  }
  const vapidPublicKey = await resolveVapidPublicKey(supabase);
  const registration = await serviceWorkerRegistration();
  let subscription = await registration.pushManager.getSubscription();
  if (subscription && !subscriptionUsesVapidKey(subscription, vapidPublicKey)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription =
    subscription ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as BufferSource,
    }));
  const json = subscription.toJSON();
  const { error } = await supabase.from("push_subscriptions").upsert(
    {
      user_id: userId,
      endpoint: subscription.endpoint,
      p256dh: json.keys?.p256dh ?? "",
      auth: json.keys?.auth ?? "",
      user_agent: navigator.userAgent.slice(0, 240),
    },
    { onConflict: "user_id,endpoint" }
  );
  if (error) throw error;
}

/** Re-register when permission is already granted but this device is missing from push_subscriptions. */
export async function syncPushSubscriptionIfGranted(
  supabase: SupabaseClient,
  userId: string
): Promise<string | null> {
  if (
    typeof window === "undefined" ||
    !("Notification" in window) ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window)
  ) {
    return null;
  }
  if (Notification.permission !== "granted") return null;
  const iosHint = iosPushHint();
  if (iosHint) return null;
  try {
    const registration = await serviceWorkerRegistration();
    const subscription = await registration.pushManager.getSubscription();
    if (subscription) {
      const { data } = await supabase
        .from("push_subscriptions")
        .select("id")
        .eq("user_id", userId)
        .eq("endpoint", subscription.endpoint)
        .maybeSingle();
      if (data?.id) return null;
    }
    await registerDevicePush(supabase, userId);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : "No se pudo sincronizar la suscripción.";
  }
}