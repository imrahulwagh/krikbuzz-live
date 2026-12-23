// Only cache the public shell. Keep authenticated requests and all API data out.
const shell = "krik-shell-v1";
self.addEventListener("install", (e) =>
  e.waitUntil(
    (async () => {
      const cache = await caches.open(shell);
      const page = await fetch("/", { cache: "reload" });
      if (!page.ok) throw Error("Shell unavailable");
      const html = await page.clone().text();
      const assets = Array.from(
        html.matchAll(/(?:href|src)="(\/assets\/[^"]+)"/g),
        (m) => m[1],
      );
      if (!assets.length) throw Error("Missing assets");
      await cache.addAll(assets);
      await cache.put("/", page);
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const r = e.request,
    u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin) return;
  if (r.mode === "navigate" && u.pathname === "/")
    e.respondWith(
      fetch(r).catch(() => caches.match("/", { cacheName: shell })),
    );
  else if (u.pathname.startsWith("/assets/"))
    e.respondWith(
      caches.match(r, { cacheName: shell }).then((hit) => hit || fetch(r)),
    );
});

self.addEventListener("push", (event) => {
  const data = event.data?.json();
  if (!Number.isSafeInteger(data?.seq) || typeof data.body !== "string") return;
  event.waitUntil(
    self.registration
      .showNotification(
        data.test ? "Krikbuzz test" : "Wicket · Krikbuzz demo",
        {
          body: data.body,
          tag: "demo-wicket-" + data.seq,
          icon: "/icon.svg",
        },
      )
      .then(
        () => "wicket-test-received",
        () => "wicket-test-failed",
      )
      .then(async (type) => {
        if (data.test)
          for (const client of await self.clients.matchAll({
            type: "window",
            includeUncontrolled: true,
          }))
            client.postMessage({ type });
      }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/#demo"));
});
