export function urlBase64ToUint8Array(value: string): Uint8Array {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}

/** True when an existing Push subscription was created with a different VAPID key. */
export function subscriptionUsesVapidKey(
  subscription: PushSubscription,
  vapidPublicKey: string
): boolean {
  const expected = urlBase64ToUint8Array(vapidPublicKey);
  const subKey = subscription.options.applicationServerKey;
  if (!subKey) return false;
  const actual = new Uint8Array(subKey);
  if (actual.length !== expected.length) return false;
  for (let i = 0; i < actual.length; i += 1) {
    if (actual[i] !== expected[i]) return false;
  }
  return true;
}