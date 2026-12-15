export interface NavPage {
  slug: string;
  title: string;
}
export interface NavSection {
  slug: string;
  title: string;
  pages: NavPage[];
}
export interface TocHeading {
  level: number;
  text: string;
  id: string;
}
export interface SearchEntry {
  slug: string;
  title: string;
  section: string;
  headings: { id: string; text: string }[];
  text: string;
}
