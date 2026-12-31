/*
 * Keeps Daybook opening without a connection, and even when nothing is serving it.
 * Only the app itself is kept here. The diary lives in the browser's database and never passes through.
 * The build replaces LIST with the files of that build, so every new build brings a new worker.
 */
const LIST = { version: 'dev', core: [], rest: [] };
const PREFIX = 'daybook-2027-';
const NAME = PREFIX + LIST.version;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(NAME).then((cache) => cache.addAll(LIST.core.map((url) => new Request(url, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name.startsWith(PREFIX) && name !== NAME) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

// The other landscapes are fetched quietly once the page has settled, so each hour looks right offline too.
self.addEventListener('message', (e) => {
  if (e.data !== 'keep the rest') return;
  e.waitUntil(
    (async () => {
      const cache = await caches.open(NAME);
      for (const url of LIST.rest) if (!(await cache.match(url, { ignoreVary: true }))) await cache.add(url).catch(() => undefined);
    })(),
  );
});

// Servers label files "Vary: Origin", which would keep a script tag from finding the very file that was kept for it.
const find = (request) => caches.match(request, { ignoreVary: true });
const keep = (key, response) => caches.open(NAME).then((cache) => cache.put(key, response)).catch(() => undefined);
const soon = (promise, ms) => Promise.race([promise, new Promise((_, no) => setTimeout(() => no(new Error('slow')), ms))]);

self.addEventListener('fetch', (e) => {
  const { request } = e;
  // a page asking whether it is still the newest one wants to hear it from the server
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin || new URL(request.url).searchParams.has('fresh')) return;
  if (request.mode === 'navigate') {
    // the pages about Daybook are ordinary pages: they must neither replace the app's own page nor be answered with it
    const { pathname } = new URL(request.url);
    const home = new URL('./', self.location.href).pathname;
    if (pathname !== home && pathname !== `${home}index.html`) return;
    // the newest page when it can be had, the kept one otherwise
    e.respondWith(
      (async () => {
        const kept = await find('./');
        try {
          const fresh = await (kept ? soon(fetch(request), 4000) : fetch(request));
          if (fresh.ok) e.waitUntil(keep('./', fresh.clone()));
          return fresh.ok || !kept ? fresh : kept;
        } catch (error) {
          if (kept) return kept;
          throw error;
        }
      })(),
    );
    return;
  }
  e.respondWith(
    (async () => {
      const kept = await find(request);
      if (kept) return kept;
      const fresh = await fetch(request);
      if (fresh.ok) e.waitUntil(keep(request, fresh.clone()));
      return fresh;
    })(),
  );
});
