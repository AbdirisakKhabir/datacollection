import { z } from "zod";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { eraseResponses } from "@/server/services/privacy";

const schema = z.object({
  responseIds: z.array(z.string().max(40)).min(1, "selectResponses").max(500),
  reason: z.string().trim().min(3, "reasonRequired").max(200),
  /** The admin typed DELETE. */
  confirm: z.literal("DELETE", { message: "typeDelete" }),
});

export const POST = route(async (req) => {
  const user = await requirePermission("responses.delete");
  const body = await parseBody(req, schema);
  return json({ data: await eraseResponses(user, body.responseIds, body.reason) });
});
