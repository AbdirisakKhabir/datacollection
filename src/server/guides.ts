import { readFile } from "node:fs/promises";
import path from "node:path";
import { renderMarkdown } from "@/lib/markdown";

/** User guides shown under Help (docs/guides/*.md, rendered in the dashboard). */
export const GUIDES = [
  { slug: "admin-guide", file: "admin-guide.md", audience: "admins" },
  { slug: "supervisor-guide", file: "supervisor-guide.md", audience: "supervisors" },
  { slug: "field-agent-guide", file: "field-agent-guide.so.md", audience: "agents" },
  { slug: "glossary", file: "glossary.md", audience: "all" },
] as const;

export type GuideSlug = (typeof GUIDES)[number]["slug"];

export async function loadGuide(slug: string) {
  const g = GUIDES.find((x) => x.slug === slug);
  if (!g) return null;
  const md = await readFile(path.join(process.cwd(), "docs", "guides", g.file), "utf8").catch(() => null);
  if (md === null) return null;
  return { ...g, ...renderMarkdown(md) };
}
