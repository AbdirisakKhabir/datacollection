import en from "@/messages/public.en.json";

/**
 * Respondent-facing texts for the public survey page and API, kept apart
 * from the dashboard messages (spec §3.4). Falls back to English.
 */
export type PublicMessages = typeof en;

/** Texts an admin can change in Settings › Public survey page. */
export type PublicOverrides = Partial<Pick<PublicMessages, "privacy" | "invalidLink" | "paused" | "ended" | "quotaFull" | "limitReached" | "alreadyCompleted">>;

/** Respondent texts: always English (surveys have one language, the one their questions are written in). */
export function publicMessages(overrides?: PublicOverrides): PublicMessages {
  const base = en;
  if (!overrides) return base;
  const set = Object.fromEntries(Object.entries(overrides).filter(([, v]) => typeof v === "string" && v.trim()));
  return { ...base, ...set };
}

/** Tiny formatter: {name} and {count, plural, one {...} other {...}}. */
export function pt(messages: PublicMessages, path: string, params: Record<string, string | number> = {}): string {
  let node: unknown = messages;
  for (const part of path.split(".")) node = (node as Record<string, unknown> | undefined)?.[part];
  const template = typeof node === "string" ? node : path;
  return template
    .replace(/\{(\w+), plural, one \{([^}]*)\} other \{([^}]*)\}\}/g, (_, n: string, one: string, other: string) =>
      (Number(params[n]) === 1 ? one : other).replace(/#/g, String(params[n])),
    )
    .replace(/\{(\w+)\}/g, (_, n: string) => (params[n] !== undefined ? String(params[n]) : `{${n}}`));
}
