/**
 * Chart colours (spec §5.5). Hex values are allowed in chart options
 * (AGENTS.md exception). Order: green, blue, light green, yellow, dark
 * green, grey; beyond six, steps of green — never random colours.
 */
export const BRAND = {
  green: "#009639",
  blue: "#1D428A",
  lightGreen: "#97D700",
  yellow: "#FEDD00",
  darkGreen: "#00782D",
  grey: "#8A948E",
  red: "#D92D20",
} as const;

const BASE = [BRAND.green, BRAND.blue, BRAND.lightGreen, BRAND.yellow, BRAND.darkGreen, BRAND.grey];
const GREEN_STEPS = ["#005A22", "#00782D", "#009639", "#2EAB5C", "#5CC07F", "#8AD5A2", "#B8EAC5", "#D6F3DF"];

export function categoryColors(n: number): string[] {
  if (n <= BASE.length) return BASE.slice(0, n);
  return Array.from({ length: n }, (_, i) => GREEN_STEPS[Math.round((i / Math.max(1, n - 1)) * (GREEN_STEPS.length - 1))]);
}

export const TONE_COLOR = { red: BRAND.red, yellow: BRAND.yellow, green: BRAND.green } as const;
/** Text on top of a tone (yellow needs dark text). */
export const TONE_TEXT = { red: "#FFFFFF", yellow: "#101828", green: "#FFFFFF" } as const;

export const NPS_GROUP_COLOR = { promoters: BRAND.green, passives: BRAND.yellow, detractors: BRAND.red } as const;

export function npsValueColor(v: number) {
  return v >= 9 ? BRAND.green : v >= 7 ? BRAND.yellow : BRAND.red;
}

export const AXIS = { stroke: "#98A2B3", fontSize: 12 } as const;
export const GRID = "#E4E7EC";

/**
 * The Google Forms summary look (Reports › Response report question cards):
 * the classic Google Charts series colours, in their order.
 */
export const FORMS_COLORS = ["#3366CC", "#DC3912", "#FF9900", "#109618", "#990099", "#0099C6", "#DD4477", "#66AA00", "#B82E2E", "#316395", "#994499", "#22AA99", "#AAAA11", "#6633CC", "#E67300"];

export function formsColors(n: number): string[] {
  return Array.from({ length: n }, (_, i) => FORMS_COLORS[i % FORMS_COLORS.length]);
}
