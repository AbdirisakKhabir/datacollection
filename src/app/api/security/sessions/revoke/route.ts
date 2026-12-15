import { z } from "zod";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route, SAFE_ID } from "@/server/http";
import { endSessions } from "@/server/security/session-admin";

const schema = z.object({ sessionIds: z.array(z.string().regex(SAFE_ID)).min(1).max(200) });

/** End one or many sessions (security.update + step-up). */
export const POST = route(async (req) => {
  const actor = await requirePermission("security.update");
  const { sessionIds } = await parseBody(req, schema);
  return json({ data: await endSessions(actor, sessionIds) });
});
