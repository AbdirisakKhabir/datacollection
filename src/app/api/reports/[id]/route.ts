import { reportSchema } from "@/lib/validation/report";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { deleteReport, getReport, updateReport } from "@/server/services/reports";

type Params = { id: string };

export const GET = route<Params>(async (_req, { params }) => {
  const user = await requirePermission("reports.view");
  return json({ data: await getReport(user, (await params).id) });
});

export const PATCH = route<Params>(async (req, { params }) => {
  const user = await requirePermission("reports.export");
  return json({ data: await updateReport(user, (await params).id, await parseBody(req, reportSchema)) });
});

export const DELETE = route<Params>(async (_req, { params }) => {
  const user = await requirePermission("reports.export");
  await deleteReport(user, (await params).id);
  return new Response(null, { status: 204 });
});
