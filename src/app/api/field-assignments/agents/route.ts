import { assignmentFilterSchema } from "@/lib/validation/field";
import { requirePermission } from "@/server/authorize";
import { json, parseQuery, route } from "@/server/http";
import { agentPerformance } from "@/server/services/field-assignments";

export const GET = route(async (req) => {
  const user = await requirePermission("field_assignments.view");
  return json({ data: await agentPerformance(user, parseQuery(req, assignmentFilterSchema)) });
});
