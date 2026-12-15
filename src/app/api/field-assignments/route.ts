import { assignmentFilterSchema, createAssignmentSchema } from "@/lib/validation/field";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, parseQuery, route } from "@/server/http";
import { createAssignments, listAssignments } from "@/server/services/field-assignments";

export const GET = route(async (req) => {
  const user = await requirePermission("field_assignments.view");
  return json({ data: await listAssignments(user, parseQuery(req, assignmentFilterSchema)) });
});

/** One assignment per agent; several agents share a batchId and split the target. */
export const POST = route(async (req) => {
  const user = await requirePermission("field_assignments.create");
  return json({ data: await createAssignments(user, await parseBody(req, createAssignmentSchema)) }, { status: 201 });
});
