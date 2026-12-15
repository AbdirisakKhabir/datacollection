import { requirePermission } from "@/server/authorize";
import { json, route } from "@/server/http";
import { listUploadIssues } from "@/server/services/field-assignments";

export const GET = route(async () => {
  const user = await requirePermission("field_assignments.view");
  return json({ data: await listUploadIssues(user) });
});
