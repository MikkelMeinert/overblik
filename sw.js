// Overblik service worker: opens the app offline, and shows the evening push.
// Bump CACHE on every deploy (SHARED-RULES): the new name makes the browser fetch the shell again and drop the old copy.
// It caches only the shell from this origin. Calls to api.github.com are never cached here; the app keeps its own copy.
const CACHE = "overblik-v43";
const NAV = "overblik-nav", NAV_KEY = "./__nav";   // the page a push asks for (8 Dec); kept apart from the shell cache
const SHELL = ["./", "index.html", "manifest.webmanifest", "icon-180.png", "icon-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith("overblik-") && k !== CACHE && k !== NAV).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Network first, so a deploy shows at once when online; the cached shell when offline.
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || caches.match("index.html"))));
});

// Payload from planner/action.py: { title, body, url, date, tag? }. One notification per evening: a later one replaces it.
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "Overblik", {
    body: d.body || "Tomorrow is planned. Open Overblik.",
    tag: d.tag || "overblik-evening",   // a reminder has its own tag (18 Dec), so the evening push never replaces it
    renotify: true, icon: "icon-180.png", data: { url: d.url || "./" },
  }));
});

// A tap on the push opens the page it names (#tomorrow, #week). The Home Screen app on iOS comes back where it was and
// ignores the address, and client.navigate() does nothing there (wish of 6 Dec: "I am just sent to the app on the last tab").
// So the page is also left in a small cache that the app reads on start and whenever it comes to the front, and an open
// window is told directly.
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "./", self.registration.scope);
  const page = url.hash.slice(1);
  e.waitUntil((async () => {
    if (page) {
      try { const c = await caches.open(NAV); await c.put(new Request(NAV_KEY), new Response(JSON.stringify({ page, at: Date.now() }))); } catch (err) {}
    }
    const list = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const open = list.find(c => c.url.startsWith(self.registration.scope));
    if (open) {
      if (page) open.postMessage({ type: "open-page", page });
      try { await open.focus(); } catch (err) {}
      return;
    }
    await self.clients.openWindow(url.href);
  })());
});
