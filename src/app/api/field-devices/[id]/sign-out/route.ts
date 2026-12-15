import { z } from "zod";
import { requirePermission } from "@/server/authorize";
import { json, route } from "@/server/http";
import { deviceAction } from "@/server/services/field-devices";

const schema = z.object({ reason: z.string().trim().max(120).nullish() });

export const POST = route<{ id: string }>(async (req, { params }) => {
  const user = await requirePermission("field_assignments.update");
  const body = schema.parse(await req.json().catch(() => ({})));
  return json({ data: await deviceAction(user, (await params).id, "sign-out", body.reason) });
});
