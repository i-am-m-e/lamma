import { cacheNames, clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute, type PrecacheEntry } from 'workbox-precaching';
import { RangeRequestsPlugin } from 'workbox-range-requests';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (PrecacheEntry | string)[] };

// A new version takes over as soon as it has downloaded; she sees it the next time she opens Lamma.
self.skipWaiting();
clientsClaim();

// iPhones play audio by asking for byte ranges and need a 206 Partial Content reply. The precache
// below answers with whole files, so audio goes through this route first, reading the same cache.
registerRoute(
  ({ url }) => url.pathname.endsWith('.mp3'),
  new CacheFirst({
    cacheName: cacheNames.precache,
    matchOptions: { ignoreSearch: true },
    plugins: [new RangeRequestsPlugin()],
  }),
);

// Everything the build lists (page, code, fonts, icons, every clip) is stored on first visit.
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')));
