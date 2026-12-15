import type { AnalyticsFilter } from "@/lib/validation/analytics";
import { db } from "../db";
import { msg } from "../messages";

const day = (d: Date) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Mogadishu" }).format(d);

/** "Maroodijeex, Last 30 days" — for logs, report covers and Excel. */
export async function describeFilters(f: AnalyticsFilter): Promise<string> {
  const parts: string[] = [];
  if (f.regionIds.length) {
    const regions = await db.region.findMany({ where: { id: { in: f.regionIds } }, select: { name: true } });
    parts.push(regions.map((r) => r.name).join(", "));
  }
  if (f.relativeRange) parts.push(msg(`results.filters.ranges.${f.relativeRange}`));
  else if (f.dateFrom || f.dateTo) parts.push(`${f.dateFrom ? day(f.dateFrom) : "…"} – ${f.dateTo ? day(f.dateTo) : "…"}`);
  if (f.customerType) parts.push(msg(`responses.customerTypes.${f.customerType}`));
  if (f.language) parts.push(msg(`responses.languages.${f.language}`));
  if (f.channels.length) parts.push(f.channels.map((c) => msg(`responses.channels.${c}`)).join(", "));
  if (f.sources.length) parts.push(f.sources.map((s) => msg(`share.sources.${s}`)).join(", "));
  if (f.shareLinkIds.length) {
    const links = await db.shareLink.findMany({ where: { id: { in: f.shareLinkIds } }, select: { name: true } });
    parts.push(links.map((l) => l.name).join(", "));
  }
  if (f.versionIds.length) {
    const versions = await db.surveyVersion.findMany({ where: { id: { in: f.versionIds } }, select: { versionNo: true } });
    parts.push(versions.map((v) => msg("analytics.versionN", { n: v.versionNo })).join(", "));
  }
  if (f.excludeFlagged) parts.push(msg("results.filters.excludeFlagged"));
  if (f.includePartial) parts.push(msg("results.filters.includePartial"));
  return parts.length ? parts.join(", ") : msg("results.filters.ranges.surveyToDate");
}
