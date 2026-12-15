/**
 * Error tracking in the browser: only when NEXT_PUBLIC_SENTRY_DSN is set
 * at build time (same project as SENTRY_DSN). Personal data is scrubbed.
 */
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn) {
  void Promise.all([import("@sentry/nextjs"), import("./server/sentry-scrub")]).then(([Sentry, { scrubEvent }]) => {
    Sentry.init({
      dsn,
      environment: process.env.NEXT_PUBLIC_APP_ENV || "development",
      release: process.env.NEXT_PUBLIC_APP_VERSION || "1.0.0",
      tracesSampleRate: 0,
      beforeSend: (event) => scrubEvent(event),
    });
  });
}
