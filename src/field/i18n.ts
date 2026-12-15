import en from "@/messages/field.en.json";
import so from "@/messages/field.so.json";

/** Field app texts (agent's choice of Somali or English). Same tiny format as the public page. */
export type FieldMessages = typeof en;
const ALL: Record<string, FieldMessages> = { en, so: so as FieldMessages };

export function fieldMessages(language: string): FieldMessages {
  return ALL[language] ?? so;
}

export type T = (path: string, params?: Record<string, string | number>) => string;

export function translator(language: string): T {
  const m = fieldMessages(language);
  return (path, params = {}) => {
    let node: unknown = m;
    for (const part of path.split(".")) node = (node as Record<string, unknown> | undefined)?.[part];
    if (typeof node !== "string") {
      node = path.split(".").reduce<unknown>((n, p) => (n as Record<string, unknown> | undefined)?.[p], en);
    }
    const template = typeof node === "string" ? node : path;
    return template
      .replace(/\{(\w+), plural, one \{([^}]*)\} other \{([^}]*)\}\}/g, (_, n: string, one: string, other: string) => (Number(params[n]) === 1 ? one : other).replace(/#/g, String(params[n])))
      .replace(/\{(\w+)\}/g, (_, n: string) => (params[n] !== undefined ? String(params[n]) : `{${n}}`));
  };
}
