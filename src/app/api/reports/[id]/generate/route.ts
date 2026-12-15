import { generateSchema } from "@/lib/validation/report";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { generateReport } from "@/server/services/report-runs";

/** Starts a PDF/Excel file; the UI polls /api/report-runs/[id]. */
export const POST = route<{ id: string }>(async (req, { params }) => {
  const user = await requirePermission("reports.export");
  const { format } = await parseBody(req, generateSchema);
  const run = await generateReport(user, (await params).id, format);
  return json({ data: { id: run.id, status: run.status } }, { status: 202 });
});
