import { z } from "zod";
import { requirePermission } from "@/server/authorize";
import { json, parseQuery, route, SAFE_ID } from "@/server/http";
import { listAllSessions } from "@/server/security/sessions";

const schema = z.object({
  userId: z.string().regex(SAFE_ID).optional().catch(undefined),
  roleId: z.string().regex(SAFE_ID).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
  perPage: z.coerce.number().int().min(1).max(100).catch(25),
});

/** Every active session in the system (Security Center › Sessions). */
export const GET = route(async (req) => {
  const actor = await requirePermission("security.view");
  return json(await listAllSessions(parseQuery(req, schema), actor.sessionId), { headers: { "Cache-Control": "no-store" } });
});
