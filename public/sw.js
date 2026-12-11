/* Nyx service worker — shell precache, SWR for artwork. Never touches /api/*, non-GET or non-ok responses. */
const SHELL = "nyx-shell-v1";
const ART = "nyx-art-v1";
const PRECACHE = ["/", "/offline.html", "/icon.svg", "/manifest.webmanifest", "/icons/icon-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE)).catch(() => undefined));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== ART && k.startsWith("nyx-")).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (e) => {
  if (e.data === "SKIP_WAITING") self.skipWaiting();
});

async function put(name, req, res) {
  if (!res || !res.ok || res.type === "opaque") return;
  const c = await caches.open(name);
  await c.put(req, res.clone());
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith("/api/")) return; // never intercept the API
    if (req.mode === "navigate") {
      e.respondWith(
        fetch(req)
          .then((res) => {
            put(SHELL, req, res);
            return res;
          })
          .catch(async () => (await caches.match(req)) || (await caches.match("/")) || (await caches.match("/offline.html")) || Response.error()),
      );
      return;
    }
    if (url.pathname.startsWith("/_next/static/") || /\.(png|svg|woff2?|ico|webmanifest)$/.test(url.pathname)) {
      e.respondWith(
        caches.match(req).then(
          (hit) =>
            hit ||
            fetch(req).then((res) => {
              put(SHELL, req, res);
              return res;
            }),
        ),
      );
    }
    return;
  }

  if ((url.hostname === "i.ytimg.com" || url.hostname === "i.scdn.co") && req.destination === "image") {
    e.respondWith(
      caches.open(ART).then(async (c) => {
        const hit = await c.match(req);
        const net = fetch(req)
          .then((res) => {
            if (res.ok && res.type !== "opaque") {
              c.put(req, res.clone());
              c.keys().then((ks) => ks.length > 400 && c.delete(ks[0]));
            }
            return res;
          })
          .catch(() => hit);
        return hit || net;
      }),
    );
  }
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((cs) => (cs[0] ? cs[0].focus() : self.clients.openWindow("/"))));
});
