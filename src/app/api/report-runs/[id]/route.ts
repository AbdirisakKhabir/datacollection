import { requirePermission } from "@/server/authorize";
import { json, route } from "@/server/http";
import { getRun } from "@/server/services/report-runs";

export const GET = route<{ id: string }>(async (_req, { params }) => {
  const user = await requirePermission("reports.view");
  return json({ data: await getRun(user, (await params).id) });
});
