/**
 * Inline formatting in respondent texts:
 *   **bold**   *italic*   __underline__
 * The web form shows it; SMS, USSD and IVR get plain text.
 */
export interface TextSegment {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
}

const TOKEN = /(\*\*([^*]+?)\*\*|__([^_]+?)__|\*([^*\s][^*]*?)\*)/g;

export function parseFormatting(text: string, inherited: Omit<TextSegment, "text"> = {}): TextSegment[] {
  const out: TextSegment[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    if (m.index! > last) out.push({ ...inherited, text: text.slice(last, m.index) });
    if (m[2] !== undefined) out.push(...parseFormatting(m[2], { ...inherited, bold: true }));
    else if (m[3] !== undefined) out.push(...parseFormatting(m[3], { ...inherited, underline: true }));
    else out.push(...parseFormatting(m[4], { ...inherited, italic: true }));
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push({ ...inherited, text: text.slice(last) });
  return out;
}

/** The text without formatting markers. */
export function stripFormatting(text: string): string {
  return parseFormatting(text)
    .map((s) => s.text)
    .join("");
}

export const SURVEY_FONTS = ["outfit", "roboto", "open_sans", "noto_sans", "lato", "merriweather"] as const;
export type SurveyFont = (typeof SURVEY_FONTS)[number];

export const TEXT_SIZES = ["sm", "md", "lg"] as const;
export type TextSize = (typeof TEXT_SIZES)[number];

/** How the web form looks. */
export interface SurveyStyle {
  fontFamily: SurveyFont;
  textSize: TextSize;
}

export const DEFAULT_STYLE: SurveyStyle = { fontFamily: "outfit", textSize: "md" };
