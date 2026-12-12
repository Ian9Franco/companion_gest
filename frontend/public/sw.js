self.addEventListener("install", () => {
  self.skipWaiting();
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
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.startsWith(self.location.origin) && "focus" in client) {
          return client.focus().then((focused) => {
            if (focused && "navigate" in focused) return focused.navigate(target);
            return focused;
          });
        }
      }
      return self.clients.openWindow(target);
    })
  );
});
