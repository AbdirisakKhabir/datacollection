import { requirePermission } from "@/server/authorize";
import { json, route } from "@/server/http";
import { agentCandidates } from "@/server/services/field-assignments";

/** People who can be given assignments (responses.create, in my regions). */
export const GET = route(async () => {
  const user = await requirePermission("field_assignments.view");
  return json({ data: await agentCandidates(user) });
});
