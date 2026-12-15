import { readFileSync } from "node:fs";
import { isIPv4 } from "node:net";
import { logger } from "../logger";

/**
 * Optional country lookup for the NEW_COUNTRY detector (Phase 7 §8.1).
 * GEOIP_DB_PATH points at an IPv4 "IP to country" CSV (start,end,country),
 * e.g. the free DB-IP Lite file. Not set = no country checks.
 */
type Range = { start: number; end: number; country: string };
let ranges: Range[] | null = null;
let loadedFrom = "";

const toNum = (ip: string) => ip.split(".").reduce((n, p) => n * 256 + Number(p), 0);

function load(): Range[] {
  const file = process.env.GEOIP_DB_PATH;
  if (!file) return [];
  if (ranges && loadedFrom === file) return ranges;
  try {
    const out: Range[] = [];
    for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
      const [a, b, c] = line.split(",").map((x) => x.trim().replace(/^"|"$/g, ""));
      if (a && b && c && isIPv4(a) && isIPv4(b)) out.push({ start: toNum(a), end: toNum(b), country: c.toUpperCase().slice(0, 2) });
    }
    ranges = out.sort((x, y) => x.start - y.start);
  } catch (err) {
    logger.warn({ err }, "GeoIP file could not be read");
    ranges = [];
  }
  loadedFrom = file;
  return ranges;
}

/** Two-letter country of an IPv4 address, or null (unknown, private, IPv6 or no database). */
export async function countryOf(ip: string | null | undefined): Promise<string | null> {
  if (!ip || !isIPv4(ip)) return null;
  const list = load();
  if (!list.length) return null;
  const n = toNum(ip);
  let lo = 0;
  let hi = list.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (n < list[mid].start) hi = mid - 1;
    else if (n > list[mid].end) lo = mid + 1;
    else return list[mid].country === "ZZ" ? null : list[mid].country;
  }
  return null;
}
