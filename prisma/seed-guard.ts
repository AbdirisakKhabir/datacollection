/**
 * Demo data never goes into production (spec Phase 6 §9.1): the seed
 * refuses SEED_DEMO / SEED_LOAD_TEST when NODE_ENV or APP_ENV is production.
 */
export function isProduction(env: Record<string, string | undefined> = process.env) {
  return env.NODE_ENV === "production" || env.APP_ENV === "production";
}

export function demoAllowed(env: Record<string, string | undefined> = process.env) {
  return env.SEED_DEMO === "true" && !isProduction(env);
}

export function loadTestAllowed(env: Record<string, string | undefined> = process.env) {
  return env.SEED_LOAD_TEST === "true" && !isProduction(env);
}
