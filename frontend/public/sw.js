/* Push-only worker: no fetch handler, no skipWaiting on install (avoids mid-session SW takeover). */
self.addEventListener("install", () => {
  // Stay in "waiting" until tabs close; new version activates on next visit.
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

const DEFAULT_ICON = "/flavors/paloalto/Monograma%20PA%20en%20marfil%20sobre%20borgo%C3%B1a.png";

self.addEventListener("push", (event) => {
  event.waitUntil((async () => {
    let data = {};
    try {
      data = event.data ? event.data.json() : {};
    } catch {
      data = { title: "Palo Alto", body: event.data ? event.data.text() : "" };
    }
    await self.registration.showNotification(data.title || "Palo Alto", {
      body: data.body || "Tenés un aviso nuevo",
      icon: data.icon || DEFAULT_ICON,
      badge: data.badge || data.icon || DEFAULT_ICON,
      tag: data.tag || "palo-alto",
      data: { url: data.url || "/" },
    });
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = event.notification.data && event.notification.data.url ? event.notification.data.url : "/";
  const target = new URL(path, self.location.origin).href;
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
