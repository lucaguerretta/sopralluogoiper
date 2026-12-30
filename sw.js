/* Service worker: rende l'app disponibile senza connessione.
   Strategia: risponde subito dalla cache e, se c'è rete, aggiorna la cache in background.
   Quando pubblichi una nuova versione, cambia il numero qui sotto.
   Una risposta di rete si salva in cache SOLO se è davvero un file dell'app: stesso sito, stato 200, nessun reindirizzamento e,
   per la pagina, il marcatore dell'app (<meta name="app-id" content="sopralluoghi-iperammortamento">). Così il portale di un Wi-Fi ospite,
   una pagina di login o un errore del server non sostituiscono mai l'app salvata. */
const CACHE = 'sopralluoghi-v2.11.1';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
const MARKER = 'sopralluoghi-iperammortamento';
const isPage = (f) => f === './' || f === './index.html';

async function valid(res, page) {
  if (!res || res.status !== 200 || res.redirected || res.type !== 'basic') return false;
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (page) return ct.includes('html') && (await res.clone().text()).includes(MARKER);
  return !ct.includes('html'); // icone e manifest non sono mai pagine HTML
}

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    await Promise.all(FILES.map(async (f) => {
      const res = await fetch(f, { cache: 'reload' });
      if (!(await valid(res, isPage(f)))) throw new Error('File non valido: ' + f); // l'installazione si ferma e resta la versione precedente
      await c.put(f, res);
    }));
  }).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const page = req.mode === 'navigate', key = page ? './index.html' : req;
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const cached = await cache.match(key, { ignoreSearch: true });
    const network = fetch(req).then(async (res) => { if (await valid(res, page)) cache.put(key, res.clone()); return res; }).catch(() => null);
    if (cached) { e.waitUntil(network); return cached; }
    return (await network) || cache.match('./index.html');
  }));
});
