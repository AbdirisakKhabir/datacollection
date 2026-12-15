/**
 * npm run i18n:check — fails when the English and Somali message files
 * don't have the same keys and {placeholders}, or a dashboard key in
 * en.json is no longer used anywhere in src/ (spec Phase 6 §5).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

type Tree = { [k: string]: string | Tree };

const root = path.resolve(import.meta.dirname, "..");
const read = (f: string) => JSON.parse(readFileSync(path.join(root, "src/messages", f), "utf8")) as Tree;

export function flatten(tree: Tree, prefix = ""): Map<string, string> {
  const out = new Map<string, string>();
  for (const [k, v] of Object.entries(tree)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "string") out.set(key, v);
    else for (const [kk, vv] of flatten(v, key)) out.set(kk, vv);
  }
  return out;
}

/** {name} and {count, plural, …} argument names. */
export function placeholders(text: string): string[] {
  const names = new Set<string>();
  for (const m of text.matchAll(/\{\s*(\w+)\s*(?:,|\})/g)) names.add(m[1]);
  return [...names].sort();
}

export function comparePair(a: Map<string, string>, b: Map<string, string>, aName: string, bName: string): string[] {
  const problems: string[] = [];
  for (const k of a.keys()) if (!b.has(k)) problems.push(`${bName} is missing "${k}"`);
  for (const k of b.keys()) if (!a.has(k)) problems.push(`${aName} is missing "${k}" (only in ${bName})`);
  for (const [k, v] of a) {
    const other = b.get(k);
    if (other === undefined) continue;
    if (!other.trim()) problems.push(`${bName} "${k}" is empty`);
    const pa = placeholders(v).join(",");
    const pb = placeholders(other).join(",");
    if (pa !== pb) problems.push(`"${k}" placeholders differ: ${aName} {${pa}} vs ${bName} {${pb}}`);
  }
  return problems;
}

function sourceText(): string {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = path.join(dir, name);
      if (name === "generated" || name === "messages") continue;
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(tsx?|mjs)$/.test(name)) files.push(p);
    }
  };
  walk(path.join(root, "src"));
  return files.map((f) => readFileSync(f, "utf8")).join("\n");
}

/**
 * A key counts as used when its full path, or its last part, appears as a
 * quoted string in the source, or its parent is used with a dynamic part
 * (t(`statuses.${s}`), t(`fields.${id}.label`)).
 */
export function unusedKeys(keys: string[], src: string): string[] {
  const quoted = new Set<string>();
  for (const m of src.matchAll(/["'`]([\w.-]+)["'`]/g)) quoted.add(m[1]);
  const dynamicPrefixes = new Set<string>();
  for (const m of src.matchAll(/`([\w.]*?)\.?\$\{/g)) dynamicPrefixes.add(m[1].split(".").pop() ?? "");
  for (const m of src.matchAll(/`[^`]*?\$\{[^}]+\}\.([\w]+)`/g)) quoted.add(m[1]);
  return keys.filter((key) => {
    const parts = key.split(".");
    const last = parts.at(-1)!;
    if (quoted.has(key) || quoted.has(last)) return false;
    for (let i = parts.length - 2; i >= 0; i--) {
      const tail = parts.slice(i).join(".");
      if (quoted.has(tail)) return false;
      if (dynamicPrefixes.has(parts[i])) return false;
    }
    return true;
  });
}

function main() {
  const problems: string[] = [];
  for (const [en, so] of [
    ["en.json", "so.json"],
    ["field.en.json", "field.so.json"],
  ]) {
    problems.push(...comparePair(flatten(read(en)), flatten(read(so)), en, so));
  }
  const unused = unusedKeys([...flatten(read("en.json")).keys()], sourceText());
  for (const k of unused) problems.push(`en.json key "${k}" is not used in src/`);
  if (problems.length) {
    console.error(`i18n:check found ${problems.length} problem(s):\n- ${problems.slice(0, 200).join("\n- ")}`);
    process.exit(1);
  }
  console.log("i18n:check: en/so message files match and every key is used.");
}

if (process.argv[1] && import.meta.filename === path.resolve(process.argv[1])) main();
