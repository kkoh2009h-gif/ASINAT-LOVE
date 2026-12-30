/* ASINAT WORLD Service Worker (Privacy-First & Firebase-Safe)
 * - Caches ONLY public static UI shell files so basic pages open offline.
 * - NEVER caches Firebase Auth, Firestore messages, private room state, or config files.
 * - Uses relative paths for full compatibility with GitHub Pages subpaths (/ASINAT-LOVE/).
 */

const CACHE_NAME = 'asinat-world-shell-v11';

const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './fantasy.css',
  './cinema.css',
  './new-year.css',
  './morning.css',
  './app.js',
  './fantasy.js',
  './together.js',
  './pwa.js',
  './bubbles.js',
  './cinema.js',
  './new-year.js',
  './morning.js',
  './manifest.webmanifest',
  './public/icons/icon.svg',
  './public/icons/icon-192.png',
  './public/icons/icon-512.png',
  './public/icons/icon-maskable-512.png',
  './public/icons/apple-touch-icon.png',
];

const NEVER_CACHE_HOSTS = [
  'firestore.googleapis.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'firebase.googleapis.com',
  'firebaseinstallations.googleapis.com',
  'firebasestorage.googleapis.com',
  'firebaseapp.com',
  'googleapis.com',
  'accounts.google.com',
  'oauth2.googleapis.com',
];

const NEVER_CACHE_PATH_PARTS = [
  'firebase-applet-config.json',
  'firebase-chat-core.js',
  'chat.js',
  'mustafa-push.js',
  'new-year-secret.js',
  'morning-secret.js',
  '/__/auth',
  '/__/',
  '/api/',
  '/public/audio/',
  '.m4a',
  '.mp3',
  'asinat-song.m4a',
];

function shouldBypassCache(request) {
  if (request.method !== 'GET') return true;
  if (request.headers.has('range')) return true;

  let url;
  try {
    url = new URL(request.url);
  } catch (_e) {
    return true;
  }

  // Only handle http(s)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return true;

  // Never cache Firebase Auth / Firestore / Google Sign-In traffic or CDN Firebase SDK
  const host = url.hostname.toLowerCase();
  if (NEVER_CACHE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) {
    return true;
  }
  if (host === 'www.gstatic.com' && url.pathname.includes('/firebasejs/')) {
    return true;
  }
  if (host === 'www.gstatic.com' && url.pathname.includes('/recaptcha')) {
    return true;
  }

  // Never cache private chat scripts, live config, or large streamed audio files
  const lowerPath = url.pathname.toLowerCase();
  if (NEVER_CACHE_PATH_PARTS.some((p) => lowerPath.includes(p))) {
    return true;
  }

  // Do not cache cross-origin responses except Google Fonts CSS/files
  if (url.origin !== self.location.origin) {
    const isGoogleFont = host === 'fonts.googleapis.com' || host === 'fonts.gstatic.com';
    return !isGoogleFont;
  }

  return false;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(
        APP_SHELL_ASSETS.map((asset) => cache.add(new Request(asset, { cache: 'reload' })))
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys
        .filter((key) => key !== CACHE_NAME)
        .map((oldKey) => caches.delete(oldKey))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (shouldBypassCache(request)) return;

  // Navigation requests: Network-First (never serve stale HTML when online)
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy)).catch(() => {});
          }
          return response;
        })
        .catch(() => caches.match('./index.html').then((cached) => cached || caches.match('./')))
    );
    return;
  }

  // Public static shell & fonts: Stale-While-Revalidate
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.ok && (response.type === 'basic' || response.type === 'cors')) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});

function sanitizeNotificationUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return './#together';
  const trimmed = rawUrl.trim();
  if (/^\.\/(#?[a-zA-Z0-9_\-/]*)$/.test(trimmed)) return trimmed;
  return './#together';
}

self.addEventListener('push', (event) => {
  let payload = null;
  if (event.data) {
    try {
      payload = event.data.json();
    } catch (_e) {
      payload = { title: 'عالم أسينات ❤️', body: event.data.text() };
    }
  }
  if (!payload || !payload.body) return;

  const title = typeof payload.title === 'string' && payload.title.trim()
    ? payload.title.trim()
    : 'عالم أسينات ❤️';
  const tag = typeof payload.tag === 'string' && payload.tag.trim()
    ? payload.tag.trim()
    : 'asinat-daily-push';
  const targetUrl = sanitizeNotificationUrl(payload.url);

  event.waitUntil(
    self.registration.showNotification(title, {
      body: String(payload.body),
      icon: './public/icons/icon-192.png',
      badge: './public/icons/icon-192.png',
      tag,
      renotify: false,
      dir: 'rtl',
      lang: 'ar',
      data: { url: targetUrl },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = sanitizeNotificationUrl(event.notification?.data?.url);
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client && client.url.startsWith(self.location.origin)) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
