import type { SearchEntry } from "./types";

export interface Hit {
  slug: string;
  title: string;
  section: string;
  heading: { id: string; text: string } | null;
  snippet: string;
  score: number;
}

/** Scores pages and headings for the words typed (all words must match somewhere). */
export function searchDocs(index: SearchEntry[], query: string, limit = 12): Hit[] {
  const words = query.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
  if (!words.length) return [];
  const hits: Hit[] = [];
  for (const e of index) {
    const title = e.title.toLowerCase();
    const text = e.text.toLowerCase();
    if (!words.every((w) => title.includes(w) || text.includes(w) || e.headings.some((h) => h.text.toLowerCase().includes(w)))) continue;
    const heading = e.headings.find((h) => words.some((w) => h.text.toLowerCase().includes(w))) ?? null;
    const at = text.indexOf(words[0]);
    const snippet = at >= 0 ? `${at > 40 ? "…" : ""}${e.text.slice(Math.max(0, at - 40), at + 110)}…` : e.text.slice(0, 140);
    const score = words.reduce((n, w) => n + (title.includes(w) ? 10 : 0) + (heading?.text.toLowerCase().includes(w) ? 5 : 0) + (text.includes(w) ? 1 : 0), 0);
    hits.push({ slug: e.slug, title: e.title, section: e.section, heading, snippet, score });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}
