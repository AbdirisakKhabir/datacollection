import { requirePermission } from "@/server/authorize";
import { json, route } from "@/server/http";
import { getVersion } from "@/server/services/survey-versions";

export const GET = route<{ id: string; versionId: string }>(async (_req, { params }) => {
  const user = await requirePermission("surveys.view");
  const { id, versionId } = await params;
  return json({ data: await getVersion(user, id, versionId) });
});
