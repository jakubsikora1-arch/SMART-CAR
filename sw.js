const CACHE = "obd-smart-v4-realtime-voice";
const FILES = [
  "./", "./index.html", "./manifest.json", "./css/app.css",
  "./js/app.js", "./js/voice-assistant.js", "./js/assistant-config.js", "./js/bluetooth.js", "./js/elm327.js", "./js/obd-parser.js"
];
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  event.respondWith((async () => {
    const cached = await caches.match(event.request);
    if (cached) return cached;
    try {
      const response = await fetch(event.request);
      if (response.ok) {
        const copy = response.clone();
        const cache = await caches.open(CACHE);
        await cache.put(event.request, copy);
      }
      return response;
    } catch {
      return caches.match("./index.html");
    }
  })());
});
