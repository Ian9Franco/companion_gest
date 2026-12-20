/* Push-only worker: no fetch handler, no skipWaiting on install (avoids mid-session SW takeover). */
self.addEventListener("install", () => {
  // Stay in "waiting" until tabs close; new version activates on next visit.
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

const DEFAULT_ICON = "/companion.jpg";

function resolveNotificationUrl(relative) {
  const raw = typeof relative === "string" && relative.trim() ? relative.trim() : "/";
  try {
    return new URL(raw, self.location.origin).href;
  } catch {
    return new URL("/", self.location.origin).href;
  }
}

function resolveAssetUrl(path) {
  if (typeof path !== "string" || !path.trim()) return resolveNotificationUrl(DEFAULT_ICON);
  if (/^https?:\/\//i.test(path)) return path;
  return resolveNotificationUrl(path);
}

self.addEventListener("push", (event) => {
  event.waitUntil((async () => {
    let data = {};
    try {
      data = event.data ? event.data.json() : {};
    } catch {
      const text = event.data ? event.data.text() : "";
      data = { title: "Companion", body: text || "Tenés un aviso nuevo" };
    }
    const url = typeof data.url === "string" ? data.url : "/";
    await self.registration.showNotification(data.title || "Companion", {
      body: data.body || "Tenés un aviso nuevo",
      icon: resolveAssetUrl(data.icon),
      badge: resolveAssetUrl(data.badge || data.icon),
      tag: data.tag || "companion-push",
      data: { url },
    });
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path =
    event.notification.data && event.notification.data.url ? event.notification.data.url : "/";
  const target = resolveNotificationUrl(path);
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (clientList) => {
      const open = clientList.find((client) => client.url.startsWith(self.location.origin));
      if (open) {
        open.postMessage({ type: "navigate", url: path });
        if ("navigate" in open) await open.navigate(target);
        return open.focus();
      }
      return self.clients.openWindow(target);
    })
  );
});
