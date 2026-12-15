/// <reference lib="webworker" />
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { CacheFirst, ExpirationPlugin, NetworkFirst, Serwist } from "serwist";
import { runSync } from "../field/sync";

/**
 * Field app service worker (spec §2, §5): the app opens with no internet,
 * and waiting interviews are sent by Background Sync even when it's closed.
 * Scope: /collect (the app page itself and everything below it). API calls are never cached.
 */
declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}
declare const self: ServiceWorkerGlobalScope;

const pages = new NetworkFirst({ cacheName: "field-pages", networkTimeoutSeconds: 4 });

const serwist: Serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  // Updates wait until the app says no interview is open (spec §5).
  skipWaiting: false,
  clientsClaim: true,
  navigationPreload: false,
  runtimeCaching: [
    {
      // Built JS/CSS/fonts have hashed names: cache forever once loaded.
      matcher: ({ url }) => url.pathname.startsWith("/_next/static/"),
      handler: new CacheFirst({ cacheName: "field-static", plugins: [new ExpirationPlugin({ maxEntries: 500, maxAgeSeconds: 90 * 86_400 })] }),
    },
    {
      matcher: ({ url }) => url.pathname.startsWith("/icons/") || url.pathname.startsWith("/images/"),
      handler: new CacheFirst({ cacheName: "field-images", plugins: [new ExpirationPlugin({ maxEntries: 50 })] }),
    },
    {
      // Any /collect page: network first, then the cached app shell.
      matcher: ({ request, url }) => request.mode === "navigate" && url.pathname.startsWith("/collect"),
      handler: {
        handle: async (options): Promise<Response> => {
          try {
            const res = await pages.handle(options);
            if (res) return res;
          } catch {
            /* offline */
          }
          return (await caches.match("/collect", { ignoreSearch: true })) ?? (await serwist.matchPrecache("/collect")) ?? Response.error();
        },
      },
    },
  ],
});

serwist.addEventListeners();

// Background Sync: send waiting interviews even if the app was closed.
self.addEventListener("sync", (event) => {
  const e = event as ExtendableEvent & { tag: string };
  if (e.tag === "field-sync") e.waitUntil(runSync({ reason: "background" }).then(() => undefined));
});
