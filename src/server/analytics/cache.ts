import { LRUCache } from "lru-cache";

/**
 * Short in-memory cache of analytics results (spec §10). Keys include the
 * survey, the filters and the user's region scope. LIVE surveys: 60 s;
 * closed/archived: 1 hour, cleared when a response's counting changes.
 */
const globalCache = globalThis as unknown as { analyticsCache?: LRUCache<string, { value: unknown }> };
const cache = (globalCache.analyticsCache ??= new LRUCache<string, { value: unknown }>({ max: 500 }));

export const TTL_LIVE = 60_000;
export const TTL_CLOSED = 3_600_000;

/** Loads in progress, so identical requests at the same moment share one query. */
const inFlight = new Map<string, Promise<unknown>>();

export async function cached<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
  const pending = inFlight.get(key);
  if (pending) return pending as Promise<T>;
  if (process.env.ANALYTICS_CACHE !== "off") {
    const hit = cache.get(key);
    if (hit) return hit.value as T;
  }
  const promise = load()
    .then((value) => {
      if (process.env.ANALYTICS_CACHE !== "off") cache.set(key, { value }, { ttl });
      return value;
    })
    .finally(() => inFlight.delete(key));
  inFlight.set(key, promise);
  return promise;
}

/** Drops every cached result of a survey (or everything). */
export function invalidateSurvey(surveyId?: string) {
  if (!surveyId) return cache.clear();
  for (const key of cache.keys()) if (key.includes(`|${surveyId}|`)) cache.delete(key);
}

export function ttlFor(status: string) {
  return status === "LIVE" || status === "PAUSED" || status === "SCHEDULED" ? TTL_LIVE : TTL_CLOSED;
}
