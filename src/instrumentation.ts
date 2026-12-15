/**
 * Error tracking on the server (spec Phase 6 §9.3): Sentry, or a
 * self-hosted GlitchTip with the same SDK. Off unless SENTRY_DSN is set.
 * Release = the app version; personal data is scrubbed before sending.
 */
export async function register() {
  if (!process.env.SENTRY_DSN || process.env.NEXT_RUNTIME !== "nodejs") return;
  const Sentry = await import("@sentry/nextjs");
  const { scrubEvent } = await import("./server/sentry-scrub");
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.APP_ENV || "development",
    release: process.env.APP_VERSION || "1.0.0",
    tracesSampleRate: 0,
    beforeSend: (event) => scrubEvent(event),
  });
}

export async function onRequestError(...args: Parameters<typeof import("@sentry/nextjs").captureRequestError>) {
  if (!process.env.SENTRY_DSN) return;
  const Sentry = await import("@sentry/nextjs");
  Sentry.captureRequestError(...args);
}
