// Offline support. Online, files always come fresh from the network so updates arrive at once.
// If the page itself cannot be reached, that whole visit is served from the last good copy.
const CACHE = '100days-v2', CORE = ['./', 'styles.css', 'src/main.js', 'manifest.webmanifest', 'vendor/three.module.js', 'vendor/three.core.js', 'vendor/peerjs.min.js', 'icons/icon-192.png'];
let offlineUntil = 0;
const good = r => r && r.status === 200 && r.type === 'basic' && !r.redirected;
const keep = async (key, r) => { if (good(r)) await (await caches.open(CACHE)).put(key, r.clone()); return r; };
const saved = key => caches.match(key, { ignoreSearch: true });

self.addEventListener('install', e => e.waitUntil(Promise.allSettled(CORE.map(u => fetch(u, { cache: 'reload' }).then(r => keep(u, r)))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('100days-') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
// The first visit loads before this worker is in charge, so the page hands over its file list.
self.addEventListener('message', e => { if (e.data?.type !== 'keep') return; const here = self.registration.scope; e.waitUntil((async () => { let n = 0; for (const u of e.data.files.slice(0, 200)) { if (!String(u).startsWith(here)) continue; try { if (!await saved(u)) await keep(u, await fetch(u)); if (await saved(u)) n++; } catch { /* next visit will try again */ } } e.source?.postMessage({ type: 'kept', n }); })()); });

self.addEventListener('fetch', e => {
  const q = e.request, url = new URL(q.url); if (q.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope) || url.pathname.startsWith('/api/')) return;
  if (q.mode === 'navigate') {
    e.respondWith((async () => { const late = new Promise((_, no) => setTimeout(() => no(new Error('slow')), 7000)), net = fetch(q); try { const r = await Promise.race([net, late]); offlineUntil = 0; if (good(r) && url.pathname === new URL(self.registration.scope).pathname) e.waitUntil(keep('./', r.clone())); return r; } catch { const c = await saved('./'); if (!c) return net; offlineUntil = Date.now() + 45000; return c; } })());
    return;
  }
  if (Date.now() < offlineUntil) { e.respondWith(saved(q).then(c => c || fetch(q))); return; }
  e.respondWith(fetch(q).then(async r => { if (good(r)) { e.waitUntil(keep(q, r.clone())); return r; } return r.status >= 400 && await saved(q) || r; }).catch(async x => { const c = await saved(q); if (c) return c; throw x; }));
});
