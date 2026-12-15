import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { cache } from "react";
import { renderMarkdown, type Heading } from "@/lib/markdown";

/**
 * The Documentation section (/docs): Markdown pages in docs/manual, one
 * folder per section. Each folder has a _meta.json with its title and the
 * order of its pages; each page starts with a small front matter block:
 *
 *   ---
 *   title: Create a survey
 *   description: From a blank survey to a draft ready to publish.
 *   audience: supervisors
 *   ---
 */

const ROOT = path.join(process.cwd(), "docs", "manual");

export interface DocMeta {
  slug: string; // "surveys/create"
  section: string; // "surveys"
  title: string;
  description: string;
  audience: string | null;
}
export interface DocSection {
  slug: string;
  title: string;
  pages: DocMeta[];
}
export interface DocPage extends DocMeta {
  html: string;
  headings: Heading[];
  text: string;
}

function frontMatter(raw: string): { data: Record<string, string>; body: string } {
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(raw.replace(/\r\n/g, "\n"));
  if (!m) return { data: {}, body: raw };
  const data: Record<string, string> = {};
  for (const line of m[1].split("\n")) {
    const kv = /^([A-Za-z]+):\s*(.*)$/.exec(line);
    if (kv) data[kv[1]] = kv[2].trim();
  }
  return { data, body: raw.slice(m[0].length) };
}

const safe = (s: string) => /^[a-z0-9-]+$/.test(s);

/** The navigation: sections in _meta.json order, pages in each section's order. */
export const docsNav = cache(async (): Promise<DocSection[]> => {
  const root = JSON.parse(await readFile(path.join(ROOT, "_meta.json"), "utf8")) as { sections: string[] };
  const sections: DocSection[] = [];
  for (const dir of root.sections) {
    const meta = JSON.parse(await readFile(path.join(ROOT, dir, "_meta.json"), "utf8")) as { title: string; pages: string[] };
    const files = new Set((await readdir(path.join(ROOT, dir))).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3)));
    const pages: DocMeta[] = [];
    for (const name of meta.pages.filter((p) => files.has(p))) {
      const { data } = frontMatter(await readFile(path.join(ROOT, dir, `${name}.md`), "utf8"));
      pages.push({ slug: name === "index" ? dir : `${dir}/${name}`, section: dir, title: data.title ?? name, description: data.description ?? "", audience: data.audience ?? null });
    }
    sections.push({ slug: dir, title: meta.title, pages });
  }
  return sections;
});

/** One page by its slug ([] = the first page). Null when it doesn't exist. */
export const docPage = cache(async (parts: string[]): Promise<DocPage | null> => {
  const nav = await docsNav();
  const slug = parts.length ? parts.join("/") : nav[0].pages[0].slug;
  if (!slug.split("/").every(safe)) return null;
  const meta = nav.flatMap((s) => s.pages).find((p) => p.slug === slug);
  if (!meta) return null;
  const [dir, name = "index"] = slug.split("/");
  const raw = await readFile(path.join(ROOT, dir, `${name}.md`), "utf8").catch(() => null);
  if (raw === null) return null;
  const { body } = frontMatter(raw);
  const rendered = renderMarkdown(body);
  const text = body.replace(/[#>*_`|[\]()-]/g, " ").replace(/\s+/g, " ").trim();
  return { ...meta, html: rendered.html, headings: rendered.headings.filter((h) => h.level === 2 || h.level === 3), text };
});

/** Previous and next page in reading order. */
export async function docNeighbours(slug: string) {
  const all = (await docsNav()).flatMap((s) => s.pages);
  const i = all.findIndex((p) => p.slug === slug);
  return { prev: i > 0 ? all[i - 1] : null, next: i >= 0 && i < all.length - 1 ? all[i + 1] : null };
}

/** A small search index (title, section, headings, text) sent to the search dialog. */
export const docsSearchIndex = cache(async () => {
  const nav = await docsNav();
  const out: { slug: string; title: string; section: string; headings: { id: string; text: string }[]; text: string }[] = [];
  for (const s of nav) {
    for (const p of s.pages) {
      const page = await docPage(p.slug.split("/"));
      if (page) out.push({ slug: p.slug, title: p.title, section: s.title, headings: page.headings.map((h) => ({ id: h.id, text: h.text })), text: page.text.slice(0, 4000) });
    }
  }
  return out;
});
