/* eslint-disable no-restricted-globals */
// Image Solutions – حلول الصور
// Smart Service Worker for App Shell & Local Tools Offline Support (Image, PDF, Files, Text, Excel Studio)

const CACHE_VERSION = 'v4';
const CACHE_SHELL = `image-solutions-shell-${CACHE_VERSION}`;
const CACHE_RUNTIME = `image-solutions-runtime-${CACHE_VERSION}`;
const CACHE_FONTS = `image-solutions-fonts-${CACHE_VERSION}`;
const CACHE_ENGINES = `image-solutions-engines-${CACHE_VERSION}`;

const ACTIVE_CACHES = new Set([CACHE_SHELL, CACHE_RUNTIME, CACHE_FONTS, CACHE_ENGINES]);

const APP_SHELL_URLS = [
  './',
  './index.html',
  './manifest.json',
  './favicon.svg',
  './pwa-192x192.png',
  './pwa-512x512.png',
  './pwa-maskable-512x512.png',
  './apple-touch-icon.png',
];

const IMMUTABLE_ASSET_RE =
  /\/assets\/.+-[A-Za-z0-9_-]{6,}\.(js|mjs|css|woff2?|ttf|svg|png|jpe?g|webp|gif|wasm)$/i;
const STATIC_ASSET_RE =
  /\.(js|mjs|css|woff2?|ttf|eot|svg|png|jpe?g|webp|gif|ico|wasm|json|webmanifest)$/i;

function extractHtmlAssets(html) {
  const urls = new Set();
  const attrRe = /(?:src|href)=["'](\/(?:tools\/)?assets\/[^"'?#]+(?:\.(?:js|mjs|css|woff2?|wasm)))["']/gi;
  let match;
  while ((match = attrRe.exec(html)) !== null) {
    urls.add(match[1]);
  }
  return Array.from(urls);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_SHELL)
      .then(async (shellCache) => {
        const runtimeCache = await caches.open(CACHE_RUNTIME);
        const assetUrls = new Set();

        await Promise.allSettled(
          APP_SHELL_URLS.map(async (url) => {
            const response = await fetch(new Request(url, { cache: 'reload' }));
            if (response.ok) {
              if (url === './' || url === './index.html' || url === '/' || url === '/index.html') {
                const cloneForParse = response.clone();
                try {
                  const html = await cloneForParse.text();
                  for (const asset of extractHtmlAssets(html)) {
                    assetUrls.add(asset);
                  }
                } catch {
                  // Ignore parse errors
                }
              }
              await shellCache.put(url, response);
            }
          })
        );

        // Precache core JS/CSS entry bundles discovered from index.html so the app boots 100% offline immediately
        if (assetUrls.size > 0) {
          await Promise.allSettled(
            Array.from(assetUrls).map(async (url) => {
              const response = await fetch(new Request(url, { cache: 'force-cache' }));
              if (response.ok) {
                await runtimeCache.put(url, response);
              }
            })
          );
        }
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (!ACTIVE_CACHES.has(key)) {
              return caches.delete(key);
            }
            return undefined;
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (!event.data) return;
  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (event.data.type === 'PRECACHE_URLS' && Array.isArray(event.data.urls)) {
    const urls = event.data.urls.filter((u) => typeof u === 'string' && u.startsWith('/'));
    if (urls.length > 0) {
      event.waitUntil(
        caches.open(CACHE_RUNTIME).then((cache) =>
          Promise.allSettled(
            urls.map(async (url) => {
              const existing = await cache.match(url);
              if (existing) return;
              const resp = await fetch(url);
              if (resp.ok) await cache.put(url, resp);
            })
          )
        )
      );
    }
  }
});

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response && (response.ok || response.type === 'opaque')) {
      cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  } catch {
    return new Response('Offline — resource not cached yet.', {
      status: 503,
      statusText: 'Service Unavailable',
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);

  const networkPromise = fetch(request)
    .then((response) => {
      if (response && (response.ok || response.type === 'opaque')) {
        cache.put(request, response.clone()).catch(() => {});
      }
      return response;
    })
    .catch(() => null);

  if (cached) {
    return cached;
  }

  const networkResponse = await networkPromise;
  if (networkResponse) {
    return networkResponse;
  }

  return new Response('Offline — resource unavailable.', {
    status: 503,
    statusText: 'Service Unavailable',
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

async function networkFirstNavigation(request) {
  const shellCache = await caches.open(CACHE_SHELL);
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      shellCache.put('./index.html', response.clone()).catch(() => {});
    }
    return response;
  } catch {
    const cachedRoute = await shellCache.match(request);
    if (cachedRoute) return cachedRoute;
    const cachedIndex = await shellCache.match('./index.html');
    if (cachedIndex) return cachedIndex;
    const cachedRoot = await shellCache.match('./');
    if (cachedRoot) return cachedRoot;

    return new Response(
      '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>Image Solutions</title><body style="font-family:system-ui,sans-serif;text-align:center;padding:48px;background:#0a0a0a;color:#fff"><h1>وضع عدم الاتصال</h1><p>يرجى إعادة فتح الصفحة الرئيسية عند عودة الاتصال لتحديث الأدوات.</p></body></html>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  const appPath = url.pathname.startsWith('/tools/') ? url.pathname.slice(6) : url.pathname;

  // Bypass Vite dev-server internals, HMR pings, and unbundled dev source modules
  if (
    appPath.startsWith('/@') ||
    appPath.startsWith('/__vite') ||
    url.pathname.includes('node_modules/.vite') ||
    (appPath.startsWith('/src/') && !appPath.startsWith('/src/assets/')) ||
    url.searchParams.has('t')
  ) {
    return;
  }

  // Never cache server API routes or dynamic hosted images
  if (appPath.startsWith('/api/') || appPath.startsWith('/i/')) {
    event.respondWith(
      fetch(request).catch(
        () =>
          new Response(
            JSON.stringify({
              error:
                'أنت غير متصل بالإنترنت حالياً — هذه الخدمة تتطلب اتصالاً بالخادم، بينما تبقى جميع الأدوات المحلية متاحة. / You are offline — this cloud endpoint requires internet access, while all local tools remain available.',
            }),
            {
              status: 503,
              headers: { 'Content-Type': 'application/json; charset=utf-8' },
            }
          )
      )
    );
    return;
  }

  // Google Fonts stylesheets & font files
  if (url.hostname === 'fonts.googleapis.com') {
    event.respondWith(staleWhileRevalidate(request, CACHE_FONTS));
    return;
  }
  if (url.hostname === 'fonts.gstatic.com') {
    event.respondWith(cacheFirst(request, CACHE_FONTS));
    return;
  }

  // Skip other cross-origin requests
  if (url.origin !== self.location.origin) {
    return;
  }

  // SPA navigation requests (home, sections, tools, Excel Studio, etc.)
  if (request.mode === 'navigate') {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  // Local OCR worker, WASM core & traineddata for offline OCR
  if (appPath.startsWith('/tesseract/')) {
    event.respondWith(cacheFirst(request, CACHE_ENGINES));
    return;
  }

  // Content-hashed production build bundles (JS chunks for Image, PDF, File, Text, Excel Studio)
  if (IMMUTABLE_ASSET_RE.test(url.pathname)) {
    event.respondWith(cacheFirst(request, CACHE_RUNTIME));
    return;
  }

  // Other same-origin static assets (manifest, icons, CSS, unbundled src/assets, chunks)
  if (STATIC_ASSET_RE.test(url.pathname) || appPath.startsWith('/src/assets/')) {
    event.respondWith(staleWhileRevalidate(request, CACHE_RUNTIME));
  }
});
