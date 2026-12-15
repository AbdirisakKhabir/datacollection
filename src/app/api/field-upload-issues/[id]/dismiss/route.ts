import { resolveIssueSchema } from "@/lib/validation/field";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { dismissUploadIssue } from "@/server/services/field-assignments";

export const POST = route<{ id: string }>(async (req, { params }) => {
  const user = await requirePermission("field_assignments.update");
  const body = await parseBody(req, resolveIssueSchema);
  await dismissUploadIssue(user, (await params).id, body.reason);
  return json({ data: { ok: true } });
});
