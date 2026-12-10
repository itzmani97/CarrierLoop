const CACHE_NAME = "carrierloop-tms-v1";

self.addEventListener("install", (e) => {
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(clients.claim());
});

self.addEventListener("fetch", (e) => {
  // Bypass service worker for api and socket.io requests
  if (e.request.url.includes("/api/") || e.request.url.includes("/socket.io")) {
    return;
  }
  
  e.respondWith(
    fetch(e.request).catch(async () => {
      const cached = await caches.match(e.request);
      if (cached) return cached;
      return new Response("Network error", {
        status: 503,
        statusText: "Service Unavailable",
        headers: { "Content-Type": "text/plain" }
      });
    })
  );
});
