// Safe placeholder service worker. Push delivery is handled by OneSignalSDKWorker.js.
// This file intentionally does not import or execute third-party scripts.
self.addEventListener("install", event => { event.waitUntil(self.skipWaiting()); });
self.addEventListener("activate", event => { event.waitUntil(self.clients.claim()); });
