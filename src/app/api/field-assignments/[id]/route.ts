import { updateAssignmentSchema } from "@/lib/validation/field";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { deleteAssignment, getAssignment, updateAssignment } from "@/server/services/field-assignments";

type Params = { id: string };

export const GET = route<Params>(async (_req, { params }) => {
  const user = await requirePermission("field_assignments.view");
  return json({ data: await getAssignment(user, (await params).id) });
});

export const PATCH = route<Params>(async (req, { params }) => {
  const user = await requirePermission("field_assignments.update");
  return json({ data: await updateAssignment(user, (await params).id, await parseBody(req, updateAssignmentSchema)) });
});

export const DELETE = route<Params>(async (_req, { params }) => {
  const user = await requirePermission("field_assignments.delete");
  await deleteAssignment(user, (await params).id);
  return new Response(null, { status: 204 });
});
