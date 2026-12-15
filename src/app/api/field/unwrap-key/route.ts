import { z } from "zod";
import { json, parseBody, route } from "@/server/http";
import { serverWrapKeyFor } from "@/server/security/field-keys";

const schema = z.object({ email: z.string().trim().toLowerCase().email().max(190), password: z.string().min(1).max(200) });

/**
 * Phase 7 §5.3: the phone forgot its PIN. With its device token and a fresh
 * online login (email + password), it gets the server device key back to
 * open its unsent interviews. Blocked devices have no key any more.
 */
export const POST = route(async (req) => {
  const body = await parseBody(req, schema);
  return json(await serverWrapKeyFor(req, body), { headers: { "Cache-Control": "no-store" } });
});
