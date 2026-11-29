// Guarda la app en el celular para que abra sin internet.
// LECCIÓN: al cambiar cualquier archivo hay que subir VERSION; así el celular baja la versión nueva.
const VERSION = "mis-ventas-v2";
const ARCHIVOS = ["./", "index.html", "estilos.css", "app.js", "logica.js", "manifest.webmanifest", "icono.svg", "icono-180.png", "icono-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Primero lo guardado (abre al instante y sin internet); de fondo se actualiza para la próxima vez.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async (c) => {
    const guardado = await c.match(e.request, { ignoreSearch: true });
    const red = fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => guardado);
    return guardado || red;
  }));
});
