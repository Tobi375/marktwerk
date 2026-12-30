// Marktwerk Offline: zeigt sofort die gespeicherte Fassung und lädt Updates im Hintergrund nach.
// Bei einer neuen Version die Zahl erhöhen (marktwerk-v2 …), damit alte Caches aufgeräumt werden.
// Der Name ist eindeutig, weil alle Apps unter tobi375.github.io dieselbe Cache-Ablage teilen.
const CACHE = "marktwerk-v2";
const withTimeout = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(undefined), ms))]); // schwaches Netz blockiert nichts
const CORE = ["./", "index.html", "manifest.json", "apple-touch-icon.png", "icon-192.png", "icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  // Nur eigene alte Caches löschen, nie die anderer Apps auf derselben Domain (z. B. tagwerk-v1).
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("marktwerk-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const isFont = url.host === "fonts.googleapis.com" || url.host === "fonts.gstatic.com";
  if (url.origin !== location.origin && !isFont) return;
  // Nur Anfragen aus dem eigenen Ordner bedienen (/marktwerk/), nicht die anderer Apps.
  if (!isFont && !url.href.startsWith(self.registration.scope)) return;

  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const key = req.mode === "navigate" ? "index.html" : req;
      const cached = await cache.match(key, { ignoreSearch: true });
      const update = () => fetch(req).then((res) => {
        if (res && (res.ok || res.type === "opaque")) cache.put(key, res.clone());
        return res;
      });
      // Schriften ändern sich nie: aus dem Cache, sonst einmal laden.
      if (isFont) return cached || withTimeout(update().catch(() => null), 2500).then((r) => r || Response.error());
      // Alles andere: sofort aus dem Cache, die neue Fassung kommt beim nächsten Öffnen.
      if (cached) { e.waitUntil(update().catch(() => {})); return cached; }
      return update().catch(() => cache.match("index.html"));
    })
  );
});
