// Keep only public Postr files. Authentication, uploads and sharing always
// stay outside this worker. Use a separate cache for each hosting path.
const prefix = "racct-postr:" + self.registration.scope + ":";
const version = prefix + "2";
const shell = [
  "./", "index.html", "app.js", "review.js", "core.js", "art.js", "media.js",
  "lib/clips.js", "lib/JellyJellyCompilationModel.js", "lib/jellySongContract.js",
  "lib/jellySongAudio.js", "lib/jellySongVideo.js", "style.css", "mark.svg",
  "postr.webmanifest", "app-192.png", "app-512.png", "flight.png",
].map(path => new URL(path, self.registration.scope).href);

self.addEventListener("install", event => {
  event.waitUntil(caches.open(version).then(cache =>
    cache.addAll(shell.map(url => new Request(url, {cache: "reload", credentials: "omit"})))
  ));
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== version) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const {request} = event;
  if (request.method !== "GET") return;
  // The app routes on fragments. They share the same HTML document.
  const url = request.url.split("#", 1)[0];
  if (!shell.includes(url)) return;
  // Prefer the current deployment whenever reachable. Fall back to the
  // complete installation if the network fails, never to a cached account.
  event.respondWith(fetch(request).catch(async error => {
    const copy = await (await caches.open(version)).match(url);
    if (!copy) throw error;
    return copy;
  }));
});
