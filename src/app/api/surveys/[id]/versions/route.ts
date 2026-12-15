import { requirePermission } from "@/server/authorize";
import { json, route } from "@/server/http";
import { listVersions } from "@/server/services/survey-versions";

export const GET = route<{ id: string }>(async (_req, { params }) => {
  const user = await requirePermission("surveys.view");
  return json({ data: await listVersions(user, (await params).id) });
});
