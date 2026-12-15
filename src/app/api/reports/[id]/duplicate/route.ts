import { requirePermission } from "@/server/authorize";
import { json, route } from "@/server/http";
import { duplicateReport } from "@/server/services/reports";

export const POST = route<{ id: string }>(async (_req, { params }) => {
  const user = await requirePermission("reports.export");
  return json({ data: await duplicateReport(user, (await params).id) }, { status: 201 });
});
