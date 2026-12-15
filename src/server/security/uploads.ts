import { fileTypeFromBuffer } from "file-type";
import DOMPurify from "isomorphic-dompurify";
import { z } from "zod";
import { ValidationError } from "../errors";
import { msg } from "../messages";

/**
 * Safe uploads (Phase 7 §6.3): the real type comes from the file's bytes,
 * not its name or the browser; size limits per kind; SVG is cleaned;
 * GeoJSON has size and depth limits and a schema; Excel is read as values
 * only and files with macros are refused. Stored under random names,
 * never in public/, and served through Route Handlers.
 */

export const UPLOAD_LIMITS = { logo: 500 * 1024, map: 5 * 1024 * 1024, spreadsheet: 5 * 1024 * 1024 } as const;

const fail = (key: string, field = "file"): never => {
  throw new ValidationError({ [field]: [msg(key)] }, msg(key));
};

const looksLikeSvg = (buf: Buffer) => /^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(buf.subarray(0, 4096).toString("utf8"));

/** The logo: a real PNG, or an SVG that is cleaned. Returns the bytes to store and the type. */
export async function checkLogo(buf: Buffer, declaredType: string): Promise<{ data: Buffer; type: "image/png" | "image/svg+xml"; ext: "png" | "svg" }> {
  if (buf.length === 0) fail("validation.required");
  if (buf.length > UPLOAD_LIMITS.logo) fail("api.logoTooLarge");
  const detected = await fileTypeFromBuffer(buf);
  if (detected?.mime === "image/png") {
    // "logo.svg" that is really a PNG is refused too: the name and the bytes must agree.
    if (declaredType && declaredType !== "image/png") fail("api.uploadTypeMismatch");
    return { data: buf, type: "image/png", ext: "png" };
  }
  if (detected) fail("api.logoType");
  if (!looksLikeSvg(buf)) fail("api.logoType");
  if (declaredType && declaredType !== "image/svg+xml") fail("api.uploadTypeMismatch");
  return { data: Buffer.from(cleanSvg(buf.toString("utf8"))), type: "image/svg+xml", ext: "svg" };
}

/** True when the SVG had something that cleaning removes (scripts, handlers, outside links). */
export function svgIsUnsafe(svg: string) {
  return /<script|<foreignObject|\son\w+\s*=|javascript:|data:text\/html|(?:xlink:)?href\s*=\s*["']\s*(?!#)/i.test(svg);
}

/** No scripts, no event handlers, no links outside the file. */
export function cleanSvg(svg: string): string {
  if (svgIsUnsafe(svg)) fail("api.logoUnsafe");
  const clean = DOMPurify.sanitize(svg, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ["script", "foreignObject", "iframe", "embed", "object", "a"],
    FORBID_ATTR: ["style"],
  });
  if (!/<svg[\s>]/i.test(clean)) fail("api.logoType");
  return clean;
}

/* ------------------------------ GeoJSON ------------------------------ */

export const GEOJSON_MAX_DEPTH = 12;

/** Deepest nesting of [ and { outside strings (checked before JSON.parse). */
export function jsonDepth(text: string): number {
  let depth = 0;
  let max = 0;
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (c === "\\") i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === "{" || c === "[") max = Math.max(max, ++depth);
    else if (c === "}" || c === "]") depth--;
  }
  return max;
}

const position = z.array(z.number().finite()).min(2).max(3);
const ring = z.array(position).min(4).max(100_000);
const geometry = z.discriminatedUnion("type", [
  z.object({ type: z.literal("Polygon"), coordinates: z.array(ring).min(1).max(1000) }),
  z.object({ type: z.literal("MultiPolygon"), coordinates: z.array(z.array(ring).min(1).max(1000)).min(1).max(1000) }),
]);
const geoJson = z.object({
  type: z.literal("FeatureCollection"),
  features: z
    .array(z.object({ type: z.literal("Feature"), geometry, properties: z.record(z.string(), z.unknown()).nullable() }))
    .min(1)
    .max(500),
});

/** Parses a region map with size and depth limits and checks its shape. */
export function parseGeoJson(text: string): z.output<typeof geoJson> {
  if (Buffer.byteLength(text) > UPLOAD_LIMITS.map) fail("api.mapTooLarge");
  if (jsonDepth(text) > GEOJSON_MAX_DEPTH) fail("api.mapTooDeep");
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    fail("api.mapNotJson");
  }
  const r = geoJson.safeParse(raw);
  if (!r.success) {
    const geometryIssue = r.error.issues.some((i) => i.path.includes("geometry"));
    fail(geometryIssue ? "api.mapGeometry" : "api.mapNotGeoJson");
  }
  return r.data!;
}

/* ------------------------------ spreadsheets ------------------------------ */

/** Translation imports: a real .xlsx (zip), no macros, no .xlsm. */
export async function checkSpreadsheet(buf: Buffer, filename: string) {
  if (buf.length === 0 || buf.length > UPLOAD_LIMITS.spreadsheet) fail("api.invalidSpreadsheet");
  if (/\.(xlsm|xltm|xlam|xls|xlsb)$/i.test(filename)) fail("api.spreadsheetMacros");
  const detected = await fileTypeFromBuffer(buf);
  const okType = detected && (detected.mime === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" || detected.mime === "application/zip");
  if (!okType) fail("api.invalidSpreadsheet");
  // Macro-enabled workbooks carry a VBA project (and a macro content type) inside the zip.
  const latin = buf.toString("latin1");
  if (latin.includes("vbaProject.bin") || latin.includes("macroEnabled")) fail("api.spreadsheetMacros");
}

/** A cell's value as text, never a formula: formulas give their cached result (or nothing). */
export function cellText(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "object" && !(value instanceof Date)) {
    const v = value as { formula?: string; sharedFormula?: string; result?: unknown; richText?: { text: string }[]; text?: string };
    if (v.formula || v.sharedFormula) return v.result == null ? "" : String(v.result);
    if (v.richText) return v.richText.map((r) => r.text).join("");
    if (typeof v.text === "string") return v.text;
  }
  return String(value);
}
