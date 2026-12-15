import { ZxcvbnFactory } from "@zxcvbn-ts/core";
import * as common from "@zxcvbn-ts/language-common";
import * as en from "@zxcvbn-ts/language-en";

/**
 * Password strength (Phase 7 §3.2), the same on the server and in the
 * strength meter: NIST-style, so no composition rules and no expiry, but
 * weak, common and personal passwords are refused. Works fully offline.
 */

export type PasswordProblem = "tooShort" | "tooLong" | "tooCommon" | "weak" | "containsName" | "containsEmail" | "containsCompany";

export interface PasswordCheck {
  /** 0 (too guessable) … 4 (very hard to guess). */
  score: 0 | 1 | 2 | 3 | 4;
  ok: boolean;
  problems: PasswordProblem[];
}

export interface PasswordRules {
  minLength: number;
  maxLength?: number;
  minScore: number;
  /** The user's name and email: never allowed inside the password. */
  name?: string | null;
  email?: string | null;
}

export const MAX_PASSWORD_LENGTH = 128;
const COMPANY_WORDS = ["telesom"];

let factory: ZxcvbnFactory | null = null;
function zxcvbn() {
  return (factory ??= new ZxcvbnFactory({
    translations: en.translations,
    graphs: common.adjacencyGraphs,
    dictionary: { ...common.dictionary, ...en.dictionary },
  }));
}

const simplify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Name parts (3+ letters) and the email's local part. */
function personalWords(name?: string | null, email?: string | null) {
  const nameParts = (name ?? "").split(/\s+/).map(simplify).filter((p) => p.length >= 3);
  const local = simplify((email ?? "").split("@")[0] ?? "");
  return { nameParts, emailParts: local.length >= 3 ? [local] : [] };
}

export function checkPassword(password: string, rules: PasswordRules): PasswordCheck {
  const problems: PasswordProblem[] = [];
  const max = rules.maxLength ?? MAX_PASSWORD_LENGTH;
  if (password.length < rules.minLength) problems.push("tooShort");
  if (password.length > max) problems.push("tooLong");

  const flat = simplify(password);
  const { nameParts, emailParts } = personalWords(rules.name, rules.email);
  if (nameParts.some((p) => flat.includes(p))) problems.push("containsName");
  if (emailParts.some((p) => flat.includes(p))) problems.push("containsEmail");
  if (COMPANY_WORDS.some((w) => flat.includes(w))) problems.push("containsCompany");

  // zxcvbn only looks at the first 100 characters (longer is plenty strong).
  const result = zxcvbn().check(password.slice(0, 100), [...nameParts, ...emailParts, ...COMPANY_WORDS]);
  const score = result.score as PasswordCheck["score"];
  const common = result.sequence.some(
    (m) => m.pattern === "dictionary" && (m as { dictionaryName?: string }).dictionaryName?.startsWith("passwords") && m.token.length >= password.length - 2,
  );
  if (common) problems.push("tooCommon");
  else if (score < rules.minScore && password.length >= rules.minLength) problems.push("weak");
  return { score, ok: problems.length === 0, problems };
}
