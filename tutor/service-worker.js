const CACHE_NAME = 'oau-community-hub-v5';
const OFFLINE_CACHE = 'oau-offline-reader-v1';

const urlsToCache = [
  '/',
  '/loader',

  // Tutor pages
  '/tutor/splash.html',
  '/tutor/Oau.html',
  '/tutor/article.html',
  '/tutor/assignments.html',
  '/tutor/category.html',
  '/tutor/chatbot.html',
  '/tutor/chatin.html',
  '/tutor/contributor-hub.html',
  '/tutor/course.html',
  '/tutor/dashboard.html',
  '/tutor/discussion.html',
  '/tutor/grpchat.html',
  '/tutor/landing-dash.html',
  '/tutor/mock-exams.html',
  '/tutor/mock.html',
  '/tutor/offline.html',
  '/tutor/pending.html',
  '/tutor/read-articles.html',
  '/tutor/report.html',
  '/tutor/resource.html',
  '/tutor/splash.html',
  '/tutor/student-profile.html',
  '/tutor/studentDash.html',
  '/tutor/students.html',
  '/tutor/tasks.html',
  '/tutor/theory.html',

  // NextWeb pages
  '/NextWeb/book.html',
  '/NextWeb/comp.html',
  '/NextWeb/course.html',
  '/NextWeb/course-item.html',
  '/NextWeb/course-pq.html',
  '/NextWeb/my-lib.html',
  '/NextWeb/notes.html',
  '/NextWeb/offline.html',
  '/NextWeb/passages.json',
  '/NextWeb/reader.html',
  '/NextWeb/reer.html',
  '/NextWeb/restaurant.html',
  '/NextWeb/tp.html',
  '/NextWeb/unimart.html',
  '/NextWeb/user-lib.html',

  // CSS & JS
  '/tutor/style.css',
  '/tutor/resource.css',
  '/tutor/main.js',
  '/tutor/pwa-register.js',

  // Manifest
  '/manifest.json',

  // External resources
  'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Lora:wght@400;500;600;700&display=swap',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css',
  'https://unpkg.com/@phosphor-icons/web'
];

const offlineCriticalResources = [
  '/NextWeb/reader.html',
  '/NextWeb/passages.json',
  '/NextWeb/offline.html',
  'https://cdn.tailwindcss.com',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css'
];

// Ask the server whether the file changed, then save the latest copy.
async function putFresh(cacheName, key, response) {
  const cache = await caches.open(cacheName);
  // Rebuild redirected responses so they can safely be served to page loads.
  const copy = response.redirected
    ? new Response(await response.blob(), { status: response.status, headers: response.headers })
    : response;
  await cache.put(key, copy);
}

// One missing file no longer stops the others from being cached.
function precache(cacheName, urls) {
  return Promise.allSettled(
    urls.map(async url => {
      const response = await fetch(url, { cache: 'reload' });
      if (!response.ok) throw new Error(url + ' ' + response.status);
      await putFresh(cacheName, url, response);
    })
  );
}

// Re-check every cached same-origin file: replace updated ones, drop deleted ones.
async function refreshCaches() {
  for (const cacheName of [CACHE_NAME, OFFLINE_CACHE]) {
    const cache = await caches.open(cacheName);
    for (const request of await cache.keys()) {
      if (new URL(request.url).origin !== self.location.origin) continue;
      try {
        const response = await fetch(request.url, { cache: 'no-cache' });
        if (response.status === 200) {
          await putFresh(cacheName, request, response);
        } else if (response.status === 404 || response.status === 410) {
          await cache.delete(request);
        }
      } catch (error) {
        // Offline: keep the saved copy.
      }
    }
  }
}

self.addEventListener('install', event => {
  event.waitUntil(
    Promise.all([
      precache(CACHE_NAME, urlsToCache),
      precache(OFFLINE_CACHE, offlineCriticalResources)
    ])
  );

  // Keep the new worker in the waiting state until the user accepts the update.
  // The updated pwa-register.js sends SKIP_WAITING when the user taps Update.
});

self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();

      // Remove only previous versions of this app's main cache.
      // Do not delete unrelated caches belonging to other apps on the same origin.
      await Promise.all(
        cacheNames.map(cacheName => {
          if (
            cacheName.startsWith('oau-community-hub-v') &&
            cacheName !== CACHE_NAME
          ) {
            return caches.delete(cacheName);
          }
        })
      );

      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);

  if (!url.origin.includes(self.location.origin)) {
    return;
  }

  if (request.method !== 'GET') {
    return;
  }

  if (request.destination === 'document') {
    event.respondWith(handleDocumentRequest(request));
    return;
  }

  if (request.destination === 'empty' || request.method === 'GET') {
    event.respondWith(handleNetworkRequest(event));
    return;
  }

  event.respondWith(
    fetch(request).catch(error => {
      return caches.match(request);
    })
  );
});

async function handleDocumentRequest(request) {
  try {
    // Bypass the browser HTTP cache for HTML so users receive the latest page.
    const networkResponse = await fetch(request, { cache: 'no-store' });

    if (networkResponse && networkResponse.status === 200) {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, networkResponse.clone());
      return networkResponse;
    }

    return networkResponse;
  } catch (error) {
    const cachedResponse = await caches.match(request);
    if (cachedResponse) {
      return cachedResponse;
    }

    const offlineResponse = await caches.match(
      '/NextWeb/offline.html',
      { cacheName: OFFLINE_CACHE }
    );
    if (offlineResponse) {
      return offlineResponse;
    }

    const readerResponse = await caches.match(
      '/NextWeb/reader.html',
      { cacheName: OFFLINE_CACHE }
    );
    if (readerResponse) {
      return readerResponse;
    }

    return caches.match('/tutor/splash.html', { cacheName: CACHE_NAME });
  }
}

async function handleNetworkRequest(event) {
  const { request } = event;
  const cacheKey = request.url;

  // Keeps running after a timeout, so a slow reply still updates the cache.
  const network = fetch(request, { cache: 'no-cache' }).then(async response => {
    if (response.status === 200) {
      const cacheName = shouldCacheInOffline(cacheKey) ? OFFLINE_CACHE : CACHE_NAME;
      await putFresh(cacheName, cacheKey, response.clone()).catch(() => {});
    }
    return response;
  });
  event.waitUntil(network.catch(() => {}));

  try {
    return await Promise.race([
      network,
      new Promise((resolve, reject) =>
        setTimeout(() => reject(new Error('Network timeout')), 5000)
      )
    ]);
  } catch (error) {
    const cachedResponse = await caches.match(cacheKey);
    if (cachedResponse) {
      return cachedResponse;
    }

    // Nothing saved yet: give a slow connection the chance to finish.
    try {
      return await network;
    } catch (networkError) {
      // Fall through to the offline responses below.
    }

    const offlineResponse = await caches.match(cacheKey, {
      cacheName: OFFLINE_CACHE
    });
    if (offlineResponse) {
      return offlineResponse;
    }

    if (request.url.includes('.json')) {
      return new Response(JSON.stringify({ offline: true }), {
        status: 200,
        statusText: 'OK',
        headers: { 'Content-Type': 'application/json' }
      });
    }

    return new Response('Resource unavailable offline', {
      status: 503,
      statusText: 'Service Unavailable'
    });
  }
}

function shouldCacheInOffline(url) {
  const offlinePatterns = [
    'reader.html',
    'passages.json',
    'offline.html',
    'font-awesome',
    'tailwindcss',
    'fonts.googleapis.com'
  ];

  return offlinePatterns.some(pattern => url.includes(pattern));
}

self.addEventListener('push', event => {
  let data = {
    title: 'OAU Community Hub',
    body: 'You have a new notification.',
    icon: '/logo.png',
    badge: '/logo.png',
    url: '/tutor/Oau.html'
  };

  if (event.data) {
    try {
      data = { ...data, ...event.data.json() };
    } catch (error) {
      console.log('Push data parse error:', error);
    }
  }

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: data.icon,
      badge: data.badge,
      data: {
        url: data.url
      },
      vibrate: [200, 100, 200],
      requireInteraction: false,
      renotify: true,
      tag: 'oau-notification'
    })
  );
});

self.addEventListener('notificationclick', event => {
  event.notification.close();

  const url = event.notification.data?.url || '/tutor/Oau.html';

  event.waitUntil(
    clients.matchAll({
      type: 'window',
      includeUncontrolled: true
    }).then(windowClients => {
      for (const client of windowClients) {
        if (client.url === url && 'focus' in client) {
          return client.focus();
        }
      }

      if (clients.openWindow) {
        return clients.openWindow(url);
      }
    })
  );
});

self.addEventListener('message', event => {
  if (!event.data) {
    return;
  }

  const { type } = event.data;

  if (type === 'SKIP_WAITING') {
    self.skipWaiting();
  }

  if (type === 'CLEAR_CACHE') {
    caches.keys().then(cacheNames => {
      cacheNames.forEach(cacheName => caches.delete(cacheName));
    });
  }

  if (type === 'REFRESH_CACHE') {
    event.waitUntil(refreshCaches());
  }

  if (type === 'PRECACHE_OFFLINE') {
    precacheOfflineResources();
  }
});

async function precacheOfflineResources() {
  try {
    const cache = await caches.open(OFFLINE_CACHE);
    for (const url of offlineCriticalResources) {
      try {
        const response = await fetch(url);
        if (response.ok) {
          await cache.put(url, response);
        }
      } catch (error) {
        console.log('Precache failed:', url);
      }
    }
  } catch (error) {
    console.log('Precaching error:', error);
  }
}

self.addEventListener('sync', event => {
  if (event.tag === 'sync-offline-data') {
    event.waitUntil(syncOfflineData());
  }
});

async function syncOfflineData() {
  try {
    const response = await fetch('/NextWeb/passages.json');
    if (response.ok) {
      const cache = await caches.open(OFFLINE_CACHE);
      await cache.put('/NextWeb/passages.json', response);
    }
  } catch (error) {
    console.log('Sync error:', error);
  }
}
