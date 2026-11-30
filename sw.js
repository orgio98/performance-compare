/* 연주 비교 노트 — offline support.
   The page is fetched network-first (so new versions arrive as soon as they are deployed) and
   falls back to the saved copy when offline or when the network is too slow. Icons are cache-first.
   Only this site's own files are handled: YouTube, Google and GitHub requests pass straight through. */
const CACHE = 'perf-compare-shell-v1';
const SHELL = ['./', './index.html', './apple-touch-icon.png?v=1', './favicon-32.png?v=1', './favicon-64.png?v=1'];
const PAGE_TIMEOUT = 4000; // ms; after this a slow network gets the saved page (the fresh one still updates the cache)

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('perf-compare-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function savePage(res){
  if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./index.html', copy)); }
  return res;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.searchParams.has('check')) return; // the app's "is there a new version?" check must reach the network

  const isPage = req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
  if (isPage) {
    const network = fetch(req).then(savePage);
    const saved = () => caches.match('./index.html').then(r => r || caches.match('./'));
    e.respondWith(new Promise(resolve => {
      let done = false;
      const finish = r => { if (!done && r) { done = true; resolve(r); } };
      const timer = setTimeout(() => saved().then(finish), PAGE_TIMEOUT);
      network.then(r => { clearTimeout(timer); finish(r); })
        .catch(() => { clearTimeout(timer); saved().then(r => finish(r || Response.error())); });
    }));
    e.waitUntil(network.catch(() => {}));
    return;
  }

  e.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }))
  );
});
