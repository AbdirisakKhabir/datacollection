import { z } from "zod";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { decideApproval } from "@/server/security/center";

const schema = z.object({ approve: z.boolean() });

/** Approve or reject (not your own request). */
export const POST = route<{ id: string }>(async (req, { params }) => {
  const actor = await requirePermission("security.update");
  const { approve } = await parseBody(req, schema);
  return json({ data: await decideApproval(actor, (await params).id, approve) });
});
