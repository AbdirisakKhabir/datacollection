/**
 * Respondent languages (LS-01). Defined here, not as a database enum, so
 * regional dialects can be added later with one line.
 * Plain data: safe to import from client components.
 */
export const LANGUAGES = [
  { code: "so", label: "Somali", smsUnicode: false },
  { code: "en", label: "English", smsUnicode: false },
  // later: regional dialects
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]["code"];

export const LANGUAGE_CODES = LANGUAGES.map((l) => l.code) as string[];

export function isLanguage(code: string): code is LanguageCode {
  return LANGUAGE_CODES.includes(code);
}

export function languageLabel(code: string) {
  return LANGUAGES.find((l) => l.code === code)?.label ?? code;
}
