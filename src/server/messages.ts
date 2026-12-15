import en from "@/messages/en.json";

type Params = Record<string, string | number>;

function lookup(path: string): string | undefined {
  let node: unknown = en;
  for (const part of path.split(".")) {
    if (node && typeof node === "object" && part in node) {
      node = (node as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return typeof node === "string" ? node : undefined;
}

/**
 * Server-side English text for API responses and activity log descriptions,
 * read from src/messages/en.json so no text is hard-coded in services.
 * Supports {param} placeholders and the {count, plural, one {...} other {...}}
 * form used by next-intl.
 */
export function msg(path: string, params: Params = {}): string {
  const template = lookup(path) ?? path;
  return template
    .replace(
      /\{(\w+), plural, one \{([^}]*)\} other \{([^}]*)\}\}/g,
      (_, name: string, one: string, other: string) =>
        (Number(params[name]) === 1 ? one : other).replace(
          /#/g,
          String(params[name]),
        ),
    )
    .replace(/\{(\w+)\}/g, (_, name: string) =>
      params[name] !== undefined ? String(params[name]) : `{${name}}`,
    );
}

/** Whether en.json has a text at `path`. */
export function hasMsg(path: string) {
  return lookup(path) !== undefined;
}

/** Translates a zod message key (see lib/validation/common.ts). */
export function validationMsg(key: string): string {
  return lookup(`validation.${key}`) ?? key;
}
