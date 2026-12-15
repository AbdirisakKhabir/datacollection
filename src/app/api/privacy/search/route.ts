import { z } from "zod";
import { requirePermission } from "@/server/authorize";
import { json, parseQuery, route } from "@/server/http";
import { findByPhone } from "@/server/services/privacy";

const schema = z.object({ phone: z.string().trim().min(1, "required").max(30) });

export const GET = route(async (req) => {
  const user = await requirePermission("responses.delete");
  const { phone } = parseQuery(req, schema);
  return json({ data: await findByPhone(user, phone) }, { headers: { "Cache-Control": "no-store" } });
});
