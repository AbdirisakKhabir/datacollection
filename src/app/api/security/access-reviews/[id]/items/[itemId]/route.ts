import { z } from "zod";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { decideItem, DECISIONS } from "@/server/security/access-reviews";

const schema = z.object({ decision: z.enum(DECISIONS), note: z.string().trim().max(255).nullish() });

/** Keep / Change / Deactivate one user in the review. */
export const PATCH = route<{ id: string; itemId: string }>(async (req, { params }) => {
  const actor = await requirePermission("security.update");
  const { id, itemId } = await params;
  const body = await parseBody(req, schema);
  return json({ data: await decideItem(actor, id, itemId, body.decision, body.note) });
});
