// Family Quest Hub Service Worker — Push Notifications & Safe Offline Shell
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  if (!event.data) return;
  let payload = {
    title: "Family Quest Hub",
    body: "Something new arrived in your Circle!",
    url: "/vault",
    tag: "fqh-alert",
  };
  try {
    const parsed = event.data.json();
    payload = {
      title: parsed.title || payload.title,
      body: parsed.body || payload.body,
      url: parsed.url || payload.url,
      tag: parsed.tag || payload.tag,
    };
  } catch {
    payload.body = event.data.text() || payload.body;
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: payload.tag || "fqh-alert",
      renotify: Boolean(payload.tag),
      data: { url: payload.url },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          try {
            const clientOrigin = new URL(client.url).origin;
            const resolvedUrl = new URL(targetUrl, self.location.origin);
            if (clientOrigin === self.location.origin && "navigate" in client) {
              return client
                .navigate(resolvedUrl.href)
                .catch(() => {})
                .then(() => client.focus());
            }
          } catch {
            // Fall through to focusing the existing client
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
