// Minimal service worker: lets the phone install the app (Add to Home screen) and use "Share to".
// It does not cache anything, so you always get the latest version.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
