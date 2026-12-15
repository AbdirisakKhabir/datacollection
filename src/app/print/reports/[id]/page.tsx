import { notFound } from "next/navigation";
import ReportDocument from "@/components/reports/document";
import { serialize } from "@/lib/serialize";
import { scopeOf } from "@/server/analytics/countable";
import { db } from "@/server/db";
import { verifyPrintToken } from "@/server/report-token";
import { buildReportData, type ReportData } from "@/server/services/report-data";

export const dynamic = "force-dynamic";

/**
 * The PDF print layout (spec §9.2). Opened by headless Chromium with a
 * one-time signed token instead of a session; the token's user decides
 * the region scope.
 */
export default async function PrintReportPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ token?: string }> }) {
  const { id } = await params;
  const claims = verifyPrintToken((await searchParams).token, id);
  if (!claims) notFound();
  const [report, user] = await Promise.all([
    db.savedReport.findUnique({ where: { id } }),
    db.user.findUnique({ where: { id: claims.userId }, select: { name: true, regionScope: true, regions: { select: { regionId: true } } } }),
  ]);
  if (!report || !user) notFound();
  const data = await buildReportData(scopeOf({ regionScope: user.regionScope, regionIds: user.regions.map((r) => r.regionId) }), report, user.name);
  return (
    <main className="mx-auto max-w-[180mm]">
      <ReportDocument data={serialize<ReportData>(data)} print />
    </main>
  );
}
