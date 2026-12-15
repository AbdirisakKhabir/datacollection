import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

/**
 * Rate limiting: Upstash Redis when UPSTASH_REDIS_REST_URL is set (production),
 * otherwise a simple in-memory sliding window (development, tests).
 */
export interface Limiter {
  limit(key: string): Promise<{ success: boolean; reset: number }>;
}

function memoryLimiter(max: number, windowMs: number): Limiter {
  const hits = new Map<string, number[]>();
  return {
    async limit(key) {
      const now = Date.now();
      const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
      const success = recent.length < max;
      if (success) recent.push(now);
      hits.set(key, recent);
      return { success, reset: (recent[0] ?? now) + windowMs };
    },
  };
}

/**
 * Load tests only (spec §9.5): RATE_LIMIT_MULTIPLIER raises every limit so one
 * k6 machine can act as many respondents. Ignored in production.
 */
export function multiplier() {
  const m = Number(process.env.RATE_LIMIT_MULTIPLIER || 1);
  const production = process.env.APP_ENV === "production";
  return production || !Number.isFinite(m) || m < 1 ? 1 : Math.min(m, 1000);
}

function createLimiter(prefix: string, base: number, window: `${number} m`): Limiter {
  const max = base * multiplier();
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    return new Ratelimit({
      redis: new Redis({ url, token }),
      limiter: Ratelimit.slidingWindow(max, window),
      prefix: `dct:${prefix}`,
    });
  }
  return memoryLimiter(max, parseInt(window, 10) * 60_000);
}

const globalForLimits = globalThis as unknown as {
  limiters?: Limiters;
};

function createLimiters() {
  return {
    /** 5 login attempts per minute per IP + email. */
    login: createLimiter("login", 5, "1 m"),
    /** 3 password resets per minute per admin. */
    passwordReset: createLimiter("pwreset", 3, "1 m"),
    /** Public survey API: 60 requests per minute per IP hash. */
    publicApi: createLimiter("public", 60, "1 m"),
    /** Public survey starts: 10 per hour per IP hash per survey. */
    publicStart: createLimiter("pubstart", 10, "60 m"),
    /** Field app API: 60 requests per minute per device. */
    fieldApi: createLimiter("field", 60, "1 m"),
  };
}
type Limiters = ReturnType<typeof createLimiters>;

export const limiters = (globalForLimits.limiters ??= createLimiters());

/** Test helper. */
export function resetLimiters() {
  globalForLimits.limiters = undefined;
  Object.assign(limiters, createLimiters());
}
