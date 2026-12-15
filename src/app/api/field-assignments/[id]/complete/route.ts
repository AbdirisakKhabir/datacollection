import { requirePermission } from "@/server/authorize";
import { json, route } from "@/server/http";
import { setAssignmentStatus } from "@/server/services/field-assignments";

export const POST = route<{ id: string }>(async (_req, { params }) => {
  const user = await requirePermission("field_assignments.update");
  return json({ data: await setAssignmentStatus(user, (await params).id, "complete") });
});
