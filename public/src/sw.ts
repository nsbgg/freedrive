const CACHE_NAME = "freedrive-shell-v4";
const APP_SHELL = [
  "../",
  "../index.html",
  "../styles.css",
  "../dist/app.js",
  "../manifest.webmanifest",
  "../fd.svg",
  "../icons/app-icon.svg",
  "../icons/favicon.svg",
  "../icons/spotify.svg",
  "../icons/nav_arrow.svg",
  "../icons/layers.svg",
];

const swSelf = self as unknown as ServiceWorkerGlobalScope;

swSelf.addEventListener("install", () => {
  void swSelf.skipWaiting();
});

swSelf.addEventListener("activate", (event: ExtendableEvent) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)),
    )),
  );
  void swSelf.clients.claim();
});

swSelf.addEventListener("fetch", (event: FetchEvent) => {
  if (event.request.method !== "GET") return;
  // Never cache authentication or other API responses. They depend on the
  // current cookies and must always be validated by the backend.
  if (new URL(event.request.url).pathname.startsWith("/api/")) return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request)
        .then((response) => {
          if (!response || response.status !== 200 || response.type !== "basic") return response;
          const responseClone = response.clone();
          void caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseClone));
          return response;
        })
        .catch(() =>
          caches.match("./index.html").then((fallback) => fallback ?? Response.error()),
        );
    }),
  );
});

// export {};
