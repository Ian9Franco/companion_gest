import { describe, expect, it } from "vitest";
import { subscriptionUsesVapidKey, urlBase64ToUint8Array } from "./subscriptionKey";
import { VAPID_PUBLIC_KEY_FALLBACK } from "./vapidPublic";

describe("subscriptionUsesVapidKey", () => {
  it("matches when applicationServerKey equals the VAPID public key bytes", () => {
    const keyBytes = urlBase64ToUint8Array(VAPID_PUBLIC_KEY_FALLBACK);
    const buffer = keyBytes.slice().buffer;
    const subscription = {
      options: { applicationServerKey: buffer },
    } as PushSubscription;
    expect(subscriptionUsesVapidKey(subscription, VAPID_PUBLIC_KEY_FALLBACK)).toBe(true);
  });

  it("returns false when keys differ", () => {
    const keyBytes = urlBase64ToUint8Array(VAPID_PUBLIC_KEY_FALLBACK);
    const wrong = new Uint8Array(keyBytes);
    wrong[0] ^= 0xff;
    const subscription = {
      options: { applicationServerKey: wrong.buffer },
    } as PushSubscription;
    expect(subscriptionUsesVapidKey(subscription, VAPID_PUBLIC_KEY_FALLBACK)).toBe(false);
  });
});