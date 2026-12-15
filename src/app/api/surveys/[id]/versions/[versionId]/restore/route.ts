import { requirePermission } from "@/server/authorize";
import { json, route } from "@/server/http";
import { restoreVersion } from "@/server/services/survey-versions";

export const POST = route<{ id: string; versionId: string }>(async (_req, { params }) => {
  const actor = await requirePermission("surveys.update");
  const { id, versionId } = await params;
  return json(await restoreVersion(actor, id, versionId), { status: 201 });
});
