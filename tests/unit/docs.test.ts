import { describe, expect, it } from "vitest";
import { docNeighbours, docPage, docsNav, docsSearchIndex } from "@/server/docs";
import { searchDocs } from "@/components/docs/search";

describe("Documentation section", () => {
  it("every page in the menu loads, with a title and headings", async () => {
    const nav = await docsNav();
    expect(nav.length).toBeGreaterThanOrEqual(8);
    for (const p of nav.flatMap((s) => s.pages)) {
      const page = await docPage(p.slug.split("/"));
      expect(page, p.slug).not.toBeNull();
      expect(page!.html).toContain("<h1");
    }
    expect((await docPage([]))?.slug).toBe("getting-started");
    expect(await docPage(["..", "etc"])).toBeNull();
    expect(await docPage(["nope"])).toBeNull();
  });

  it("previous and next follow the menu order", async () => {
    const { prev, next } = await docNeighbours("getting-started/signing-in");
    expect(prev?.slug).toBe("getting-started");
    expect(next?.slug).toBe("getting-started/dashboard");
  });

  it("search finds pages and headings", async () => {
    const index = await docsSearchIndex();
    const hits = searchDocs(index, "rotate key");
    expect(hits[0]?.slug).toBe("security/for-it");
    expect(searchDocs(index, "forgot PIN").some((h) => h.slug === "field-work/field-app")).toBe(true);
    expect(searchDocs(index, "zzzznotthere")).toEqual([]);
  });
});
