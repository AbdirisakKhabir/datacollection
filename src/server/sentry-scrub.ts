/**
 * Removes personal data before an error is sent to Sentry / GlitchTip
 * (spec §9.3): cookies, headers, request bodies, query strings, and any
 * phone-number-like text. Only the user id is kept.
 */
type SentryEvent = {
  request?: { cookies?: unknown; headers?: unknown; data?: unknown; query_string?: unknown; url?: string };
  user?: { id?: string | number } & Record<string, unknown>;
  message?: string;
  exception?: { values?: { value?: string }[] };
  breadcrumbs?: unknown[];
};

const PHONE = /\+?252\s?\d[\d\s]{6,}/g;

export function scrubEvent<T>(event: T): T {
  const e = event as SentryEvent;
  if (e.request) {
    delete e.request.cookies;
    delete e.request.headers;
    delete e.request.data;
    delete e.request.query_string;
    if (e.request.url) e.request.url = e.request.url.split("?")[0];
  }
  if (e.user) e.user = e.user.id ? { id: e.user.id } : {};
  if (e.message) e.message = e.message.replace(PHONE, "[phone]");
  for (const v of e.exception?.values ?? []) if (v.value) v.value = v.value.replace(PHONE, "[phone]");
  delete e.breadcrumbs;
  return event;
}
