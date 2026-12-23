/* SHADOW SURVIVAL — Service Worker (Phase 15 PWA)
 * Classic SW script, zero external dependencies, relative-scope safe
 * for GitHub Pages subpath hosting (base: './').
 */

const CACHE_VERSION = 'shadow-survival-v15-1';
const SHELL_CACHE = `${CACHE_VERSION}-shell`;
const ASSET_CACHE = `${CACHE_VERSION}-assets`;

const CORE_SHELL_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/ui/favicon.svg',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
  './assets/icons/apple-touch-icon.png'
];

const STATIC_EXT_RE = /\.(?:svg|png|jpe?g|webp|gif|ico|wav|mp3|ogg|webmanifest|json)$/i;

function isCacheableResponse(response) {
  return Boolean(response && response.status === 200 && response.type === 'basic');
}

function getScopeRelativePath(requestUrl) {
  const scopePath = new URL(self.registration.scope).pathname;
  const normalizedScope = scopePath.endsWith('/') ? scopePath : `${scopePath}/`;
  if (requestUrl.pathname.startsWith(normalizedScope)) {
    return requestUrl.pathname.slice(normalizedScope.length);
  }
  return requestUrl.pathname;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(async (cache) => {
      const requests = CORE_SHELL_URLS.map((url) => new Request(url, { cache: 'reload' }));
      await cache.addAll(requests);
      // Fresh install activates right away; updates wait for SKIP_WAITING so players
      // aren't disrupted mid-run while still allowing one-tap upgrades.
      if (!self.registration.active) {
        await self.skipWaiting();
      }
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(async (names) => {
      await Promise.all(
        names
          .filter((name) => !name.startsWith(CACHE_VERSION))
          .map((name) => caches.delete(name))
      );
      await self.clients.claim();
    })
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (data.type === 'GET_VERSION') {
    const port = event.ports && event.ports[0];
    if (port && typeof port.postMessage === 'function') {
      port.postMessage({ type: 'VERSION', version: CACHE_VERSION });
    }
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Never cache or intercept cross-origin requests.
  if (url.origin !== self.location.origin) return;

  const accept = request.headers.get('accept') || '';
  const isNavigation = request.mode === 'navigate' || accept.includes('text/html');

  // Navigation / HTML: network-first with cached shell fallback for offline play.
  if (isNavigation) {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  const relPath = getScopeRelativePath(url);

  // Hashed Vite bundles: cache-first (filenames change on every build).
  if (relPath.startsWith('bundle/')) {
    event.respondWith(cacheFirst(request, ASSET_CACHE));
    return;
  }

  // Local static assets & manifest: stale-while-revalidate for fast startup + fresh updates.
  if (relPath.startsWith('assets/') || relPath === 'manifest.webmanifest' || STATIC_EXT_RE.test(relPath)) {
    event.respondWith(staleWhileRevalidate(request, ASSET_CACHE));
    return;
  }

  // Remaining same-origin GETs: network-first with cache fallback.
  event.respondWith(networkFirstAsset(request, ASSET_CACHE));
});

async function networkFirstNavigation(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(request);
    if (isCacheableResponse(response)) {
      cache.put('./index.html', response.clone());
    }
    return response;
  } catch {
    const cachedExact = await cache.match(request);
    if (cachedExact) return cachedExact;
    const cachedIndex = await cache.match('./index.html');
    if (cachedIndex) return cachedIndex;
    const cachedRoot = await cache.match('./');
    if (cachedRoot) return cachedRoot;
    return Response.error();
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (isCacheableResponse(response)) {
    cache.put(request, response.clone());
  }
  return response;
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);

  const networkPromise = fetch(request)
    .then((response) => {
      if (isCacheableResponse(response)) {
        cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => null);

  if (cached) {
    return cached;
  }

  const fresh = await networkPromise;
  return fresh || Response.error();
}

async function networkFirstAsset(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (isCacheableResponse(response)) {
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    return Response.error();
  }
}
